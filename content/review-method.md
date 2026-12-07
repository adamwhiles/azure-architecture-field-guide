# How to review an architecture

A repeatable method for reviewing a proposed design, and the same steps in a different order for designing one from requirements. It tells you what to ask for, what to look at first, the signs of trouble, and how to write findings a delivery team can act on.

## The short version

1. **Get the requirements as numbers** before looking at the diagram.
2. **Classify criticality.** It sets how much redundancy, security and operational rigor is proportionate.
3. **Walk one request end to end**, then fail each hop.
4. **List the shared dependencies** the workload cannot run without.
5. **Challenge each service and tier choice**: is there a simpler or cheaper fit, and what is the premium tier buying?
6. **Walk the five Well-Architected pillars** with a short question set for each.
7. **Write findings ranked by risk**, separating must-fix from advice, and record decisions.

A review is not a search for the perfect architecture. It answers one question: given these requirements and constraints, are the risks in this design understood and acceptable?

## Before the review: what to ask for

Send this list ahead of time. A missing item is itself a finding, because it usually means the decision has not been made.

| Ask for | Why you need it |
|---|---|
| A context diagram: users, external systems, data flows in and out | Shows the real boundary and the dependencies nobody drew |
| A component diagram with the Azure services, tiers and regions | The thing you are reviewing |
| A network view: virtual networks, subnets, ingress path, egress path, DNS, private endpoints | Most integration failures are network or DNS failures |
| Non-functional requirements with numbers (see the next section) | Without them you can only give opinions |
| Data inventory: what data, its classification, volume, growth, retention, residency | Drives the data store, security and DR choices |
| Identity model: who the users are, how workloads authenticate to each other | Catches secrets, over-privilege and wrong tenant models early |
| Operations model: who deploys, monitors, patches and is on call | A design nobody can run is not finished |
| A cost estimate with the assumptions behind it | Shows whether tiers were chosen deliberately |
| Known constraints: platform policies, allowed regions, mandated tooling, deadlines, skills | Explains choices that otherwise look wrong |
| Decisions already made and the alternatives rejected | Stops you re-arguing settled points, and exposes unexamined ones |

## Step 1: turn requirements into numbers

Teams state requirements as adjectives. Your first job is to convert them.

