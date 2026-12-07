#!/usr/bin/env python3
"""Validate guide content against the authoring spec in CONTRIBUTING.md.

Usage:
    python3 tools/validate.py                 # validate everything
    python3 tools/validate.py content/x.md trees/y.json   # validate specific files

Exit code is non-zero when any error is found. Warnings do not fail the run.
No third-party dependencies.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = json.loads((ROOT / "site.json").read_text(encoding="utf-8"))
PAGES = {p["slug"] for s in SITE["sections"] for p in s["pages"]}
TREES = SITE["trees"]
CALLOUTS = {"NOTE", "TIP", "WARNING", "TRADEOFF", "REVIEW", "CHANGED"}
ID_RE = re.compile(r"^[a-z][a-z0-9_]*$")
MARKUP_RE = re.compile(r"(\*\*|\]\(|</?[a-zA-Z][^>]*>|`)")


def plain(value, where, warns):
    if isinstance(value, str) and MARKUP_RE.search(value):
        warns.append(f"{where}: tree text must be plain text (found markdown/HTML): {value[:60]!r}")


def check_tree(path):
    errs, warns = [], []
    try:
        t = json.loads(path.read_text(encoding="utf-8"))
    except Exception as e:  # noqa: BLE001
        return [f"invalid JSON: {e}"], warns
    tid = path.stem
    if t.get("id") != tid:
        errs.append(f'"id" must equal the file name ("{tid}")')
    if tid not in TREES:
        errs.append(f'tree "{tid}" is not registered in site.json')
    elif t.get("category") != TREES[tid]:
        errs.append(f'"category" must be "{TREES[tid]}" (from site.json)')
    for k in ("title", "summary", "intro", "start", "nodes"):
        if not t.get(k):
            errs.append(f'missing required field "{k}"')
    for k in ("title", "summary", "intro"):
        plain(t.get(k), k, warns)
    nodes = t.get("nodes") or {}
    if not isinstance(nodes, dict) or not nodes:
        return errs + ["nodes must be a non-empty object"], warns
    start = t.get("start")
    if start not in nodes:
        errs.append(f'start node "{start}" does not exist')
    questions = results = 0
    for nid, n in nodes.items():
        w = f'node "{nid}"'
        if not ID_RE.match(nid):
            errs.append(f"{w}: id must match ^[a-z][a-z0-9_]*$")
        typ = n.get("type")
        if typ == "question":
            questions += 1
            text = n.get("text", "")
            if not text:
                errs.append(f"{w}: question needs text")
            if len(text) > 200:
                errs.append(f"{w}: question text too long ({len(text)} > 200)")
            plain(text, w, warns)
            plain(n.get("help"), w + " help", warns)
            opts = n.get("options")
            if not isinstance(opts, list) or len(opts) < 2:
                errs.append(f"{w}: question needs at least 2 options")
                continue
            for i, o in enumerate(opts):
                label = o.get("label", "")
                if not label:
                    errs.append(f"{w} option {i}: missing label")
                if len(label) > 80:
                    errs.append(f"{w} option {i}: label too long ({len(label)} > 80)")
                plain(label, f"{w} option {i}", warns)
                if o.get("next") not in nodes:
                    errs.append(f'{w} option {i}: next "{o.get("next")}" does not exist')
        elif typ == "result":
            results += 1
            for k in ("title", "summary"):
                if not n.get(k):
                    errs.append(f'{w}: result missing "{k}"')
                plain(n.get(k), f"{w} {k}", warns)
            for k, minimum in (("why", 2), ("tradeoffs", 1)):
                v = n.get(k)
                if not isinstance(v, list) or len(v) < minimum:
                    errs.append(f'{w}: result needs "{k}" list with >= {minimum} items')
                else:
                    for item in v:
                        plain(item, f"{w} {k}", warns)
            for item in n.get("watch", []) or []:
                plain(item, f"{w} watch", warns)
            for a in n.get("alternatives", []) or []:
                if not a.get("name") or not a.get("when"):
                    errs.append(f"{w}: each alternative needs name and when")
                plain(a.get("when"), f"{w} alternative", warns)
            for link in n.get("links", []) or []:
                if not link.get("text") or not str(link.get("url", "")).startswith("https://"):
                    errs.append(f"{w}: each link needs text and an https url")
            guide = n.get("guide")
            if not guide:
                errs.append(f'{w}: result missing "guide" (page slug)')
            elif guide not in PAGES:
                errs.append(f'{w}: guide "{guide}" is not a known page slug')
        else:
            errs.append(f'{w}: type must be "question" or "result"')
    # reachability + cycle detection
    seen, stack = set(), set()

    def walk(nid):
        if nid in stack:
            errs.append(f'cycle detected at node "{nid}"')
            return
        if nid in seen or nid not in nodes:
            return
        seen.add(nid)
        stack.add(nid)
        for o in nodes[nid].get("options", []) or []:
            walk(o.get("next"))
        stack.discard(nid)

    if start in nodes:
        walk(start)
        for nid in nodes:
            if nid not in seen:
                errs.append(f'node "{nid}" is unreachable from start')
    if questions < 4:
        warns.append(f"only {questions} questions; trees should have at least 5")
    if results < 3:
        warns.append(f"only {results} results; trees should have at least 4")
    return errs, warns


LINK_RE = re.compile(r"\[[^\]]*\]\(([^)\s]+)[^)]*\)")
TREE_EMBED_RE = re.compile(r"\{\{tree:([a-z0-9-]+)\}\}")
CALLOUT_RE = re.compile(r"^>\s*\[!([A-Za-z]+)\]", re.M)


def check_page(path):
    errs, warns = [], []
    text = path.read_text(encoding="utf-8")
    slug = path.stem
    if slug not in PAGES:
        errs.append(f'page "{slug}" is not registered in site.json')
    lines = [l for l in text.splitlines() if l.strip()]
    if not lines or not lines[0].startswith("# "):
        errs.append('first line must be an H1 ("# Title")')
    if len(re.findall(r"^# ", text, re.M)) > 1:
        # ignore H1-looking lines inside code fences
        stripped = re.sub(r"```.*?```", "", text, flags=re.S)
        if len(re.findall(r"^# ", stripped, re.M)) > 1:
            errs.append("only one H1 allowed")
    if not re.search(r"^## Sources\s*$", text, re.M):
        errs.append('missing "## Sources" section')
    body = re.sub(r"```.*?```", "", text, flags=re.S)
    for m in LINK_RE.finditer(body):
        url = m.group(1)
        if url.startswith("#/"):
            parts = url[2:].split("/")
            if parts[0] == "trees" and len(parts) == 1:
                continue
            if parts[0] == "tree":
                if len(parts) < 2 or parts[1] not in TREES:
                    errs.append(f"link to unknown tree: {url}")
            elif parts[0] not in PAGES:
                errs.append(f"link to unknown page: {url}")
        elif url.startswith("https://"):
            if "learn.microsoft.com" in url and re.search(r"learn\.microsoft\.com/[a-z]{2}-[a-z]{2}/", url) and "/en-us/" not in url:
                warns.append(f"use en-us Learn URLs: {url}")
        elif url.startswith("http://"):
            errs.append(f"use https: {url}")
        elif url.startswith("#"):
            errs.append(f'in-page anchors are not supported; link to "#/slug": {url}')
        elif url.startswith("mailto:"):
            continue
        else:
            errs.append(f"relative link not allowed: {url}")
    for m in TREE_EMBED_RE.finditer(body):
        if m.group(1) not in TREES:
            errs.append(f"embed of unknown tree: {m.group(0)}")
    for m in CALLOUT_RE.finditer(body):
        if m.group(1).upper() not in CALLOUTS:
            errs.append(f"unknown callout type [!{m.group(1)}]")
    words = len(re.findall(r"\w+", body))
    if words < 1200:
        warns.append(f"only {words} words; pages should be substantial")
    for m in re.finditer(r"```mermaid\n(.*?)```", text, re.S):
        first = m.group(1).strip().splitlines()[0] if m.group(1).strip() else ""
        if not re.match(r"^(flowchart|graph)\s+(TD|TB|LR|RL|BT)\b", first):
            errs.append(f"mermaid blocks must be flowcharts (got: {first[:40]!r})")
    return errs, warns


def main(argv):
    if argv:
        files = [Path(a) if Path(a).is_absolute() else (Path.cwd() / a) for a in argv]
    else:
        files = sorted((ROOT / "content").glob("*.md")) + sorted((ROOT / "trees").glob("*.json"))
    total_errs = 0
    for f in files:
        if not f.exists():
            print(f"ERROR {f}: file not found")
            total_errs += 1
            continue
        if f.suffix == ".md":
            errs, warns = check_page(f)
        elif f.suffix == ".json":
            errs, warns = check_tree(f)
        else:
            continue
        rel = f.relative_to(ROOT) if ROOT in f.parents else f
        for e in errs:
            print(f"ERROR {rel}: {e}")
        for w in warns:
            print(f"warn  {rel}: {w}")
        total_errs += len(errs)
    if not argv:
        have_pages = {p.stem for p in (ROOT / "content").glob("*.md")}
        have_trees = {p.stem for p in (ROOT / "trees").glob("*.json")}
        for missing in sorted(PAGES - have_pages):
            print(f"MISSING page content/{missing}.md")
        for missing in sorted(set(TREES) - have_trees):
            print(f"MISSING tree trees/{missing}.json")
    print(f"{len(files)} file(s) checked, {total_errs} error(s)")
    return 1 if total_errs else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
