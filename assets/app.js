/* Azure Architecture Field Guide: single-page renderer.
   Pages are Markdown in content/, decision trees are JSON in trees/, structure is in site.json. */
(() => {
  'use strict';

  const MERMAID_URL = 'https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js';
  const CALLOUT_LABELS = { note: 'Note', tip: 'Tip', warning: 'Warning', tradeoff: 'Trade-off', review: 'Review questions', changed: 'What changed' };

  const $ = (sel, root = document) => root.querySelector(sel);
  const content = $('#content');
  const sidebar = $('#sidebar');
  const toc = $('#toc');

  let site = null;
  let pagesFlat = [];
  let routeToken = 0;
  const cache = { pages: new Map(), trees: new Map() };

  function h(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? '' : v);
      }
    }
    for (const kid of kids.flat()) {
      if (kid == null || kid === false) continue;
      node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return node;
  }

  const slugify = (s) => s.toLowerCase().replace(/&[a-z]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

  function fetchText(url) {
    return fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : null)).catch(() => null);
  }
  function loadPage(slug) {
    if (!cache.pages.has(slug)) {
      cache.pages.set(slug, fetchText(`content/${slug}.md`).then((t) => { if (t == null) cache.pages.delete(slug); return t; }));
    }
    return cache.pages.get(slug);
  }
  function loadTree(id) {
    if (!cache.trees.has(id)) {
      cache.trees.set(id, fetchText(`trees/${id}.json`).then((t) => {
        if (!t) { cache.trees.delete(id); return null; }
        try { return JSON.parse(t); } catch (e) { console.error('Bad tree JSON', id, e); return null; }
      }));
    }
    return cache.trees.get(id);
  }
  const loadAllTrees = () => Promise.all(Object.keys(site.trees).map(loadTree)).then((list) => list.filter(Boolean));

  /* ---------- Mermaid (loaded on demand) ---------- */
  let mermaidReady = null;
  let mermaidSeq = 0;
  function getMermaid() {
    if (!mermaidReady) {
      mermaidReady = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = MERMAID_URL;
        s.onload = () => {
          window.mermaid.initialize({
            startOnLoad: false,
            theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'neutral',
            securityLevel: 'strict',
            flowchart: { useMaxWidth: false, htmlLabels: true, curve: 'basis' },
          });
          resolve(window.mermaid);
        };
        s.onerror = () => reject(new Error('Could not load the diagram library'));
        document.head.append(s);
      });
    }
    return mermaidReady;
  }
  async function renderMermaid(target, code) {
    try {
      const mermaid = await getMermaid();
      const { svg } = await mermaid.render(`mmd-${++mermaidSeq}`, code);
      target.innerHTML = svg;
      return true;
    } catch (e) {
      target.classList.add('failed');
      target.replaceChildren(h('pre', null, h('code', { text: code })));
      document.querySelectorAll('body > [id^="dmmd-"], body > svg[id^="mmd-"]').forEach((n) => n.remove());
      console.warn('Diagram failed to render', e);
      return false;
    }
  }

  /* ---------- Navigation ---------- */
  function buildNav() {
    sidebar.replaceChildren();
    for (const section of site.sections) {
      sidebar.append(h('h2', { text: section.title }));
      for (const p of section.pages) {
        sidebar.append(h('a', { href: `#/${p.slug}`, 'data-slug': p.slug, text: p.title }));
        if (p.slug === 'review-method') sidebar.append(h('a', { href: '#/trees', 'data-slug': 'trees', text: 'Decision trees' }));
      }
    }
  }
  function setActive(slug) {
    sidebar.querySelectorAll('a').forEach((a) => a.classList.toggle('active', a.dataset.slug === slug));
    const active = sidebar.querySelector('a.active');
    if (active && window.matchMedia('(min-width: 881px)').matches) active.scrollIntoView({ block: 'nearest' });
  }
  function setTitle(t) { document.title = t ? `${t} · ${site.title}` : site.title; }

  /* ---------- Markdown page rendering ---------- */
  function renderMarkdown(md) {
    // checklist boxes are for the reader to tick while reviewing
    const prepared = md.replace(/^\{\{tree:([a-z0-9-]+)\}\}\s*$/gm, '\n<div class="tree-embed" data-tree="$1"></div>\n');
    const wrap = document.createElement('div');
    wrap.innerHTML = window.marked.parse(prepared, { gfm: true });

    // Callouts
    wrap.querySelectorAll('blockquote').forEach((bq) => {
      const first = bq.firstElementChild;
      if (!first) return;
      const m = first.innerHTML.match(/^\s*\[!([A-Za-z]+)\]\s*(?:<br\s*\/?>)?\s*/);
      if (!m) return;
      const type = m[1].toLowerCase();
      if (!CALLOUT_LABELS[type]) return;
      first.innerHTML = first.innerHTML.slice(m[0].length);
      if (!first.innerHTML.trim()) first.remove();
      bq.classList.add('callout', type);
      bq.prepend(h('div', { class: 'callout-title', text: CALLOUT_LABELS[type] }));
    });

    // Tables scroll horizontally
    wrap.querySelectorAll('table').forEach((t) => {
      const box = h('div', { class: 'table-wrap' });
      t.replaceWith(box);
      box.append(t);
    });

    wrap.querySelectorAll('li > input[type="checkbox"]').forEach((box) => box.removeAttribute('disabled'));

    // Links
    wrap.querySelectorAll('a[href]').forEach((a) => {
      const href = a.getAttribute('href');
      if (/^https?:/.test(href)) { a.target = '_blank'; a.rel = 'noopener'; a.classList.add('ext'); }
    });

    // Mermaid blocks
    wrap.querySelectorAll('pre > code.language-mermaid').forEach((code) => {
      const box = h('div', { class: 'diagram', 'data-code': code.textContent });
      code.parentElement.replaceWith(box);
    });
    return wrap;
  }

  function addHeadingAnchors(root, slug) {
    const used = new Map();
    const heads = [];
    root.querySelectorAll('h2, h3, h4').forEach((hd) => {
      if (hd.closest('.tree')) return;
      let id = slugify(hd.textContent) || 'section';
      const n = used.get(id) || 0;
      used.set(id, n + 1);
      if (n) id = `${id}-${n + 1}`;
      hd.id = id;
      hd.append(h('a', { class: 'anchor', href: `#/${slug}/${id}`, 'aria-label': 'Link to this section', text: '#' }));
      if (hd.tagName !== 'H4') heads.push(hd);
    });
    return heads;
  }

  let tocObserver = null;
  function buildToc(heads, slug) {
    toc.replaceChildren();
    if (tocObserver) { tocObserver.disconnect(); tocObserver = null; }
    if (heads.length < 2) return;
    toc.append(h('h2', { text: 'On this page' }));
    const links = new Map();
    for (const hd of heads) {
      const a = h('a', { href: `#/${slug}/${hd.id}`, class: hd.tagName.toLowerCase(), text: hd.firstChild ? hd.firstChild.textContent : hd.textContent });
      a.textContent = hd.textContent.replace(/#$/, '');
      links.set(hd, a);
      toc.append(a);
    }
    tocObserver = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          links.forEach((a) => a.classList.remove('current'));
          const a = links.get(e.target);
          if (a) { a.classList.add('current'); a.scrollIntoView({ block: 'nearest' }); }
        }
      }
    }, { rootMargin: '-64px 0px -75% 0px' });
    heads.forEach((hd) => tocObserver.observe(hd));
  }

  function scrollToAnchor(anchor) {
    const target = anchor && document.getElementById(anchor);
    if (target) target.scrollIntoView();
    else window.scrollTo(0, 0);
  }

  async function renderPage(slug, anchor, token) {
    const meta = pagesFlat.find((p) => p.slug === slug);
    setActive(slug);
    if (!meta) {
      setTitle('Not found');
      toc.replaceChildren();
      content.replaceChildren(h('h1', { text: 'Page not found' }), h('p', null, 'There is no page at this address. ', h('a', { href: '#/home', text: 'Go to the overview' }), '.'));
      return;
    }
    setTitle(meta.title);
    const md = await loadPage(slug);
    if (token !== routeToken) return;
    if (md == null) {
      toc.replaceChildren();
      content.replaceChildren(h('h1', { text: meta.title }), h('p', { class: 'empty', text: 'This chapter has not been written yet.' }));
      return;
    }
    const body = renderMarkdown(md);
    content.replaceChildren(...body.childNodes);

    const idx = pagesFlat.indexOf(meta);
    const prev = pagesFlat[idx - 1];
    const next = pagesFlat[idx + 1];
    content.append(
      h('nav', { class: 'pager', 'aria-label': 'Previous and next page' },
        prev && h('a', { class: 'prev', href: `#/${prev.slug}` }, h('small', { text: 'Previous' }), prev.title),
        next && h('a', { class: 'next', href: `#/${next.slug}` }, h('small', { text: 'Next' }), next.title)),
      h('p', { class: 'page-note', text: 'Azure changes quickly. Confirm names, tiers, limits and preview status on Microsoft Learn before you commit a design to them.' }),
    );

    const heads = addHeadingAnchors(content, slug);
    buildToc(heads, slug);
    scrollToAnchor(anchor);

    content.querySelectorAll('.diagram[data-code]').forEach((box) => renderMermaid(box, box.dataset.code));
    content.querySelectorAll('.tree-embed').forEach(async (box) => {
      const tree = await loadTree(box.dataset.tree);
      if (token !== routeToken) return;
      if (tree) mountTree(box, tree, { embedded: true });
      else box.replaceWith(h('p', { class: 'empty' }, 'Decision tree "', box.dataset.tree, '" is not available yet.'));
    });
  }

  /* ---------- Decision trees ---------- */
  function treeStats(tree) {
    const nodes = Object.values(tree.nodes || {});
    return { questions: nodes.filter((n) => n.type === 'question').length, results: nodes.filter((n) => n.type === 'result').length };
  }

  function walk(tree, path) {
    let id = tree.start;
    const trail = [];
    const used = [];
    for (const i of path) {
      const n = tree.nodes[id];
      if (!n || n.type !== 'question' || !n.options[i]) break;
      trail.push({ id, q: n.text, a: n.options[i].label });
      used.push(i);
      id = n.options[i].next;
    }
    return { id, node: tree.nodes[id], trail, path: used };
  }

  function resultCard(tree, node, opts = {}) {
    const list = (title, items, cls) => (items && items.length
      ? h('div', { class: cls }, h('h4', { text: title }), h('ul', null, items.map((t) => h('li', { text: t }))))
      : null);
    const alts = node.alternatives && node.alternatives.length
      ? h('div', { class: 'alts' }, h('h4', { text: 'Consider instead when' }),
        h('ul', null, node.alternatives.map((a) => h('li', null, h('b', { text: a.name }), ': ', a.when))))
      : null;
    const guide = node.guide && pagesFlat.find((p) => p.slug === node.guide);
    return h('div', { class: 'result' },
      h('div', { class: 'kicker', text: opts.kicker || 'Recommendation' }),
      h('h3', { text: node.title }),
      h('p', { class: 'sum', text: node.summary }),
      h('div', { class: 'result-grid' },
        list('Why this fits', node.why),
        list('Trade-offs you accept', node.tradeoffs),
        list('Check before committing', node.watch),
        alts),
      h('div', { class: 'links' },
        guide && h('a', { href: `#/${guide.slug}`, text: `Guide: ${guide.title}` }),
        (node.links || []).map((l) => h('a', { href: l.url, target: '_blank', rel: 'noopener', class: 'ext', text: l.text }))),
    );
  }

  function treeToMermaid(tree, visited) {
    const esc = (s) => String(s).replace(/"/g, '#quot;').replace(/</g, '#lt;').replace(/>/g, '#gt;');
    const lines = ['flowchart TD'];
    const qs = []; const rs = []; const hit = [];
    for (const [id, n] of Object.entries(tree.nodes)) {
      const nid = `n_${id}`;
      if (n.type === 'question') { lines.push(`  ${nid}("${esc(n.text)}")`); qs.push(nid); }
      else { lines.push(`  ${nid}(["${esc(n.title)}"])`); rs.push(nid); }
      if (visited && visited.has(id)) hit.push(nid);
    }
    for (const [id, n] of Object.entries(tree.nodes)) {
      if (n.type !== 'question') continue;
      for (const o of n.options) lines.push(`  n_${id} -->|"${esc(o.label)}"| n_${o.next}`);
    }
    const dark = document.documentElement.dataset.theme === 'dark';
    lines.push(dark
      ? '  classDef q fill:#1d2631,stroke:#5fb0f5,color:#e3e9f0'
      : '  classDef q fill:#ffffff,stroke:#0f6cbd,color:#1b2330');
    lines.push(dark
      ? '  classDef r fill:#173326,stroke:#4cc38a,color:#e3e9f0'
      : '  classDef r fill:#e8f6ee,stroke:#1f8a5b,color:#1b2330');
    lines.push(dark
      ? '  classDef hit fill:#5c4a00,stroke:#e0a74a,color:#ffffff,stroke-width:3px'
      : '  classDef hit fill:#fff1b8,stroke:#b7791f,color:#1b2330,stroke-width:3px');
    if (qs.length) lines.push(`  class ${qs.join(',')} q`);
    if (rs.length) lines.push(`  class ${rs.join(',')} r`);
    if (hit.length) lines.push(`  class ${hit.join(',')} hit`);
    return lines.join('\n');
  }

  function routesTo(tree) {
    // For each result, one example route (question -> answer chain) for the outcomes view.
    const routes = new Map();
    const visit = (id, chain) => {
      const n = tree.nodes[id];
      if (!n) return;
      if (n.type === 'result') { if (!routes.has(id)) routes.set(id, chain); return; }
      for (const o of n.options) visit(o.next, chain.concat(o.label));
    };
    visit(tree.start, []);
    return routes;
  }

  function mountTree(container, tree, opts = {}) {
    const state = { path: opts.path || [], view: 'guided', zoom: 1 };
    const category = tree.category || 'architecture';
    const root = h('section', { class: 'tree', style: `--cat: var(--cat-${category})`, 'aria-label': `Decision tree: ${tree.title}` });
    const body = h('div', { class: 'tree-body' });
    const tabs = h('div', { class: 'tabs', role: 'tablist' });
    const views = [['guided', 'Guided'], ['map', 'Full map'], ['outcomes', 'All outcomes']];
    for (const [key, label] of views) {
      tabs.append(h('button', { role: 'tab', 'data-view': key, 'aria-selected': key === state.view ? 'true' : 'false', text: label, onclick: () => { state.view = key; render(); } }));
    }
    root.append(
      h('div', { class: 'tree-head' },
        h('div', { class: 't' }, h('small', { text: `Decision tree · ${site.categories[category] || category}` }),
          opts.embedded ? h('a', { href: `#/tree/${tree.id}`, text: tree.title }) : tree.title),
        tabs),
      body);
    container.replaceChildren(root);

    function sync() {
      if (opts.onPath) opts.onPath(state.path);
    }
    function answer(i) { state.path = walk(tree, state.path).path.concat(i); sync(); render(); }
    function backTo(n) { state.path = state.path.slice(0, n); sync(); render(); }

    function renderGuided() {
      const cur = walk(tree, state.path);
      state.path = cur.path;
      const out = [];
      if (!cur.trail.length) {
        if (tree.intro) out.push(h('p', { class: 'tree-intro', text: tree.intro }));
        if (tree.assumptions && tree.assumptions.length) out.push(h('ul', { class: 'tree-assume' }, tree.assumptions.map((a) => h('li', { text: a }))));
      } else {
        out.push(h('ol', { class: 'trail' }, cur.trail.map((t, i) => h('li', null,
          h('span', { class: 'q', text: t.q }), h('span', { class: 'a', text: t.a }),
          h('button', { type: 'button', text: 'change', 'aria-label': `Change answer to: ${t.q}`, onclick: () => backTo(i) })))));
      }
      if (!cur.node) {
        out.push(h('p', { class: 'empty', text: 'This path is incomplete.' }));
      } else if (cur.node.type === 'question') {
        out.push(h('div', { class: 'question' },
          h('div', { class: 'step', text: `Question ${cur.trail.length + 1}` }),
          h('h3', { text: cur.node.text }),
          cur.node.help && h('p', { class: 'help', text: cur.node.help }),
          h('div', { class: 'options' }, cur.node.options.map((o, i) => h('button', { type: 'button', text: o.label, onclick: () => answer(i) })))));
      } else {
        out.push(resultCard(tree, cur.node));
      }
      if (cur.trail.length) {
        out.push(h('div', { class: 'tree-actions' },
          h('button', { class: 'btn', type: 'button', text: 'Back one step', onclick: () => backTo(state.path.length - 1) }),
          h('button', { class: 'btn', type: 'button', text: 'Start over', onclick: () => backTo(0) }),
          cur.node && cur.node.type === 'result' && h('button', { class: 'btn', type: 'button', text: 'Show this path on the map', onclick: () => { state.view = 'map'; render(); } })));
      }
      if (!opts.embedded && tree.sources && tree.sources.length) {
        out.push(h('p', { class: 'tree-sources' }, 'Based on: ', tree.sources.flatMap((s, i) => [i ? ', ' : '', h('a', { href: s.url, target: '_blank', rel: 'noopener', text: s.text })])));
      }
      body.replaceChildren(...out);
    }

    function renderMap() {
      const cur = walk(tree, state.path);
      const visited = new Set(cur.trail.map((t) => t.id));
      if (cur.trail.length && cur.node) visited.add(cur.id);
      const map = h('div', { class: 'map' }, h('p', { class: 'loading', text: 'Drawing the map…' }));
      const applyZoom = () => {
        const svg = map.querySelector('svg');
        if (!svg) return;
        const vb = svg.viewBox && svg.viewBox.baseVal;
        const natural = vb && vb.width ? vb.width : svg.getBoundingClientRect().width;
        svg.style.maxWidth = 'none';
        svg.style.width = `${Math.round(natural * state.zoom)}px`;
      };
      const zoom = (f) => { state.zoom = Math.min(2, Math.max(0.3, state.zoom * f)); applyZoom(); };
      body.replaceChildren(
        h('div', { class: 'map-tools' },
          h('button', { class: 'btn', type: 'button', text: 'Zoom out', onclick: () => zoom(1 / 1.25) }),
          h('button', { class: 'btn', type: 'button', text: 'Zoom in', onclick: () => zoom(1.25) }),
          h('span', { text: visited.size ? 'Your current path is highlighted. Scroll to pan.' : 'Blue boxes are questions, green are outcomes. Scroll to pan.' })),
        map);
      renderMermaid(map, treeToMermaid(tree, visited)).then((ok) => {
        if (!ok) return;
        const svg = map.querySelector('svg');
        const vb = svg.viewBox && svg.viewBox.baseVal;
        if (vb && vb.width && state.zoom === 1) {
          const fit = (map.clientWidth - 24) / vb.width;
          state.zoom = Math.min(1, Math.max(0.6, fit));
        }
        applyZoom();
        const hits = map.querySelectorAll('g.node.hit');
        const last = hits[hits.length - 1];
        if (last) {
          const a = last.getBoundingClientRect(); const b = map.getBoundingClientRect();
          map.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
          map.scrollTop += a.top - b.top - (b.height - a.height) / 2;
        }
      });
    }

    function renderOutcomes() {
      const routes = routesTo(tree);
      const results = Object.entries(tree.nodes).filter(([, n]) => n.type === 'result');
      body.replaceChildren(
        h('p', { class: 'tree-intro', text: `Every outcome this tree can reach (${results.length}), with its trade-offs. Useful for comparing options side by side.` }),
        h('div', { class: 'outcomes' }, results.map(([id, n]) => h('details', null,
          h('summary', { text: n.title }),
          h('div', null,
            (() => { const card = resultCard(tree, n); const r = routes.get(id); if (r && r.length) card.prepend(h('p', { class: 'route', text: `Example path: ${r.join(' → ')}` })); return card; })())))));
    }

    function render() {
      tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', b.dataset.view === state.view ? 'true' : 'false'));
      if (state.view === 'map') renderMap();
      else if (state.view === 'outcomes') renderOutcomes();
      else renderGuided();
    }
    render();
  }

  async function renderTreePage(id, pathStr, token) {
    setActive('trees');
    toc.replaceChildren();
    const tree = await loadTree(id);
    if (token !== routeToken) return;
    if (!tree) {
      setTitle('Decision tree');
      content.replaceChildren(h('h1', { text: 'Decision tree not available' }), h('p', null, 'This tree has not been written yet. ', h('a', { href: '#/trees', text: 'See all decision trees' }), '.'));
      return;
    }
    setTitle(tree.title);
    const path = pathStr ? pathStr.split('-').map(Number).filter((n) => Number.isInteger(n) && n >= 0) : [];
    const holder = h('div');
    const related = Object.entries(site.trees).filter(([tid, cat]) => cat === tree.category && tid !== id).map(([tid]) => tid);
    const relatedBox = h('p', { class: 'page-note' });
    content.replaceChildren(
      h('p', null, h('a', { href: '#/trees', text: '← All decision trees' })),
      h('h1', { text: tree.title }),
      h('p', { text: tree.summary }),
      holder,
      relatedBox,
    );
    mountTree(holder, tree, {
      path,
      onPath: (p) => history.replaceState(null, '', `#/tree/${id}${p.length ? `/${p.join('-')}` : ''}`),
    });
    window.scrollTo(0, 0);
    const others = (await Promise.all(related.map(loadTree))).filter(Boolean);
    if (token !== routeToken || !others.length) return;
    relatedBox.append(`More ${(site.categories[tree.category] || '').toLowerCase()} trees: `,
      ...others.flatMap((t, i) => [i ? ' · ' : '', h('a', { href: `#/tree/${t.id}`, text: t.title })]));
  }

  async function renderTreeHub(filter, token) {
    setActive('trees');
    setTitle('Decision trees');
    toc.replaceChildren();
    content.replaceChildren(h('h1', { text: 'Decision trees' }), h('p', { class: 'loading', text: 'Loading trees…' }));
    const trees = await loadAllTrees();
    if (token !== routeToken) return;
    const cats = Object.keys(site.categories);
    const counts = Object.fromEntries(cats.map((c) => [c, trees.filter((t) => t.category === c).length]));
    const chips = h('div', { class: 'chips' },
      h('a', { class: `chip${!filter ? ' active' : ''}`, href: '#/trees' }, 'All', h('span', { class: 'n', text: trees.length })),
      cats.filter((c) => counts[c]).map((c) => h('a', { class: `chip${filter === c ? ' active' : ''}`, href: `#/trees/${c}` }, site.categories[c], h('span', { class: 'n', text: counts[c] }))));
    const groups = cats.filter((c) => counts[c] && (!filter || filter === c)).map((c) => h('section', { class: 'tree-group', style: `--cat: var(--cat-${c})` },
      h('h2', { text: site.categories[c] }),
      h('div', { class: 'cards' }, trees.filter((t) => t.category === c).map((t) => {
        const s = treeStats(t);
        return h('a', { class: 'card', href: `#/tree/${t.id}` }, h('strong', { text: t.title }), h('span', { text: t.summary }), h('small', { text: `${s.questions} questions · ${s.results} outcomes` }));
      }))));
    content.replaceChildren(
      h('h1', { text: 'Decision trees' }),
      h('p', { text: 'Answer a few questions to reach a recommendation with its reasoning, the trade-offs you accept, what to check before committing, and the alternatives. Each tree also has a full map and a list of every outcome for side-by-side comparison.' }),
      h('div', { class: 'callout tip' }, h('div', { class: 'callout-title', text: 'How to use them' }),
        h('p', { text: 'A tree gives you a defensible starting point and the questions that matter, not a final verdict. When two answers are both partly true, walk both branches and compare the outcomes. Record the path you took in the design decision record.' })),
      chips, ...groups,
      !trees.length && h('p', { class: 'empty', text: 'No decision trees are available yet.' }));
    window.scrollTo(0, 0);
  }

  /* ---------- Search ---------- */
  let indexPromise = null;
  function plainText(md) {
    return md
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/\{\{tree:[^}]+\}\}/g, ' ')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^>\s*\[![A-Za-z]+\]\s*$/gm, ' ')
      .replace(/^\s*\|?[-:| ]+\|?\s*$/gm, ' ')
      .replace(/[*_`>#|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function buildIndex() {
    if (indexPromise) return indexPromise;
    indexPromise = (async () => {
      const docs = [];
      await Promise.all(pagesFlat.map(async (p) => {
        const md = await loadPage(p.slug);
        if (!md) return;
        const used = new Map();
        let cur = { heading: '', anchor: '', lines: [] };
        const flush = () => {
          const text = plainText(cur.lines.join('\n'));
          if (text || cur.heading) docs.push({ kind: 'page', href: `#/${p.slug}${cur.anchor ? `/${cur.anchor}` : ''}`, crumb: p.section, title: p.title, heading: cur.heading, text });
        };
        let fenced = false;
        for (const line of md.split('\n')) {
          if (/^```/.test(line)) fenced = !fenced;
          const m = !fenced && line.match(/^(#{2,4})\s+(.*)$/);
          if (m) {
            let id = slugify(m[2]) || 'section';
            const n = used.get(id) || 0;
            used.set(id, n + 1);
            if (n) id = `${id}-${n + 1}`;
            if (m[1].length < 4) { flush(); cur = { heading: m[2].replace(/[*_`]/g, ''), anchor: id, lines: [] }; continue; }
          }
          if (!/^#\s/.test(line) || fenced) cur.lines.push(line);
        }
        flush();
      }));
      for (const t of await loadAllTrees()) {
        const parts = [t.summary, t.intro];
        for (const n of Object.values(t.nodes)) parts.push(n.type === 'question' ? n.text : `${n.title}. ${n.summary}`);
        docs.push({ kind: 'tree', href: `#/tree/${t.id}`, crumb: `Decision tree · ${site.categories[t.category] || ''}`, title: t.title, heading: '', text: parts.filter(Boolean).join(' ') });
      }
      for (const d of docs) { d.lt = d.text.toLowerCase(); d.lh = d.heading.toLowerCase(); d.ltitle = d.title.toLowerCase(); }
      return docs;
    })();
    return indexPromise;
  }
  const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  function snippet(doc, terms) {
    let pos = -1;
    for (const t of terms) { const i = doc.lt.indexOf(t); if (i >= 0 && (pos < 0 || i < pos)) pos = i; }
    const start = Math.max(0, pos - 80);
    const raw = (start ? '…' : '') + doc.text.slice(start, start + 240) + (doc.text.length > start + 240 ? '…' : '');
    const span = h('div', { class: 'snippet' });
    const re = new RegExp(`(${terms.map(escapeRe).join('|')})`, 'ig');
    raw.split(re).forEach((part, i) => span.append(i % 2 ? h('mark', { text: part }) : part));
    return span;
  }
  async function renderSearch(query, token) {
    setActive('');
    setTitle('Search');
    toc.replaceChildren();
    const q = (query || '').trim();
    if ($('#searchInput').value !== q && document.activeElement !== $('#searchInput')) $('#searchInput').value = q;
    if (!q) { content.replaceChildren(h('h1', { text: 'Search' }), h('p', { class: 'empty', text: 'Type in the search box to search every chapter and decision tree.' })); return; }
    if (!indexPromise) content.replaceChildren(h('h1', { text: 'Search' }), h('p', { class: 'loading', text: 'Building the search index…' }));
    const docs = await buildIndex();
    if (token !== routeToken) return;
    const terms = q.toLowerCase().split(/\s+/).filter((t) => t.length > 1 || /\d/.test(t));
    const scored = [];
    for (const d of docs) {
      let score = 0; let ok = true;
      for (const t of terms) {
        const inTitle = d.ltitle.includes(t); const inHead = d.lh.includes(t);
        let count = 0; let i = -1;
        while (count < 6 && (i = d.lt.indexOf(t, i + 1)) >= 0) count++;
        if (!inTitle && !inHead && !count) { ok = false; break; }
        score += (inHead ? 10 : 0) + (inTitle ? 5 : 0) + count + (d.kind === 'tree' && inTitle ? 6 : 0);
      }
      if (ok && terms.length) scored.push([score, d]);
    }
    scored.sort((a, b) => b[0] - a[0]);
    const top = scored.slice(0, 50);
    content.replaceChildren(
      h('h1', { text: `Search: ${q}` }),
      h('p', { text: top.length ? `${scored.length} matching section${scored.length === 1 ? '' : 's'}${scored.length > 50 ? ', showing the top 50' : ''}.` : 'No matches. Try fewer or different words.' }),
      ...top.map(([, d]) => h('a', { class: 'search-result', href: d.href },
        h('div', { class: 'crumb', text: d.crumb }),
        h('div', { class: 'ttl', text: d.heading ? `${d.title} › ${d.heading}` : d.title }),
        snippet(d, terms))));
    window.scrollTo(0, 0);
  }

  /* ---------- Router ---------- */
  function route() {
    const token = ++routeToken;
    document.body.classList.remove('nav-open');
    $('#menuBtn').setAttribute('aria-expanded', 'false');
    let raw = location.hash.replace(/^#\/?/, '');
    try { raw = decodeURIComponent(raw); } catch (e) { /* keep raw */ }
    const parts = raw.split('/');
    const head = parts[0] || 'home';
    if (head === 'trees') return renderTreeHub(parts[1], token);
    if (head === 'tree') return renderTreePage(parts[1], parts[2], token);
    if (head === 'search') return renderSearch(parts.slice(1).join('/'), token);
    return renderPage(head, parts[1], token);
  }

  function wireChrome() {
    $('#menuBtn').addEventListener('click', () => {
      const open = document.body.classList.toggle('nav-open');
      $('#menuBtn').setAttribute('aria-expanded', String(open));
    });
    $('#scrim').addEventListener('click', () => document.body.classList.remove('nav-open'));
    $('#themeBtn').addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('guide-theme', next); } catch (e) { /* ignore */ }
      if (window.mermaid) {
        window.mermaid.initialize({ startOnLoad: false, theme: next === 'dark' ? 'dark' : 'neutral', securityLevel: 'strict', flowchart: { useMaxWidth: false, htmlLabels: true, curve: 'basis' } });
        route();
      }
    });
    const input = $('#searchInput');
    let timer = null;
    const go = () => {
      const q = input.value.trim();
      const target = q ? `#/search/${encodeURIComponent(q)}` : '#/search';
      if (location.hash.startsWith('#/search')) { history.replaceState(null, '', target); route(); }
      else location.hash = target;
    };
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(go, 220); });
    input.addEventListener('focus', () => { buildIndex(); });
    $('#searchForm').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); go(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); input.focus(); input.select(); }
      if (e.key === 'Escape' && document.activeElement === input) input.blur();
    });
  }

  async function init() {
    if (!window.marked) {
      content.replaceChildren(h('h1', { text: 'Could not load the page renderer' }), h('p', { text: 'The Markdown library failed to load from the CDN. Check your network connection or content filter, then reload.' }));
      return;
    }
    try {
      site = await fetch('site.json', { cache: 'no-cache' }).then((r) => r.json());
    } catch (e) {
      content.replaceChildren(h('h1', { text: 'Could not load the guide' }), h('p', { text: 'site.json failed to load. If you opened index.html from disk, serve the folder over HTTP instead (see README).' }));
      return;
    }
    pagesFlat = site.sections.flatMap((s) => s.pages.map((p) => ({ ...p, section: s.title })));
    buildNav();
    wireChrome();
    window.addEventListener('hashchange', route);
    route();
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) watchForEdits();
  }

  // Local preview only: re-render the open page when its Markdown file changes on disk.
  function watchForEdits() {
    let last = null; let lastSlug = null;
    setInterval(async () => {
      if (document.hidden) return;
      const head = (location.hash.replace(/^#\/?/, '').split('/')[0]) || 'home';
      if (!pagesFlat.some((p) => p.slug === head)) { lastSlug = null; return; }
      const text = await fetchText(`content/${head}.md`);
      if (head !== lastSlug) { lastSlug = head; last = text; return; }
      if (text === last) return;
      last = text;
      if (text == null) cache.pages.delete(head); else cache.pages.set(head, Promise.resolve(text));
      const y = window.scrollY;
      await renderPage(head, null, ++routeToken);
      window.scrollTo(0, y);
    }, 3000);
  }

  init();
})();
