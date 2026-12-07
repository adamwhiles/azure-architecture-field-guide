# Well-Architected Framework

Use this page to decide which parts of the Azure Well-Architected Framework (WAF) to apply to a design, how to weigh one pillar against another, and which checklist items to press on first in a review. It reflects the framework as published on Microsoft Learn in December 2026.

## What the framework is today

WAF is Microsoft's design framework for a single workload. It is not a compliance standard and it has no pass mark. Microsoft describes a well-architected workload as one that is only as reliable and only as secure as it needs to be, so every recommendation is meant to be prioritized against business requirements.

The framework is published in layers. Know which layer answers which question.

| Layer | What it contains | Use it when |
| --- | --- | --- |
| Pillars | Five pillars, each with design principles, a design review checklist, key design strategies (one article per checklist item), trade-offs, design patterns and a maturity model | Always. This is the base that every other layer assumes |
| Workloads | Pillar guidance reinterpreted for a class of workload (AI, mission-critical, software as a service and others) | The workload matches a published class |
| Service guides | One article per Azure service with a per-pillar checklist and configuration recommendations | You have chosen a service and need to configure or review it |
| Design guides | Cross-pillar how-to articles on one practice (disaster recovery plan, health modeling, monitoring, testing, throttling and others) | You need depth on one practice, not a whole pillar |
| Assessments | The Azure Well-Architected Review questionnaire and specialized variants | You want a scored baseline and a tracked backlog |

