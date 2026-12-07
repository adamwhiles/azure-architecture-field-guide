# Azure Architecture Field Guide

A practical reference and a set of interactive decision trees for reviewing and designing Azure, Microsoft Entra and AI workload architectures. It focuses on choosing between similar services: pros, cons, trade-offs, best-fit scenarios and the questions to ask in a design review.

This is an independent guide. It is not published or endorsed by Microsoft. It summarizes and compares public Microsoft Learn guidance and links to the source on every page. Azure changes monthly: confirm names, tiers, limits and preview status on Microsoft Learn before committing a design to them.

## What is in it

- **Chapters** (`content/*.md`): Well-Architected Framework, architecture styles, design patterns, reliability and DR, compute, containers, data, storage, analytics, networking, identity, security, AI workloads, cost, performance and operations.
- **Decision trees** (`trees/*.json`): guided questions that end in a specific recommendation with reasons, trade-offs, checks and alternatives. Each tree also has a full map and an all-outcomes view.
- **Checklists and templates**: requirements intake, RTO and RPO worksheet, review checklists, decision record and findings templates.

## How it works

The site is static and has no build step.

| File | Purpose |
|---|---|
| `index.html`, `assets/` | The page shell, styles and renderer |
| `site.json` | Navigation, page slugs, tree ids and categories |
| `content/<slug>.md` | One Markdown file per page |
| `trees/<id>.json` | One JSON file per decision tree |
| `tools/validate.py` | Checks pages and trees against the authoring spec |
| `tools/check_links.py` | Checks that external links still resolve |
| `CONTRIBUTING.md` | The authoring spec: formats, style and accuracy rules |

The renderer loads [marked](https://marked.js.org/) and [Mermaid](https://mermaid.js.org/) from the jsDelivr CDN at pinned versions.

## Run it locally

Browsers block `fetch` from `file://`, so serve the folder over HTTP:

```bash
python3 -m http.server 4173
```

Then open `http://localhost:4173`. When served from localhost, the open page re-renders within a few seconds of its Markdown file changing.

## Publish with GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repository, open **Settings**, then **Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, choose the `main` branch and the `/ (root)` folder, then save.
4. The site appears at `https://<account>.github.io/<repository>/` after a minute or two.

The empty `.nojekyll` file tells GitHub Pages to serve the files as they are.

## Edit or add content

1. Edit a file in `content/` or `trees/`. To add a page or tree, register it in `site.json` first.
2. Run the validator and fix any errors:

```bash
python3 tools/validate.py
```

3. Commit and push. There is nothing to build.

Read `CONTRIBUTING.md` before writing. The accuracy rules matter: verify against Microsoft Learn, never invent numbers, mark preview features, and keep the guide free of anything specific to one organization.