| They say | Ask | You need |
|---|---|---|
| "Highly available" | What does an hour of downtime cost? Is planned maintenance downtime acceptable? During which hours does it matter? | An availability service level objective (SLO), such as 99.9 percent measured monthly over business hours |
| "We need DR" | If the region is lost, how long can the business run without this? How much recent data can be re-entered or lost? | A recovery time objective (RTO) and recovery point objective (RPO) per capability, not one pair for the whole system |
| "Fast" | For which operation, measured where, at what percentile, under what load? | A latency target such as 95th percentile under 500 ms at peak |
| "Scalable" | What is peak load today, expected in two years, and the largest plausible spike? | Requests per second, concurrent users, data growth per month |
| "Secure" | What is the data classification? Which regulations apply? Who are the adversaries? Is it internet-facing? | A control baseline (see [security controls](#/tree/security-controls)) |
| "Cost effective" | What is the budget? What is the unit of value: per user, per transaction, per tenant? | A budget and a unit cost target |
| "AI-powered" | What task, measured how? What is good enough? What happens when the model is wrong? | A success measure, an evaluation plan and a fallback |

> [!WARNING]
> The most common requirement failure is a single RTO and RPO for "the application". Different capabilities have different tolerances. Order entry may need minutes; reporting can wait a day. One number forces you to over-build the cheap parts or under-build the critical one.

Push back when the numbers do not match each other. A 99.99 percent availability target with a four-hour RTO, a single region and no budget for a second one is a contradiction, not a requirement.

## Step 2: classify criticality

Criticality decides what is proportionate. A design can be wrong by being too weak for a critical workload or too elaborate for a minor one, and the second is just as common.

Use [Classify workload criticality](#/tree/workload-criticality) to place the workload in a tier, then check that the design's redundancy posture, DR strategy and operational commitments match that tier. [Reliability fundamentals](#/reliability-fundamentals) explains the tiers and the availability math.

| If the workload is | Expect to see | Be suspicious of |
|---|---|---|
| Mission-critical | Multi-region, zone-redundant in each, automated failover, tested DR, health modeling, deployment rings | Any single-instance component, any manual failover step, untested runbooks |
| Business-critical | Zone-redundant in one region, a defined and tested cross-region recovery path, backups in another region | "Geo-redundant storage" presented as the whole DR plan |
| Business-operational | Zone redundancy where it is cheap, backup and restore, infrastructure as code to redeploy | Active-active multi-region (usually unjustified cost and complexity) |
| Low or administrative | Single zone, backups, redeploy from code | Premium tiers, complex networking, anything bespoke |

## Step 3: walk the request path, then break it

Take the most important user journey. Trace it across the diagram from the client to the data and back. At each hop write down four things.

| At each hop | Question |
|---|---|
| Failure | What happens to the request if this is down, slow, or throttling? Is there a timeout, a retry with backoff, a circuit breaker, a fallback? |
| Redundancy | Is it zone-redundant? Is that automatic or a tier and setting someone must choose? |
| Scale | What is its limit (requests, connections, throughput units, tokens per minute)? What happens at the limit? |
| State | Does it hold state? If so, where is the second copy and how stale can it be? |

Then trace the paths nobody draws:

- **Egress.** How does the workload reach the internet, Microsoft control planes, and platform services? Through a NAT gateway, a firewall, or a forced tunnel to another location? See [egress design](#/tree/egress-design).
- **Name resolution.** Which DNS servers does each component use, and do they return private or public addresses for platform services? See [DNS design](#/dns).
- **Deployment.** How does new code and configuration reach production, and can it be rolled back?
- **Operations.** How do operators and support staff get in, and what do they see when something breaks?
- **Recovery.** In a regional failure, what is the sequence of actions, who decides, and how long does each step take?

Multiplying the availability of every serial hop gives the composite availability. It is almost always lower than the team expects. [Reliability fundamentals](#/reliability-fundamentals) shows the calculation.

## Step 4: find the shared dependencies

A workload inherits the availability, latency and recovery time of everything it cannot run without. These rarely appear on the workload diagram because another team owns them.

| Dependency | What to check |
|---|---|
| Identity | Can the workload start and serve requests if token issuance is degraded? Are managed identities used, with tokens cached? |
| DNS | Does resolution depend on servers in another location? What happens to private endpoint resolution if they are unreachable? |
| Network hub | Is there one regional hub? If that region fails, can the DR region still route? |
| Inspection path | Does traffic leave Azure for inspection elsewhere and come back? That location and the links to it are now part of the workload's availability and latency. |
| Key and secret stores | Is a key vault on the hot path? Does it exist in the DR region? What about customer-managed keys? |
| Container and package registries | Can the DR region pull images if the primary region is down? |
| Deployment pipeline and agents | Can you deploy to the DR region during the incident that requires it? |
| Monitoring | If the monitoring workspace is in the failed region, how do you see the failover working? |
| On-premises systems | Which calls go back to a data center, and what is its DR story? |

> [!WARNING]
> **The hairpin check.** In many enterprises, Azure traffic is routed through central or on-premises firewalls for inspection, and DNS is answered by on-premises servers. That is a valid transitional design, but every workload landing there inherits it. An Azure workload with a 15 minute RTO cannot meet it if its traffic path or name resolution depends on a data center with a four hour RTO. Ask the question in every review. See [Network security and inspection](#/network-security) for the pattern, its consequences and what should bypass it.

## Step 5: challenge the service choices

For each significant service on the diagram ask three questions.

**Why this service and not its nearest neighbor?** The honest answer is often familiarity. The decision trees give you the neighbor and the discriminating question:

| Choice on the diagram | Nearest neighbors to test against | Tree |
|---|---|---|
| Azure Kubernetes Service | Container Apps, App Service | [Container platform](#/tree/container-platform) |
| Virtual machines | App Service, Container Apps, scale sets | [Compute service](#/tree/compute-selection) |
| Azure Cosmos DB | Azure SQL Database, PostgreSQL | [Data store](#/tree/data-store-selection) |
| SQL Managed Instance | Azure SQL Database, SQL Server on VMs | [Relational database](#/tree/relational-database) |
| Service Bus, Event Grid or Event Hubs | Each other | [Messaging service](#/tree/messaging-selection) |
| Application Gateway or Front Door | Each other, or both | [Load balancer](#/tree/load-balancer-selection) |
| API Management Premium | A v2 tier, or no gateway | [API Management tier](#/tree/api-management-tier) |
| Fine-tuned model | Retrieval-augmented generation, prompt design | [Prompt, RAG or fine-tune](#/tree/ai-customization) |
| Multi-agent system | A single agent, or a workflow | [Agent orchestration](#/tree/ai-agent-orchestration) |

**What is this tier buying?** Premium tiers are frequently chosen for one capability: virtual network integration, private endpoints, zone redundancy, a service level agreement, or a scale limit. Confirm the capability is required, then check whether a cheaper or newer tier now includes it. [Cost levers by service](#/cost-by-service) lists the usual cases.

**Is the hard part actually designed?** Diagrams show boxes. The risk lives in the things between and behind them: partition keys, consistency levels, idempotency, schema changes, failover sequencing, quota, token limits. If the design says "Cosmos DB" with no partition key, or "active-active" with no conflict strategy, the decision has not been made yet.

## Step 6: walk the five pillars

A compact pass. The full checklists are in the [Well-Architected Framework](#/waf-overview) chapter and the [checklists](#/checklists) page.

### Reliability

- What are the SLO, RTO and RPO, and does the composite of the chosen services and tiers reach them?
- Which components are single-instance or single-zone? Is each one a deliberate, recorded choice?
- For each data store: how is it replicated, how stale can the replica be, who triggers failover, and how long does failover take?
- What is the DR strategy by name ([backup and restore, warm standby, active-active](#/dr-strategies)), and when was it last tested?
- Does the secondary region have quota and capacity for the failover load?
- What degrades gracefully, and what takes the whole system down?

### Security

- How does each component authenticate to the next? Any secrets, keys or connection strings where a [managed identity](#/tree/workload-identity) would work?
- Which endpoints are reachable from the internet? Is that intended? What protects them ([edge protection](#/tree/edge-protection))?
- Is data-plane access to platform services [private](#/tree/private-access), and does DNS resolve to the private address from everywhere that needs it?
- What is the data classification and where does the data rest and transit? Who holds the keys ([key management](#/tree/key-management))?
- What can an attacker reach from a compromised component? Is the blast radius bounded?
- What is logged, where, for how long, and who looks at it?

### Cost optimization

- What is the monthly estimate and the unit cost? Which three line items dominate?
- Which resources run all the time but are used some of the time? Can they scale in or to zero?
- Is steady-state compute covered by a [commitment](#/tree/cost-commitment)?
- What do the non-production environments cost relative to production?
- Which hidden meters apply: data transfer, log ingestion, firewall and private endpoint data processing, AI tokens?
- Is the redundancy level [proportionate to criticality](#/tree/cost-vs-reliability)?

### Operational excellence

- Is everything deployed from code through a pipeline, including the network and the DR region?
- How is a bad deployment detected and rolled back ([deployment strategy](#/tree/deployment-strategy))?
- What does the team see when it breaks: health model, dashboards, alerts tied to SLOs?
- Who is on call, and do they have the access and runbooks to act?
- How are patches, certificate renewals, key rotations and model upgrades handled?

### Performance efficiency

- What are the latency and throughput targets, and has anything been load tested against them?
- Where is the bottleneck expected: compute, database, a downstream limit, the network path?
- How does each tier [scale](#/tree/scaling-strategy), how fast, and to what ceiling?
- What is [cached](#/tree/caching-strategy), where, and how is it invalidated?
- How many network hops and regions does a request cross? Does any of it hairpin?

## Additional questions for AI workloads

AI designs need everything above plus a set of questions that have no equivalent in conventional applications. The detail is in [AI workload architecture](#/ai-architecture).

| Area | Ask |
|---|---|
| Use case | What decision or task does the model support? What is the measure of success, and what is "good enough"? |
| Build approach | Why custom build rather than an existing copilot or a low-code agent ([build approach](#/tree/ai-build-approach))? |
| Evaluation | Is there a test set and an automated evaluation? How will a model version change be regression-tested? |
| Grounding | Where does the knowledge come from? How fresh must it be? How is it [retrieved](#/ai-rag)? |
| Access trimming | Can a user get an answer built from documents they are not allowed to read? |
| Model and deployment | Which [deployment type](#/tree/ai-deployment-type)? Where is data processed? What is the quota, and what happens on a 429? |
| Capacity and resilience | Is there a second deployment or region, spillover, or a gateway ([capacity and resilience](#/tree/ai-capacity-resilience))? |
| Safety | What stops prompt injection through retrieved content or tool output? What content filters apply? |
| Agency | What can the agent do, with whose identity, and what needs human approval? |
| Cost | What is the cost per interaction at expected volume? Is there a token budget and a cap? |
| Network path | Do model calls stay on private endpoints inside Azure, or do they cross an inspection hairpin that adds latency to every streamed token? |
| Lifecycle | Who owns prompt changes, model retirements and re-evaluation? |

## Red flags

Signs that deserve a closer look. None is automatically wrong; each needs an explanation.

| You see | Why it matters | Ask |
|---|---|---|
| One region, with an RTO under an hour for regional failure | Redeploying and restoring a region takes hours at best | What is the actual recovery sequence and how long was it last time you tried? |
| "Geo-redundant storage" as the DR plan | Replication is asynchronous, and failover of the account does not bring back compute, databases or networking | What is the RPO of the replica, and what runs in the other region? |
| DR that has never been exercised | Untested recovery fails on the details: quota, DNS, secrets, firewall rules | When is the first test and what is the pass criterion? |
| Kubernetes for three services and one team | High operational cost for capabilities not being used | What do you need from the Kubernetes API that Container Apps does not give you? |
| Microservices that all share one database | A distributed monolith: the coupling of a monolith with the failure modes of a distributed system | Which service owns which tables? |
| Long synchronous call chains | Availability multiplies down and latency adds up | Which calls could be asynchronous? |
| Connection strings and keys in app settings | Secrets leak and never get rotated | Why not managed identity? |
| Public endpoints on data services "restricted by IP" | Weak boundary, easy to misconfigure, exfiltration path open | Why not private endpoints? |
| Private endpoints with no DNS design | Clients resolve the public address and bypass the endpoint or fail | Show the resolution path from each client location |
| No egress design | Platform services that need outbound access to Microsoft break behind forced tunneling | How does each service reach its control plane? |
| Every tier is Premium | Tiers picked for safety, not need | What does each premium tier buy? |
| Every tier is the cheapest | Service level agreements, zone redundancy and network isolation are often missing | Which tiers have no SLA or no zone support? |
| No autoscale rules, or autoscale with no ceiling | Either over-provisioned or an unbounded bill | What are the minimum, maximum and trigger? |
| A cache with no invalidation story | Stale data bugs | How does an update reach the cache? |
| An AI feature with no evaluation plan | Nobody can tell whether a change made it better or worse | How do you know it works today? |
| An agent with broad write permissions | Excessive agency: a prompt injection becomes an incident | Which actions need approval, and whose identity is used? |
| Preview services on the critical path | No SLA, features can change or be withdrawn | What is the exit plan? |
| A retired or retiring service or tier | Forced migration during the life of the system | See [what changed](#/whats-changed) |
| "The platform team handles that" | Unowned gaps between workload and platform | Which platform team, and have they agreed? |

## Writing the outcome

Findings that are vague or unranked get ignored. Use a fixed shape.

**Rank by risk, not by the order you found them.** For each finding state the risk in business terms, the evidence, and the smallest change that addresses it.

| Severity | Meaning | Expected response |
|---|---|---|
| Blocker | The design cannot meet a stated requirement, or creates an unacceptable security or compliance exposure | Must be resolved before build or go-live |
| High | A requirement is at risk under plausible conditions | Resolve, or have the business owner accept the risk in writing |
| Medium | Not a requirement breach, but likely to cause cost, incidents or rework | Plan the fix; agree a date |
| Advisory | A better option exists | Team's call |

**Give the verdict in one of three forms.** Approved. Approved with conditions (list them, each with an owner and date). Rework required (list the blockers).

**Separate the requirement problem from the design problem.** "The design does not meet the RTO" and "the RTO is not credible for this budget" are different findings with different owners.

**Record the decisions.** Each significant choice gets an architecture decision record: context, options considered, decision, consequences. The [checklists](#/checklists) page has a template. If you used a decision tree, paste the link to the path you took.

> [!TIP]
> When you disagree with a choice but cannot show that it breaks a requirement, say so as an advisory and move on. Reviews lose authority when preferences are presented as defects.

## Designing from scratch: the order of decisions

The same method, run forward. Each step narrows the next, so resist choosing services first.

| Order | Decision | Use |
|---|---|---|
| 1 | Requirements as numbers, constraints, data classification | The table in step 1 |
| 2 | Criticality tier and targets | [Workload criticality](#/tree/workload-criticality) |
| 3 | Where it lands: subscription, landing zone, region, network constraints | [Landing zone placement](#/tree/landing-zone-placement), [governance and landing zones](#/governance-landing-zones) |
| 4 | Architecture style | [Architecture style](#/tree/architecture-style) |
| 5 | Availability and DR posture | [Availability design](#/tree/availability-design), [DR strategy](#/tree/dr-strategy) |
| 6 | Data stores, because they are the hardest to change and to fail over | [Data store](#/tree/data-store-selection), [relational database](#/tree/relational-database) |
| 7 | Compute | [Compute service](#/tree/compute-selection), [container platform](#/tree/container-platform) |
| 8 | Communication between components | [Messaging service](#/tree/messaging-selection), [integration service](#/tree/integration-service) |
| 9 | Ingress, egress, private access and DNS | [Load balancer](#/tree/load-balancer-selection), [egress design](#/tree/egress-design), [private access](#/tree/private-access), [DNS design](#/tree/dns-design) |
| 10 | Identity and security controls | [Workload identity](#/tree/workload-identity), [user identity](#/tree/user-identity), [security controls](#/tree/security-controls) |
| 11 | AI components, if any | [Build approach](#/tree/ai-build-approach) and the AI trees |
| 12 | Operations: deployment, observability, backup | [Deployment strategy](#/tree/deployment-strategy), [backup strategy](#/tree/backup-strategy) |
| 13 | Cost model and commitments | [Cost against reliability](#/tree/cost-vs-reliability), [commitment model](#/tree/cost-commitment) |
| 14 | Validate: walk the request path, fail each hop, compute composite availability, review against the pillars | Steps 3 to 6 above |

> [!TRADEOFF]
> Data comes before compute in this order on purpose. Compute is replaceable: you can move a stateless service from App Service to Container Apps in a sprint. A data store choice, its partitioning and its replication model shape RPO, consistency, cost and failover behavior for the life of the system.

## Common review mistakes

- **Reviewing the diagram instead of the requirements.** A tidy diagram can meet none of them.
- **Accepting a service level agreement as an availability design.** An SLA is a refund policy. The design determines what users experience.
- **Checking the workload and ignoring the platform it lands on.** The network path, DNS and policy constraints change what works.
- **Treating every finding as equally important.** Three blockers get lost among thirty advisories.
- **Reviewing once.** The design that goes live differs from the one approved. Agree a second, shorter review before production.
- **Solving for scale that is not coming.** Complexity added for hypothetical load costs reliability and money now.

## Sources

- [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/)
- [Design review checklist for Reliability](https://learn.microsoft.com/en-us/azure/well-architected/reliability/checklist)
- [Design review checklist for Security](https://learn.microsoft.com/en-us/azure/well-architected/security/checklist)
- [Design review checklist for Cost Optimization](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/checklist)
- [Design review checklist for Operational Excellence](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/checklist)
- [Design review checklist for Performance Efficiency](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/checklist)
- [Recommendations for performing failure mode analysis](https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis)
- [Recommendations for defining reliability targets](https://learn.microsoft.com/en-us/azure/well-architected/reliability/metrics)
- [Architecture decision record](https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record)
- [Application architecture guide](https://learn.microsoft.com/en-us/azure/architecture/guide/)
- [AI workloads on Azure](https://learn.microsoft.com/en-us/azure/well-architected/ai/)