> [!NOTE]
> WAF is scoped to a workload team. For guidance on governing a portfolio of workloads through central controls, Microsoft points you to the Cloud Adoption Framework instead. See [Governance and landing zones](#/governance-landing-zones).

## How WAF relates to the Architecture Center and the Cloud Adoption Framework

The three bodies of guidance answer different questions. A proposed design usually needs all three, in this order: organizational constraints, then design quality, then concrete architecture.

| Guidance | Question it answers | Scope | What you take from it in a review |
| --- | --- | --- | --- |
| Cloud Adoption Framework (CAF) | How does the organization adopt, govern, secure and manage Azure? | Whole organization and platform | Landing zone, policies, subscription model, what the platform team provides |
| Well-Architected Framework (WAF) | Is this workload designed and operated well? | One workload | Principles, checklists, trade-offs, maturity targets |
| Azure Architecture Center (AAC) | What does a good solution look like and which technology fits? | Architecture styles, design patterns, technology choices, reference architectures | Architecture style, patterns, service selection, baseline designs to compare against |

Practical consequences:

- AAC reference architectures are written to the WAF pillars, so a "baseline" architecture there is a legitimate yardstick for a proposed design.
- AAC says the organization's adoption strategy should not dictate the architecture style, but it can constrain technology choices and security boundaries. Check platform constraints before judging a design against WAF.
- WAF refers to Azure landing zones often but does not depend on a specific platform implementation.

Related pages in this guide: [Architecture styles and design principles](#/architecture-styles), [Cloud design patterns](#/patterns), [How to review an architecture](#/review-method).

## The five pillars at a glance

| Pillar | Workload concern | Design principles | Checklist |
| --- | --- | --- | --- |
| Reliability | Resiliency, availability, recovery | Design for business requirements; design for resilience; design for recovery; design for operations; keep it simple | RE:01 to RE:10 |
| Security | Data protection, threat detection and mitigation | Plan your security readiness; protect confidentiality; protect integrity; protect availability; sustain and evolve your security posture | SE:01 to SE:12 |
| Cost Optimization | Cost modeling, budgets, reducing waste | Develop cost-management discipline; design with a cost-efficiency mindset; design for usage optimization; design for rate optimization; monitor and optimize over time | CO:01 to CO:14 |
| Operational Excellence | Observability, DevOps practices, safe deployment | Embrace DevOps culture; establish development standards; evolve operations with observability; automate for efficiency; adopt safe deployment practices | OE:01 to OE:11 |
| Performance Efficiency | Scalability, capacity, load testing | Negotiate realistic performance targets; design to meet capacity requirements; achieve and sustain performance; optimize for long-term improvement | PE:01 to PE:12 |

> [!CHANGED]
> Checklist codes are not stable over the years. The Operational Excellence list now has 11 items: Microsoft's What's new log records that the automation guides were consolidated into one and a testing strategy guide was added in early 2026. If you carry an older review template, re-map its codes against the live checklist pages before using it.

## Design principles by pillar

Each principle on Microsoft Learn has a goal and a table of approaches. Microsoft treats those approaches as required considerations, not optional extras. The summaries below are what each principle asks of a design.

### Reliability

- **Design for business requirements.** Agree scope, growth expectations and commitments. Define reliability outcomes per critical user flow, not one generic uptime figure. Account for platform and organizational dependencies that limit design freedom.
- **Design for resilience.** Separate critical-path components from those that can degrade. Identify failure points, isolate faults, scale out critical components, add redundancy in layers and overprovision enough to absorb the loss of an instance.
- **Design for recovery.** Have structured, tested and documented recovery plans that match the negotiated recovery targets and cover the whole system.
- **Design for operations.** Build observable systems, alert on predicted and actual failures, and simulate failures in pre-production and production.
- **Keep it simple.** Set standards, write just enough code and use platform features before custom builds.

### Security

The pillar is organized around the confidentiality, integrity and availability triad, with Zero Trust ideas (verify explicitly, least privilege, assume breach) referenced in each approach.

- **Plan your security readiness.** Segmentation strategy, an incident response plan, known compliance requirements and team-level security standards across the lifecycle.
- **Design to protect confidentiality.** Classify data, guard against exploits and exfiltration, and keep the confidentiality level as data moves between components.
- **Design to protect integrity.** Strong access control scoped by privilege, scope and time; supply chain protection; cryptographic trust (attestation, signing, certificates); immutable and encrypted backups; safeguards that stop the workload running outside its intended purpose.
- **Design to protect availability.** Stop compromised identities from taking control, and put the strongest controls on critical components and flows.
- **Sustain and evolve your security posture.** Asset inventory, threat modeling, periodic security testing, detection and response, post-incident learning, and staying current on patches.

### Cost Optimization

- **Develop cost-management discipline.** Cost model, accountability model, realistic budgets, and communication of cost implications when production insights change the design.
- **Design with a cost-efficiency mindset.** A cost baseline that includes growth, guardrails that enforce upper and lower limits, and environments that are deliberately different from production where that is acceptable.
- **Design for usage optimization.** Use the full capability of the tiers you pay for, scale capacity with demand, prefer active-active where you already pay for the standby, and use the support plan you bought.
- **Design for rate optimization.** Commit where usage is stable, use licensing benefits, choose consumption or fixed pricing by utilization, co-locate where it is safe, and consider lower-cost regions per environment.
- **Monitor and optimize over time.** Classify and capture spend, alert on budget thresholds, revisit design decisions, and decommission what is unused.

### Operational Excellence

- **Embrace DevOps culture.** Shared tools, agile practices with shift-left, documented and regularly validated procedures, and use of central specialist teams.
- **Establish development standards.** Documented requirements, unified source control with a branching strategy that supports independent release, and published trends on bugs, failed updates and time to deploy.
- **Evolve operations with observability.** A monitoring system treated as part of the workload, consistent collection, correlated telemetry from code, clear separation of logs, metrics, traces and profiles, audience-specific dashboards and actionable alerts.
- **Automate for efficiency.** Evaluate every workflow for automation value and prefer reusable templates and frameworks that new projects can adopt.
- **Adopt safe deployment practices.** Infrastructure as code (IaC), small incremental updates, rigorous testing, and progressive exposure with backward and forward compatibility.

### Performance Efficiency

- **Negotiate realistic performance targets.** Agree targets with business owners, prioritize critical flows with tolerance ranges, and start a performance model.
- **Design to meet capacity requirements.** Decide how elastic each flow must be, right-size across the stack, plan capacity, and prove the design with a proof of concept.
- **Achieve and sustain performance.** A performance testing strategy, tests as quality gates, monitoring of business transactions and technical metrics, and action on degradation.
- **Optimize for long-term improvement.** Dedicated optimization time, revisited targets, and adoption of platform and framework improvements.

## Design review checklists

The tables below paraphrase the current checklist on each pillar page. Each code links, on Microsoft Learn, to a key design strategy article. The third column is a review prompt, not Microsoft text.

### Reliability checklist

| Code | Recommendation | What to look for in a review |
| --- | --- | --- |
| RE:01 | Keep the workload design simple and efficient. Avoid complexity that the requirements do not need | Every component maps to a requirement. Ask what could be removed |
| RE:02 | Identify user and system flows and rate them on a criticality scale | A flow inventory with ratings, agreed with the business |
| RE:03 | Use failure mode analysis (FMA) to find dependencies and failure points, and plan mitigations | An FMA per critical flow, including external and platform dependencies |
| RE:04 | Define reliability and recovery targets and use them to drive the design and the health model | Service-level objective (SLO), recovery time objective (RTO) and recovery point objective (RPO) per flow, not one number for everything |
| RE:05 | Add redundancy at several levels, especially for critical flows | Zone and region choices per tier; remaining single points of failure are named |
| RE:06 | Implement a timely, reliable scaling strategy for application, data and infrastructure, with little manual intervention | Scale triggers, scale-out lag, and limits of the least scalable component |
| RE:07 | Add self-preservation and self-healing using built-in features and established cloud patterns | Retries, timeouts, circuit breakers, bulkheads, graceful degradation |
| RE:08 | Test resiliency and availability using chaos engineering principles | Fault injection and failover tests that prove the targets, with dates |
| RE:09 | Have structured, tested and documented disaster recovery (DR) plans aligned to recovery targets, covering every component and the whole system | A runbook, a last test date, and data recovery proven against the RPO |
| RE:10 | Continuously measure health using uptime and reliability indicators across components and critical flows, and retain the data | A health model, alerts on symptoms of user impact, retention long enough for post-incident analysis |

### Security checklist

| Code | Recommendation | What to look for in a review |
| --- | --- | --- |
| SE:01 | Establish a security baseline aligned to compliance requirements, industry standards and platform recommendations, and measure against it regularly | Named baseline and how drift is detected |
| SE:02 | Apply a secure development lifecycle across the software development lifecycle | Threat model, code and dependency scanning, protected pipelines |
| SE:03 | Classify data and systems with sensitivity and information type labels, and let classification drive design | A data classification per store and flow |
| SE:04 | Create intentional segmentation and perimeters across networks, roles, workload identities and resource organization | Blast radius per boundary; what a compromised component can reach |
| SE:05 | Implement strict, conditional and auditable identity and access management for users, team members and system components. Restrict and audit access that is not identity based | Managed identities, least privilege, no shared keys without a reason |
| SE:06 | Isolate, filter and control network traffic on ingress and egress, east-west and north-south | Ingress path, egress control, private access to platform services |
| SE:07 | Encrypt data with modern, industry-standard methods, scoped by classification, preferring native platform encryption | Key ownership and rotation where customer-managed keys are used |
| SE:08 | Harden all workload components by removing unneeded surface area and tightening configuration | Disabled public access, removed defaults, patched images |
| SE:09 | Protect application secrets: hardened storage, restricted access, auditing, and reliable rotation including emergency rotation | Where each secret lives and how it rotates without downtime |
| SE:10 | Implement holistic monitoring with modern threat detection that feeds existing security operations | Log destinations, detections, who receives alerts |
| SE:11 | Establish a testing regimen that prevents issues, validates prevention controls and tests detection | Penetration tests, scanning cadence, detection drills |
| SE:12 | Define and test incident response procedures, from local incidents to disaster recovery, with clear ownership | A named owner and a tested procedure |

### Cost Optimization checklist

| Code | Recommendation | What to look for in a review |
| --- | --- | --- |
| CO:01 | Create a culture of financial responsibility: training, accountability, tooling and automation | A named cost owner in the workload team |
| CO:02 | Create and maintain a cost model covering initial cost, run rate and ongoing cost, with a budget that includes a buffer | A model that shows cost drivers and how cost scales with load |
| CO:03 | Collect and review cost data daily, including metered and amortized costs, trends and forecasts, with alerts and anomaly detection | Tagging or scope that makes the workload's cost visible |
| CO:04 | Set spending guardrails: release gates, governance policies, resource limits and access controls | Budgets, policy limits on tiers and regions |
| CO:05 | Get the best rates: regional pricing, tiers, consumption versus commitment, license portability and purchasing plans | Commitment plan for the stable baseline |
| CO:06 | Align usage to billing increments, and validate billing assumptions for major cost drivers with a proof of concept | The meter for each major component is understood |
| CO:07 | Optimize component costs: remove or optimize legacy, unneeded and underused components and features | Idle or duplicated components |
| CO:08 | Optimize environment costs across pre-production, production, operations and DR, with deliberate differences per environment | Non-production tiers, hours and data volumes |
| CO:09 | Optimize flow costs: align the spend on each flow with its priority | Expensive low-value flows |
| CO:10 | Optimize data costs: tiering, retention, volume, replication, backups, formats and store choice | Retention periods and replication justified by requirements |
| CO:11 | Optimize code costs: meet requirements with fewer or cheaper resources | Hot paths that drive compute or transaction charges |
| CO:12 | Optimize scaling costs: evaluate alternative scaling within scale units and control both demand and supply | Scale-in behavior and minimum instance counts |
| CO:13 | Optimize personnel time: reduce noise, build times and debugging effort | Operational toil created by the design |
| CO:14 | Consolidate resources and responsibility: raise density inside the workload and use central shared services outside it | Shared platform services used where they fit |

### Operational Excellence checklist

| Code | Recommendation | What to look for in a review |
| --- | --- | --- |
| OE:01 | Define standard practices to develop and operate the workload, with clear accountability and a blameless, continuously improving culture | Who runs this in production, and how they learn |
| OE:02 | Standardize routine, ad hoc and emergency operations so that they are consistent and predictable | Runbooks and checklists exist and are maintained |
| OE:03 | Formalize development practices across the lifecycle, from ideation to delivery, and make them transparent | Backlog, change management, definition of done |
| OE:04 | Improve development and quality assurance with industry-standard practices, standard tools, source control, patterns, documentation and style guides | Branching strategy and quality gates |
| OE:05 | Use a standardized infrastructure as code approach, declarative where practical | Everything deployable from code, no portal-only resources |
| OE:06 | Build a workload supply chain that drives all changes through predictable, automated pipelines with testing across environments | One pipeline path to production, including infrastructure |
| OE:07 | Design a monitoring stack that captures telemetry, metrics and logs from infrastructure and code | Correlated telemetry, dashboards per audience, alert ownership |
| OE:08 | Establish a structured incident management process with roles, documented procedures and an architecture designed for rapid detection, diagnosis and recovery | On-call model, severity definitions, escalation path |
| OE:09 | Adopt testing practices that align with business objectives and uphold quality standards | A test strategy covering functional, performance, resilience and security tests |
| OE:10 | Design automation to be reliable, secure and maintainable, and automate repetitive tasks with clear return | Automation has owners, identities and its own monitoring |
| OE:11 | Define safe deployment practices: small incremental releases, quality gates, progressive exposure, and plans for routine and emergency deployments | Rollout pattern, rollback or roll-forward plan, hotfix path |

### Performance Efficiency checklist

| Code | Recommendation | What to look for in a review |
| --- | --- | --- |
| PE:01 | Define numeric performance targets tied to workload requirements, for all flows | Targets as numbers with percentiles, per flow |
| PE:02 | Conduct capacity planning before predicted changes in usage | Expected peak, growth and seasonal events |
| PE:03 | Select services, infrastructure and tiers that can reach the targets and absorb capacity changes | Tier limits compared with peak load |
| PE:04 | Establish consistent performance measurement so that behavior can be compared with baselines over time | Baselines and the metrics that detect degradation |
| PE:05 | Optimize scaling and partitioning, based on a defined scale unit | Scale unit definition and partition keys |
| PE:06 | Test performance regularly in an environment that matches production | Load test results at peak, not only functional tests |
| PE:07 | Optimize code and infrastructure, and offload responsibilities to the platform | Custom code that duplicates a platform feature |
| PE:08 | Optimize data usage: stores, partitions and indexes for intended and actual use | Query patterns compared with store and index design |
| PE:09 | Prioritize the performance of critical flows | Isolation of critical flows from noisy ones |
| PE:10 | Optimize operational tasks so that backups, scans, secret rotation, reindexing and deployments do not hurt performance | Scheduling and impact of routine operations |
| PE:11 | Respond to live performance issues with clear communication, responsibilities and faster recovery methods | Triage plan for performance incidents |
| PE:12 | Continuously optimize performance, focusing on components that degrade over time, such as databases and networking | Planned optimization work in the backlog |

## Trade-offs between pillars

Each pillar has a trade-offs page that lists what the other four pillars pay when you optimize for it. The matrix below condenses those pages. Read a row as: "when the design optimizes for this pillar, here is the price in each column".

| Optimizing for | Reliability pays | Security pays | Cost pays | Operations pays | Performance pays |
| --- | --- | --- | --- | --- | --- |
| **Reliability** | n/a | Larger surface area from replicas, backups and extra components; pressure to bypass controls in incidents; delayed patching | Redundancy, overprovisioning, DR beyond need, duplicate resources during safe deployment, monitoring and drills | More components to deploy, trace, document and train on; multi-region operations | Replication and cross-zone latency, load balancer hops, instrumentation overhead, unused headroom |
| **Security** | Misconfiguration risk, more critical dependencies (firewalls, identity provider), harder DR, more change from patching and rotation | n/a | Segmented infrastructure, premium tiers, log storage, security tooling and process | Harder observability and emergency access, slower approvals, more coordination | Inspection, token validation, encryption and extra network hops |
| **Cost Optimization** | Less redundancy, tighter scaling limits, budget tiers, fewer backups and drills | Fewer or simpler controls, shared hosts and identities, removed segmentation | n/a | Less testing, documentation and automation; reduced telemetry; deferred maintenance | Underprovisioned or slow-scaling resources; no time for optimization |
| **Operational Excellence** | Compatibility logic for safe deployment, more frequent change, extra components | Pipelines, build agents and observability stores become attack surface; central logs and broad roles weaken segmentation | Side-by-side deployments, more environments, production-like test data, telemetry storage, tooling | n/a | Telemetry collection overhead, gateway and broker hops |
| **Performance Efficiency** | Late scaling, higher density, sharding and denormalization complexity, testing in production | Removed inspection or encryption, larger surface area from caches and queues, stale cached authorization | Overprovisioning, more components, premium tiers, test environments | Less telemetry, riskier dense operations, harder backups and rotation on partitioned data | n/a |

Concrete examples from the trade-offs pages that come up in real reviews:

- **Security versus reliability.** A central egress firewall becomes a critical dependency. Microsoft names source network address translation (SNAT) port exhaustion on an egress firewall as a reliability event caused by security tooling. Key and certificate rotation causes transient failures while clients pick up new values.
- **Reliability versus cost.** A DR solution that exceeds the agreed RTO and RPO is classed as waste. Blue-green deployment duplicates resources for the length of every rollout, so cost rises with deployment frequency.
- **Reliability versus performance.** Autoscale is not instantaneous, so overprovisioning is a legitimate reliability tactic even though Performance Efficiency discourages it.
- **Cost versus reliability.** A hard spending limit can stop a workload scaling to meet legitimate demand. Budget tiers can cap the SLO a workload can reach.
- **Cost versus security.** Co-locating components on shared compute to raise density makes lateral movement easier and can pull unrelated components into compliance scope.
- **Performance versus security.** Cached tokens and authorization decisions can keep granting access after a user is disabled or a role is revoked. Microsoft lists this as the stale security state trade-off.
- **Operations versus security.** One unified log sink is easier to query but can make it hard to restrict access to sensitive log data.

> [!TRADEOFF]
> Microsoft's position is that security controls are almost never negotiable for a workload team. In practice the negotiable pairs are reliability against cost and performance against cost. Use [Balance cost against reliability](#/tree/cost-vs-reliability) when that is the argument in the room.

## Maturity models

Each pillar now has a five-level maturity model. The levels are a suggested order for adopting recommendations, not a score. The level names differ per pillar but share a common theme.

| Level | Common theme | Reliability | Security | Cost Optimization | Operational Excellence | Performance Efficiency |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Establish a solid foundation on Azure | Get resilient | Core security | Cost ownership | DevOps foundation | Set targets |
| 2 | Build workload assets | Self-preservation | Threat prevention | Spend visibility | Process standardization | Baseline metrics |
| 3 | Be production-ready | Recovery readiness | Risk assessment | Signal integration | Release readiness | Incorporate signals |
| 4 | Learn from production | Maintain stability | System hardening | Production insights | Change management | Learn and adjust |
| 5 | Future-proof with agility | Stay resilient | Advanced defense | Optimize at scale | Future adaptability | Tune continuously |

How to use them:

- Microsoft describes level 3 as usually the last step before production for a new workload. Ask a team proposing a design which level they are targeting per pillar at go-live. A business-critical workload that targets level 1 on reliability is a finding.
- Levels 4 and 5 describe practices that only make sense once the workload is running. Do not demand them in a pre-production review.
- The Operational Excellence model has an extra "AI opportunities" view on using AI tools in operations, with buy and build options and their costs and risks.
- A separate maturity model assessment on Microsoft Learn maps recommendations to a target level.

## Workload guidance

The workload layer applies the pillars to a class of workload, using design principles and design areas for that class. Read only the one that matches.

| Workload guide | Reach for it when | What it adds |
| --- | --- | --- |
| AI | The workload has generative or discriminative AI as a core function | Design areas for application design, application platform, training data, grounding data, data platform, machine learning and generative AI operations, testing and evaluation, personas and responsible AI. See [AI workload architecture](#/ai-architecture) |
| Mission-critical | Unavailability has significant financial or human cost | A design methodology, an architecture pattern built on global resources and regional stamps, and design areas from application design to operational procedures. See [Reliability fundamentals](#/reliability-fundamentals) |
| Software as a service (SaaS) | You are a vendor selling and operating the solution for customers | Tenancy, billing and cost of goods sold, resource organization, identity, compute, networking, data, DevOps and incident management, plus AI strategy for SaaS |
| High-performance computing (HPC) | Compute-intensive simulation, modeling or analysis across many nodes | Design strategies for HPC characteristics. Added in 2026 |
| Microsoft Fabric | The workload is an analytics solution on Fabric | Per-pillar guidance on capacity, workspaces, pipelines and reporting. Added in 2026. See [Analytics platforms](#/analytics) |
| Sustainability | Emissions or efficiency targets are a requirement | Per-pillar sustainability recommendations and sustainable AI design. Strong overlap with Cost Optimization |

> [!CHANGED]
> The WAF workload section lists six guides as of December 2026. Earlier WAF workload guides for Azure Virtual Desktop, SAP, Oracle on infrastructure as a service, Azure VMware Solution, Internet of Things and hybrid are no longer in the WAF table of contents, and their old addresses redirect to product documentation, the workloads overview or the Architecture Center. Specialized review assessments for some of them, such as Azure Virtual Desktop, still exist on the Microsoft Assessments platform.

## Service guides and design guides

**Service guides.** Each guide gives a per-pillar design checklist and configuration recommendations for one service, and often lists relevant Azure Policy definitions and Advisor recommendations. Use them after service selection, as the second pass of a review: the pillar checklist finds the missing decision, and the service guide tells you the right setting.

Guides exist for (December 2026): API Management, Application Gateway, Application Insights, App Service, Blob Storage, Container Apps, Cosmos DB, Databricks, Database for MySQL, Database for PostgreSQL, Disk Storage, Event Grid, Event Hubs, ExpressRoute, Azure Files, Azure Firewall, Front Door, Functions, HorizonDB, Azure Kubernetes Service, Load Balancer, Azure Local, Log Analytics, Machine Learning, Azure Managed Redis, Azure Monitor health models, NetApp Files, Service Bus, Service Fabric, SQL Database, SQL Managed Instance, Traffic Manager, Virtual Machines, Virtual Network and Virtual WAN.

> [!CHANGED]
> The service guides for Azure OpenAI Service and Azure Cache for Redis were retired from WAF in September 2025. A guide for Azure Managed Redis was added in October 2026.

For reliability behavior by service (zone support, failover behavior), Microsoft also publishes per-service reliability guides outside WAF. See [Service resiliency matrix](#/service-resiliency-matrix).

**Design guides.** Newer, practice-focused articles that span pillars. The current set covers capacity resilience, background jobs, continuous integration, data partitioning, disaster recovery plans, health modeling, incident management, monitoring, optimizing with flows, regions and availability zones, testing, throttling, transient faults and how to run an assessment. The disaster recovery and regions and availability zones guides are the most useful ones for design reviews. See [Disaster recovery strategies](#/dr-strategies).

## Assessments and Azure Advisor

| Tool | What it is | Strength | Limit |
| --- | --- | --- | --- |
| Azure Well-Architected Review | A free self-assessment on Microsoft Learn with roughly 60 questions tied to the pillar checklists. Choose "Core Well-Architected Review" to assess a whole workload | Produces prioritized recommendations, exports to CSV, tracks milestones over time | Only as honest as the answers. Tied to one Microsoft Learn profile and cannot be transferred |
| Specialized reviews | Narrower assessments, for example AI workload, SaaS workload, mission-critical, analytics, data services, Foundry IQ (Azure AI Search) and Azure Virtual Desktop | Deeper questions for one class or technology | Take them in addition to the core review, not instead of it |
| Maturity model assessment | Maps recommendations to a target maturity level | Helps plan a roadmap | Same self-reporting limit |
| Azure Advisor | Analyses deployed resource configuration and usage telemetry and recommends changes in five categories that map to the pillars | Evidence from the running system; Advisor score shows trend per pillar | Sees only deployed resources, so it cannot review a design that is not built |
| WAF assessments in Advisor | Take the Well-Architected Review or the mission-critical review from inside Advisor and get the recommendations there | Keeps assessment output next to resource recommendations | Shows only assessments started from Advisor |
| Advisor resiliency reviews | Reviews prepared with a Microsoft account team, with curated recommendations tracked in Advisor | Prioritized and tailored | Requires an engagement with Microsoft |

Microsoft's guidance on running the review:

- For a new workload, take it during initial design, entering the proposed decisions, and repeat it as milestones.
- For an existing workload, set a cadence. Microsoft's example is every four months.
- Link the assessment to the subscription or resource group that holds most of the workload so that relevant Advisor recommendations are pulled in. Only one subscription can be linked.
- Consider one pillar per assessment, staggered, instead of all questions at once.
- Put the recommendations in the workload backlog. A CSV export on its own rarely changes anything.

> [!TIP]
> Advisor's Reliability category includes a service upgrade and retirement subcategory. Check it during any review of an existing workload: a design that depends on a retiring feature is a finding regardless of how well it scores elsewhere.

## How to use WAF in a design review

### Turn requirements into pillar priorities

Do this before opening any checklist. The checklists are long, and Microsoft's own guidance is to address only the items relevant to the workload and business goals and to defer the rest.

1. **Classify the workload.** Criticality, data sensitivity, exposure (internal or internet-facing), expected lifetime and scale. Use [Classify workload criticality](#/tree/workload-criticality).
2. **Get numbers.** SLO, RTO and RPO per critical flow; performance targets per flow; a budget or cost ceiling; compliance obligations.
3. **Rank the pillars for this workload.** Security is a floor that is set by classification, not a rank. Rank the other four. The ranking decides which side wins each trade-off in the matrix above.
4. **Pick a maturity target per pillar** for go-live.
5. **Then walk the checklists** in the order of the ranking, starting with the high-yield items below.

| Requirement signal | Pillar emphasis | Checklist items to start with |
| --- | --- | --- |
| Revenue or safety depends on availability; RTO in minutes | Reliability first, cost concedes | RE:02, RE:03, RE:04, RE:05, RE:09, OE:11 |
| Regulated or sensitive data | Security floor rises; operations and cost concede | SE:01, SE:03, SE:04, SE:05, SE:06, SE:09 |
| Internal tool, tolerant of hours of downtime | Cost and simplicity first | RE:01, CO:02, CO:08, CO:14 |
| Spiky or seasonal demand | Performance and cost together | PE:01, PE:02, PE:05, PE:06, CO:12, RE:06 |
| Many teams shipping often | Operational Excellence first | OE:05, OE:06, OE:07, OE:11 |
| Consumption-priced core component, for example model tokens or request units | Cost model first | CO:02, CO:06, CO:09, PE:03 |

### Checklist items that catch the most problems

This list is field experience, not a Microsoft ranking.

- **RE:04, targets.** Most weak designs have no agreed RTO, RPO or SLO, or have one figure for the whole system. Without targets, RE:05 and RE:09 cannot be judged at all.
- **RE:02 and RE:03, flows and failure modes.** Asking "what happens to this flow when that dependency fails?" for each critical flow finds more defects than any diagram review.
- **RE:09, tested DR.** A DR design with no test date is a hypothesis.
- **RE:01, simplicity.** Multi-region active-active for a workload with a four-hour RTO is a finding in the other direction.
- **SE:04, SE:05 and SE:06.** Segmentation, identity and network flow together define the blast radius. Check them as one conversation.
- **SE:09, secrets.** Any connection string or key in configuration is worth a question about managed identities.
- **CO:02 and CO:06, cost model and billing increments.** Designs often choose a service without knowing its meter. This is where surprise bills start.
- **CO:08, environments.** Non-production copies of production tiers are the most common avoidable cost.
- **OE:05, OE:06 and OE:11.** If infrastructure is not in code and there is no rollout and rollback plan, the reliability claims do not hold.
- **OE:07 and RE:10, observability and health.** Ask who is alerted, on what signal, and what they do next.
- **PE:01 and PE:06.** Numeric targets and a load test at peak. "It will autoscale" is not a target.

### A workable review sequence

```mermaid
flowchart TD
  req["Requirements and constraints"] --> prio["Rank pillars and set maturity targets"]
  prio --> flows["Flows, criticality and failure modes"]
  flows --> chk["Pillar checklists, high-yield items first"]
  chk --> trade["Record each trade-off and who accepted it"]
  trade --> svc["Service guides for each chosen service"]
  svc --> out["Findings, risks and backlog"]
```

Record trade-offs explicitly. A design that gives up zone redundancy for cost is acceptable if the decision is written down with the risk owner's name. The same design with the decision left implicit is a defect.

See [How to review an architecture](#/review-method) for the full method and [Checklists and templates](#/checklists) for reusable forms.

## Common mistakes

- Treating the checklists as an audit where every item must pass. The framework is explicit that items are prioritized and deferred.
- Reviewing only the diagram. Half of each checklist is about practices: testing, DR drills, incident response, cost reviews.
- Quoting a service-level agreement (SLA) as the reliability design. RE:04 asks for workload targets per flow. Provider SLAs are an input.
- Applying mission-critical guidance to ordinary workloads. That guide assumes the business accepts large cost trade-offs.
- Optimizing one pillar without recording what the others paid.
- Using Advisor score as proof of good architecture. It measures deployed resources against recommendations and cannot see missing components or wrong service choices.
- Running the assessment once. The tool is built around milestones and trend.

> [!REVIEW]
> - Which flows are critical, and what are the SLO, RTO and RPO for each?
> - Which pillar wins when reliability, cost and performance conflict, and who decided?
> - What maturity level is targeted per pillar at go-live?
> - Has a failure mode analysis been done for the critical flows, including platform services the workload team does not own?
> - Which trade-offs were made, and where are they recorded?
> - Which WAF workload guide applies, if any, and was it used?
> - Has the service guide been checked for each main service?
> - Is there a Well-Architected Review milestone, and are its recommendations in the backlog?
> - For an existing workload, what do Advisor's reliability and retirement recommendations say?

## Sources

- [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/)
- [How to use the Azure Well-Architected Framework documentation](https://learn.microsoft.com/en-us/azure/well-architected/what-is-well-architected-framework)
- [Well-Architected Framework pillars](https://learn.microsoft.com/en-us/azure/well-architected/pillars)
- [What's new in the Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/whats-new)
- [Reliability design principles](https://learn.microsoft.com/en-us/azure/well-architected/reliability/principles)
- [Design review checklist for Reliability](https://learn.microsoft.com/en-us/azure/well-architected/reliability/checklist)
- [Reliability tradeoffs](https://learn.microsoft.com/en-us/azure/well-architected/reliability/tradeoffs)
- [Reliability maturity model](https://learn.microsoft.com/en-us/azure/well-architected/reliability/maturity-model)
- [Security design principles](https://learn.microsoft.com/en-us/azure/well-architected/security/principles)
- [Design review checklist for Security](https://learn.microsoft.com/en-us/azure/well-architected/security/checklist)
- [Security tradeoffs](https://learn.microsoft.com/en-us/azure/well-architected/security/tradeoffs)
- [Security maturity model](https://learn.microsoft.com/en-us/azure/well-architected/security/maturity-model)
- [Cost Optimization design principles](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/principles)
- [Design review checklist for Cost Optimization](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/checklist)
- [Cost Optimization tradeoffs](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/tradeoffs)
- [Cost maturity model](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/maturity-model)
- [Operational Excellence design principles](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/principles)
- [Design review checklist for Operational Excellence](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/checklist)
- [Operational Excellence tradeoffs](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/tradeoffs)
- [Operational Excellence maturity model](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/maturity-model)
- [Performance Efficiency design principles](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/principles)
- [Design review checklist for Performance Efficiency](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/checklist)
- [Performance Efficiency tradeoffs](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/tradeoffs)
- [Performance Efficiency maturity model](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/maturity-model)
- [Well-Architected Framework workloads](https://learn.microsoft.com/en-us/azure/well-architected/workloads)
- [AI workloads on Azure](https://learn.microsoft.com/en-us/azure/well-architected/ai/get-started)
- [Mission-critical workloads](https://learn.microsoft.com/en-us/azure/well-architected/mission-critical/mission-critical-overview)
- [SaaS workloads](https://learn.microsoft.com/en-us/azure/well-architected/saas/get-started)
- [HPC workloads on Azure](https://learn.microsoft.com/en-us/azure/well-architected/hpc/get-started-overview)
- [Microsoft Fabric workloads](https://learn.microsoft.com/en-us/azure/well-architected/microsoft-fabric/overview)
- [Sustainable workloads on Azure](https://learn.microsoft.com/en-us/azure/well-architected/sustainability/sustainability-get-started)
- [Well-Architected Framework service guides](https://learn.microsoft.com/en-us/azure/well-architected/service-guides/)
- [Design guides overview](https://learn.microsoft.com/en-us/azure/well-architected/design)
- [Complete an Azure Well-Architected Review assessment](https://learn.microsoft.com/en-us/azure/well-architected/design-guides/implementing-recommendations)
- [Azure Well-Architected Review](https://learn.microsoft.com/en-us/assessments/azure-architecture-review/)
- [Introduction to Azure Advisor](https://learn.microsoft.com/en-us/azure/advisor/advisor-overview)
- [Advisor score](https://learn.microsoft.com/en-us/azure/advisor/azure-advisor-score)
- [Use Well-Architected Framework assessments in Azure Advisor](https://learn.microsoft.com/en-us/azure/advisor/advisor-assessments)
- [Azure Advisor resiliency reviews](https://learn.microsoft.com/en-us/azure/advisor/advisor-resiliency-reviews)
- [Use service upgrade and retirement recommendations](https://learn.microsoft.com/en-us/azure/advisor/advisor-how-to-use-service-upgrade-retirement-recommendations)
- [Azure application architecture fundamentals](https://learn.microsoft.com/en-us/azure/architecture/guide/)
- [Cloud Adoption Framework for Azure](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/overview)
