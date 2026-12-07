# Authoring spec

This guide is a static site with no build step. `index.html` loads `site.json`, renders Markdown pages from `content/`, and renders interactive decision trees from `trees/`. To add or change content, edit those files and run the validator.

```bash
python3 tools/validate.py
```

## Who the guide is for

A practicing cloud architect who passed AZ-305 some time ago and now has to (a) review architectures other teams propose and confirm, change or reject them, and (b) design complex application and AI workloads with explicit RTO/RPO, reliability, DR, security, cost and performance decisions. Their hardest problem is choosing between similar services that could all meet the requirement on some level. The guide's core value is therefore: **pros, cons, trade-offs, best-fit scenarios, avoid-when scenarios, and the questions to ask in a review**.

The guide is public and generalized. It must contain nothing specific to any company: no organization names, people, internal systems, tenant details or project names. Vendor and product names are fine.

## Accuracy rules

1. Content must match current Microsoft offerings. Verify names, tiers, GA or preview status, limits and retirement dates against `learn.microsoft.com` rather than writing from memory. Products get renamed often.
2. Never invent numbers. An SLA percentage, limit, RPO/RTO figure or date goes in only if you read it on a Microsoft page. Otherwise describe it qualitatively and link to where the current number lives.
3. No currency prices. Describe cost models and relative cost (for example "roughly doubles compute cost", "billed per vCore-second").
4. Mark preview features as "(preview)". Flag retirements with the date.
5. When Microsoft guidance and field experience differ, give Microsoft's position and label the other as field experience.
6. Use `https://learn.microsoft.com/en-us/...` URLs.

## Writing style

- Dense and practical. Short paragraphs, tables for comparisons, bullets for lists of discrete items. No filler and no marketing language.
- Lead with the decision, then the reasoning.
- American English spelling, matching Microsoft's documentation and product names.
- Plain words. Write "use" and "choose", not inflated verbs. Do not use em dashes; use commas, colons or full stops.
- Sentence case headings. Use `##` for main sections and `###` for subsections. No heading deeper than `####`.
- Expand an abbreviation the first time it appears on a page.
- Target 1,800 to 4,500 words per page. A comparison page that needs more can run longer.

## Pages: `content/<slug>.md`

GitHub-flavored Markdown. The slug must exist in `site.json`.

Required shape:

```markdown
# Page title

One or two sentences saying what decisions this page helps with.

## First section
...

## Sources

- [Title of Microsoft Learn page](https://learn.microsoft.com/en-us/...)
```

Recommended sections for a service-comparison page:

1. **At a glance**: one comparison table across all options (rows are options; columns such as best fit, scaling model, networking, pricing model, operational burden, key limits).
2. **One `###` per option** with these labeled bullets: `**Best fit:**`, `**Avoid when:**`, `**Pros:**`, `**Cons and trade-offs:**`, `**Gotchas:**`, `**Cost model:**`, `**Reliability:**`.
3. **Head-to-head** sections for the pairs people confuse most ("X or Y?").
4. **Common mistakes** seen in proposed designs.
5. A `[!REVIEW]` callout with the questions to ask.
6. Embedded decision trees.
7. `## Sources`.

### Callouts

```markdown
> [!TIP]
> Body text. Can span lines and include **bold**, lists and links.
```

Types: `NOTE` (context), `TIP` (practical advice), `WARNING` (a risk or common failure), `TRADEOFF` (what you give up), `REVIEW` (questions to ask when reviewing a design), `CHANGED` (a rename, retirement or major change in recent years).

### Links

- Another page: `[Compute services](#/compute)`
- A decision tree: `[Choose a compute service](#/tree/compute-selection)`
- The tree index: `[all decision trees](#/trees)`
- External: full `https://` URL
- In-page anchors and relative file links are not supported.

### Embedding a decision tree

Put this on a line of its own. It renders the interactive tree inline.

```markdown
{{tree:compute-selection}}
```

### Diagrams

Fenced `mermaid` blocks are supported for flowcharts only (`flowchart LR` or `flowchart TD`). Keep them small (under 15 nodes), wrap every label in double quotes, and do not use HTML, icons or styling directives.

````markdown
```mermaid
flowchart LR
  user["Users"] --> fd["Azure Front Door"]
  fd --> app["App Service (zone redundant)"]
```
````

## Decision trees: `trees/<id>.json`

The id must exist in `site.json` with its category. Every text field is plain text: no Markdown, no HTML, no backticks.

```json
{
  "id": "example-tree",
  "title": "Choose an example service",
  "category": "architecture",
  "summary": "One sentence shown on the tree index card.",
  "intro": "Two or three sentences: when to use this tree and what you need to know before starting.",
  "assumptions": ["Optional list of assumptions the tree makes."],
  "start": "q_control",
  "nodes": {
    "q_control": {
      "type": "question",
      "text": "Do you need full control of the operating system?",
      "help": "Optional: why this question matters or how to tell.",
      "options": [
        { "label": "Yes", "next": "r_vm" },
        { "label": "No", "next": "q_containers" }
      ]
    },
    "r_vm": {
      "type": "result",
      "title": "Azure Virtual Machines",
      "summary": "One to three sentences: the recommendation and the main reason.",
      "why": ["Reason this fits the answers given", "Second reason"],
      "tradeoffs": ["What you give up or take on by choosing this"],
      "watch": ["Gotchas, limits or prerequisites to check"],
      "alternatives": [{ "name": "Azure Virtual Machine Scale Sets", "when": "You need identical instances that autoscale." }],
      "links": [{ "text": "Virtual Machines documentation", "url": "https://learn.microsoft.com/en-us/azure/virtual-machines/" }],
      "guide": "compute"
    }
  },
  "sources": [{ "text": "Choose an Azure compute service", "url": "https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/compute-decision-tree" }]
}
```

Rules:

- Node ids match `^[a-z][a-z0-9_]*$`. Prefix questions with `q_` and results with `r_`.
- Questions: text up to 200 characters, two to five options, option labels up to 80 characters (short labels read better: aim for under 40).
- Every path ends in a result. No cycles. Results can be reached from more than one path.
- Order questions so the most discriminating hard constraints come first (compliance, required protocols, control needs), then workload shape, then preferences such as cost and team skills.
- A tree has 5 to 14 questions and 4 to 14 results. Results should be specific: name the service and the tier or configuration, not just the product family.
- `guide` is the slug of the page that covers the result in depth.
- Results are recommendations, not verdicts. Use `tradeoffs`, `watch` and `alternatives` to show what could change the answer.

## Registered pages and trees

`site.json` is the source of truth for slugs, tree ids and tree categories. Link freely to any page or tree registered there, including ones owned by other chapters.
