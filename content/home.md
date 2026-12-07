# Azure Architecture Field Guide

A working reference for architects who review proposed designs and design complex application and AI workloads on Azure and Microsoft Entra. It is built around the decisions you actually have to make: which of several similar services fits, what you give up by choosing it, and what to ask before you sign off.

## What this guide is for

Most Azure requirements can be met by three or four different services "on some level". Certification study teaches what each service is. This guide is about choosing between them and defending the choice:

- **Reviewing a design someone else proposed.** Confirm it, change it, or send it back, with reasons a delivery team can act on.
- **Designing from requirements.** Turn recovery time objective (RTO), recovery point objective (RPO), availability, security, cost and performance requirements into concrete service, tier and topology choices.
- **Refreshing knowledge.** Azure has renamed, retired and added a lot in the last three years. [What changed since AZ-305](#/whats-changed) lists the changes that affect design decisions.

Every chapter follows the same shape: an at-a-glance comparison, then best fit, avoid when, pros, cons, gotchas, cost model and reliability notes for each option, then head-to-head comparisons for the pairs people confuse, common mistakes, and review questions.

## Start with the task in front of you

| You need to | Go to |
|---|---|
| Review an architecture someone has proposed | [How to review an architecture](#/review-method), then the [checklists](#/checklists) |
| Choose between similar services | [Decision trees](#/trees), then the chapter each result links to |
| Set or challenge RTO, RPO and availability targets | [Reliability fundamentals](#/reliability-fundamentals), [Classify workload criticality](#/tree/workload-criticality) |
| Design disaster recovery | [Disaster recovery strategies](#/dr-strategies), [Service resiliency matrix](#/service-resiliency-matrix), [Choose a DR strategy](#/tree/dr-strategy) |
| Design or review an AI workload | [Microsoft AI platform landscape](#/ai-overview), [AI workload architecture](#/ai-architecture), [Choose an AI build approach](#/tree/ai-build-approach) |
| Check a design fits the network it will land on | [Network topology](#/network-topology), [Network security and inspection](#/network-security), [DNS design](#/dns) |
| Reduce cost without breaking a requirement | [Cost optimization](#/cost-optimization), [Cost levers by service](#/cost-by-service), [Cost triage](#/tree/cost-triage) |
| Find out whether something you remember still exists | [What changed since AZ-305](#/whats-changed), [Glossary](#/glossary) |

## How the guide is organized

| Section | What it covers |
|---|---|
| **Foundations** | The [Well-Architected Framework](#/waf-overview) pillars, checklists and trade-offs. [Architecture styles](#/architecture-styles) and design principles. The full [cloud design patterns](#/patterns) catalog and [antipatterns](#/antipatterns). [Governance and landing zones](#/governance-landing-zones). |
| **Reliability and DR** | [Fundamentals](#/reliability-fundamentals) (service level objectives, composite availability, zones, regions). [DR strategies](#/dr-strategies) from backup and restore to active-active. A per-service [resiliency matrix](#/service-resiliency-matrix). [Backup and recovery](#/backup-recovery). |
| **Application platform** | [Compute](#/compute) and [containers](#/containers). [Messaging and eventing](#/messaging). [APIs, workflows and integration](#/integration). |
| **Data** | [Databases and data stores](#/data-stores), [storage](#/storage) and [analytics platforms](#/analytics). |
| **Networking** | [Topology](#/network-topology), [hybrid connectivity](#/hybrid-connectivity), [security and inspection](#/network-security), [load balancing](#/load-balancing), [private connectivity](#/private-connectivity) and [DNS](#/dns). |
| **Identity and security** | [Identity with Microsoft Entra](#/identity), [security architecture](#/security), [data protection and key management](#/data-protection). |
| **AI workloads** | The [platform landscape](#/ai-overview), [models and deployment types](#/ai-models), [reference architecture](#/ai-architecture), [retrieval-augmented generation](#/ai-rag) and [agents](#/ai-agents). |
| **Cost, performance and operations** | [Cost optimization](#/cost-optimization), [cost levers by service](#/cost-by-service), [performance efficiency](#/performance) and [operational excellence](#/operations). |

## Decision trees

The guide has close to fifty interactive [decision trees](#/trees) grouped by concern: architecture, reliability and DR, networking, data, AI solutions, security, cost efficiency, performance and operations. Each one:

- asks the hard constraints first (compliance, protocols, control needs), then workload shape, then preferences
- ends in a specific recommendation: the service and the tier or configuration
- shows **why it fits**, the **trade-offs you accept**, what to **check before committing**, and when to **consider an alternative**
- has a **full map** view so you can see the whole decision at once, and an **all outcomes** view for comparing options side by side
- keeps your path in the page address, so you can paste the link into a design record

Good trees to start with:

| Concern | Trees |
|---|---|
| Architecture | [Compute service](#/tree/compute-selection), [container platform](#/tree/container-platform), [messaging service](#/tree/messaging-selection), [architecture style](#/tree/architecture-style) |
| Reliability and DR | [Workload criticality](#/tree/workload-criticality), [availability design](#/tree/availability-design), [DR strategy](#/tree/dr-strategy), [backup strategy](#/tree/backup-strategy) |
| Data | [Data store](#/tree/data-store-selection), [relational database](#/tree/relational-database), [storage service](#/tree/storage-selection) |
| Networking | [Load balancer](#/tree/load-balancer-selection), [egress design](#/tree/egress-design), [DNS design](#/tree/dns-design), [hybrid connectivity](#/tree/hybrid-connectivity) |
| AI solutions | [Build approach](#/tree/ai-build-approach), [prompt, RAG or fine-tune](#/tree/ai-customization), [deployment type](#/tree/ai-deployment-type), [vector store](#/tree/ai-vector-store), [agent orchestration](#/tree/ai-agent-orchestration) |
| Security | [Workload identity](#/tree/workload-identity), [private access to PaaS](#/tree/private-access), [firewall and inspection](#/tree/firewall-inspection), [key management](#/tree/key-management) |
| Cost efficiency | [Commitment model](#/tree/cost-commitment), [cost against reliability](#/tree/cost-vs-reliability), [storage tier and redundancy](#/tree/storage-tier-redundancy) |
| Performance | [Scaling strategy](#/tree/scaling-strategy), [caching strategy](#/tree/caching-strategy), [performance triage](#/tree/performance-triage) |

> [!TIP]
> A tree gives you a defensible starting point and the questions that matter. It does not replace judgment. When two answers are both partly true, walk both branches and compare the outcomes, then record which constraint decided it.

## Five habits that catch most problems

These apply to every review, whatever the workload.

1. **Get the numbers first.** Availability target, RTO, RPO, peak load, data volume, latency target, budget. A design cannot be right or wrong without them, only expensive or cheap.
2. **Follow one request end to end, then break each hop.** For every component on the path ask what happens when it is slow, down, or throttling. Most reliability gaps are visible on the diagram once you do this.
3. **Find the shared dependencies.** Identity, DNS, the network hub, the firewall path, key vaults, the container registry, the deployment pipeline. A workload is never more available than the things it cannot run without.
4. **Ask what each tier choice is buying.** Premium tiers are often selected for one feature such as private networking or zone redundancy. Confirm the feature is needed and that a cheaper tier does not now offer it.
5. **Ask who operates it.** A design the team cannot deploy, monitor, patch and recover is not finished, however good the diagram looks.

## How to read the guidance

- **Recommendations are defaults, not rules.** Each one states the conditions it assumes. If your conditions differ, the trade-off sections tell you what changes.
- **Numbers are deliberately sparse.** Service level agreements, limits and prices change. The guide describes behavior and relative cost, and links to the Microsoft page that holds the current figure.
- **Preview features are marked.** Do not put a preview feature on the critical path of a production design without an exit plan.
- **Sources are listed on every page.** The guide summarizes and compares. Microsoft Learn remains the authority.

> [!WARNING]
> Azure changes monthly. This guide was checked against Microsoft Learn in December 2026. Confirm names, tiers, limits, regional availability and preview status before you commit a design to them.

## Sources

- [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/)
- [Azure Architecture Center](https://learn.microsoft.com/en-us/azure/architecture/)
- [Application architecture guide](https://learn.microsoft.com/en-us/azure/architecture/guide/)
- [Cloud design patterns](https://learn.microsoft.com/en-us/azure/architecture/patterns/)
- [AI architecture design](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/)
- [Cloud Adoption Framework](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/)
- [Azure reliability documentation](https://learn.microsoft.com/en-us/azure/reliability/)
