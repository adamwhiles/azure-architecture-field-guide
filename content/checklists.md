# Checklists and templates

Working documents to copy into a design review: a requirements intake sheet, an RTO and RPO worksheet, review checklists by concern, and templates for decision records and findings. They are deliberately short. The reasoning behind each item is in the linked chapters.

## Requirements intake

Fill this in with the workload owner before reviewing or designing anything. An empty cell is a decision that has not been made.

| Area | Question | Answer |
|---|---|---|
| Purpose | What business capability does this deliver, and to whom? | |
| Users | Who uses it (workforce, partners, customers, other systems)? How many, where, at what hours? | |
| Criticality | What does an hour of downtime cost? A day? Who decides it is a disaster? | |
| Availability | Target service level objective (SLO), measured over what window and hours? | |
| Recovery time | Recovery time objective (RTO) for a zone failure and for a region failure, per capability | |
| Recovery point | Recovery point objective (RPO) per data set: how much recent data can be lost or re-entered? | |
| Load | Normal, peak and worst-case requests per second or concurrent users. Growth over two years. | |
| Latency | Target at a named percentile for the key operations, measured at the client | |
| Data | What data, classification, volume, growth, retention, residency constraints | |
| Compliance | Regulations, audit requirements, contractual commitments | |
| Integration | Systems it calls and systems that call it, with their availability and protocols | |
| Identity | How users sign in. How components authenticate to each other. | |
| Landing | Subscription, region, network it must attach to, policies it must satisfy | |
| Operations | Who deploys, monitors, patches, is on call. Support hours. | |
| Budget | Monthly run budget, build budget, unit cost target | |
| Timeline | Dates that constrain service choices (previews, retirements, procurement) | |
| AI, if any | Task, success measure, acceptable error, fallback when the model is wrong or unavailable | |

## RTO and RPO worksheet

One row per stateful component and per capability. The workload's achievable RTO is the longest recovery chain, and its RPO is the worst replica lag on data the business cannot recreate. See [Disaster recovery strategies](#/dr-strategies) and the [Service resiliency matrix](#/service-resiliency-matrix).

| Component | Holds state? | RPO target | Replication or backup mechanism | Achievable RPO | RTO target | Failover trigger (automatic, manual, Microsoft) | Steps and owner | Achievable RTO | Last tested |
|---|---|---|---|---|---|---|---|---|---|
| Example: orders database | Yes | 5 minutes | Failover group, asynchronous geo-replication | Seconds to minutes, depends on lag | 30 minutes | Manual, by database owner | Decide, fail over group, validate, repoint | About 15 minutes if rehearsed | |
| Example: web tier | No | Not applicable | Deployed in both regions from code | Not applicable | 30 minutes | Automatic, global load balancer health probe | None | Probe interval plus DNS or routing convergence | |
| | | | | | | | | | |

Then answer these for the workload as a whole:

- Which shared dependencies sit in the recovery chain (identity, DNS, network hub, inspection path, key vault, registry, pipeline, monitoring), and what is each one's recovery time?
- Who has the authority to declare a disaster and start failover, at any hour?
- Does the secondary region have the quota and reserved capacity for the failover load?
- How do you fail back, and what happens to data written in the secondary?
- When was the last full exercise, and what broke?

## Architecture review checklist

A condensed pass across the five Well-Architected pillars. The complete lists with their codes are in [Well-Architected Framework](#/waf-overview).

### Reliability

- [ ] SLO, RTO and RPO are stated as numbers and agreed with the business owner
- [ ] Composite availability of the critical path has been calculated and meets the SLO
- [ ] Every component on the critical path is zone-redundant, or its single-zone status is a recorded decision
- [ ] Failure mode analysis exists: for each component, what happens when it fails and how the system responds
- [ ] Timeouts, retries with backoff and circuit breakers are defined for every remote call
- [ ] Each data store has a named replication and backup mechanism with a known RPO
- [ ] The DR strategy is named and its recovery sequence is written down
- [ ] Failover is tested on a schedule, and the last result is recorded
- [ ] Secondary region quota and capacity are confirmed
- [ ] Shared dependencies are identified and their availability is compatible with the targets
- [ ] The system degrades gracefully when a non-critical dependency is unavailable
- [ ] Health endpoints and a health model exist, and alerts map to the SLO

### Security

- [ ] Data is classified and the control baseline matches the classification
- [ ] A threat model exists for the internet-facing and high-value flows
- [ ] Workloads authenticate with managed identities or federation, with no stored secrets where avoidable
- [ ] Role assignments are least privilege, scoped to the resource, and separated between control plane and data plane
- [ ] Human privileged access is just in time and uses phishing-resistant authentication
- [ ] Public endpoints are intentional, minimal, and protected by a web application firewall and DDoS protection
- [ ] Data-plane access to platform services uses private endpoints or an equivalent, and public network access is disabled
- [ ] DNS resolves private endpoints correctly from every client location
- [ ] Egress is controlled and the allowed destinations are known
- [ ] Encryption at rest and in transit is confirmed. Key ownership is a recorded decision.
- [ ] Secrets, keys and certificates have owners and rotation
- [ ] Logs needed for detection and investigation are collected and retained
- [ ] Defender for Cloud plans appropriate to the workload are enabled

### Cost optimization

- [ ] A cost model exists with assumptions, and the top three cost drivers are known
- [ ] Unit cost (per user, transaction or tenant) is calculated
- [ ] Each premium tier is justified by a required capability
- [ ] Autoscale has a minimum, a maximum and a tested trigger
- [ ] Idle capacity is scaled in or to zero, and non-production is shut down out of hours where possible
- [ ] Steady-state usage is covered by reservations or a savings plan
- [ ] Existing licenses are applied through Azure Hybrid Benefit where eligible
- [ ] Data transfer, logging, firewall and private endpoint data processing are in the estimate
- [ ] Storage has lifecycle rules and the access tier matches the access pattern
- [ ] Budgets and anomaly alerts exist, and resources are tagged for allocation
- [ ] Redundancy level is proportionate to criticality

### Operational excellence

- [ ] All infrastructure, including networking and the DR region, is defined as code
- [ ] Deployments run through a pipeline with federated credentials, not stored secrets
- [ ] The deployment strategy limits blast radius and has a tested rollback
- [ ] Database schema changes are backward compatible with the previous application version
- [ ] Metrics, logs and traces are collected with correlation across components
- [ ] Alerts are actionable, tied to user impact, and routed to an owner
- [ ] Runbooks exist for the likely incidents and for failover
- [ ] Patching, certificate renewal and key rotation are automated or scheduled
- [ ] Environments are consistent, and production data is not used in lower environments without controls
- [ ] Ownership is clear for every component, including shared platform services

### Performance efficiency

- [ ] Latency and throughput targets are stated at a percentile
- [ ] A load test has been run, or is planned, against the targets with production-like data
- [ ] The expected bottleneck is identified and has headroom
- [ ] Each tier scales horizontally, and stateful tiers have a scaling plan
- [ ] Service limits and quotas on the critical path are known and requested ahead of launch
- [ ] Caching is deliberate: what, where, lifetime, invalidation
- [ ] Data access is efficient: indexes, partition keys, pagination, no chatty calls
- [ ] Long-running work is asynchronous
- [ ] The network path is as short as the security requirements allow

## Landing zone fit checklist

Run this when a workload is going to attach to an existing enterprise platform. See [Governance and landing zones](#/governance-landing-zones) and the networking chapters.

- [ ] The subscription and management group placement is agreed, and the policies that apply are known
- [ ] The region is allowed, has availability zones, and offers every service and model the design needs
- [ ] Address space is allocated and large enough for scale-out, private endpoints and delegated subnets
- [ ] The route to on-premises, to other spokes and to the internet is understood for each subnet
- [ ] The inspection point for each flow is known: none, a firewall in Azure, or a firewall elsewhere
- [ ] If traffic is force-tunneled, every platform service in the design has been checked for required direct outbound access to Microsoft endpoints
- [ ] Latency-sensitive flows (database calls, streamed AI responses) do not cross an inspection hairpin unnecessarily
- [ ] Calls to platform services use private endpoints so they stay on the Azure backbone
- [ ] The DNS servers each virtual network uses are known, and private endpoint names resolve to private addresses from Azure and from on-premises
- [ ] The owner of private DNS zone records is agreed (platform automation or the workload team)
- [ ] Firewall rule requests have an owner and a lead time that fits the plan
- [ ] The workload's RTO is compatible with the recovery time of the hub, the inspection path and DNS
- [ ] There is a network path for the DR region that does not depend on the failed region

## Disaster recovery readiness checklist

- [ ] DR scope is defined: which capabilities recover, in what order
- [ ] The strategy is named for each tier: backup and restore, cold, warm, hot, or active-active
- [ ] The secondary region is chosen for service availability, capacity, data residency and distance
- [ ] Infrastructure in the secondary region is deployed or deployable from the same code
- [ ] Data replication is configured, monitored for lag, and alerts when RPO is at risk
- [ ] Backups are stored outside the primary region and protected from deletion (soft delete, immutability)
- [ ] Secrets, keys, certificates and configuration exist in the secondary region
- [ ] Container images and packages are available in the secondary region
- [ ] Global routing is configured with health probes, and its failover time is measured
- [ ] DNS records and private endpoints for the secondary are in place
- [ ] The failover runbook is written, automated where possible, and names the decision maker
- [ ] The failback procedure is written and accounts for data written during failover
- [ ] A full exercise has been run in the last agreed period, with timings and issues recorded
- [ ] Monitoring and alerting work during and after failover

## AI workload review checklist

See [AI workload architecture](#/ai-architecture), [RAG and knowledge retrieval](#/ai-rag) and [Agents and orchestration](#/ai-agents).

- [ ] The use case has a measurable success criterion and a defined "good enough"
- [ ] The simplest approach that could work has been considered: existing copilot, low-code agent, single model call, workflow
- [ ] An evaluation set and automated evaluation exist, covering quality and safety
- [ ] The model and deployment type are chosen for capability, latency, cost and data processing location
- [ ] Quota is confirmed for expected peak, with a plan for throttling (retry, spillover, second deployment)
- [ ] A model retirement and upgrade process exists, including regression evaluation
- [ ] Grounding data sources, freshness requirements and the indexing pipeline are defined
- [ ] Retrieval respects each user's permissions
- [ ] The model endpoint, search service and data stores use private access and Entra authentication, with keys disabled
- [ ] Model calls do not take an unnecessary network detour that adds latency to streamed responses
- [ ] Content filters and prompt injection defenses are configured, including for retrieved content and tool output
- [ ] Agent tools are least privilege. Actions with side effects require approval or are reversible.
- [ ] The identity used for each tool call is defined: the user's, or the agent's own
- [ ] Token usage is measured per feature or tenant, with budgets and limits
- [ ] Prompts, model versions and configuration are versioned and deployed through the pipeline
- [ ] Traces capture prompts, retrievals, tool calls and responses with appropriate data handling
- [ ] There is a fallback when the model is unavailable, slow or wrong, and a route for user feedback
- [ ] Conversation state, indexes and evaluation data are included in backup and DR planning

## Architecture decision record template

One record per significant decision. Keep them in the repository with the code. Microsoft's guidance on decision records is linked in the sources.

```markdown
# ADR-NNN: Short title of the decision

- Status: proposed | accepted | superseded by ADR-NNN
- Date: YYYY-MM-DD
- Deciders: roles, not only names
- Decision tree path: link to the path taken, if one was used

## Context
The requirement or problem. The numbers that matter (SLO, RTO, RPO, load, budget).
Constraints from the platform, policy, skills or timeline.

## Options considered
1. Option A: one-line description
2. Option B: one-line description
3. Option C: one-line description

## Decision
The option chosen, with the tier and configuration.

## Why
The constraint or requirement that decided it. Why each other option lost.

## Consequences
What we gain. What we give up. New risks and how they are mitigated.
What would make us revisit this decision.

## Well-Architected impact
Reliability / Security / Cost / Operations / Performance: one line each where relevant.
```

## Review findings template

```markdown
# Architecture review: <workload>

- Date, reviewers, design version reviewed
- Verdict: approved | approved with conditions | rework required

## Summary
Three to five sentences: what the workload is, its criticality tier and targets,
and the overall assessment.

## Requirements as understood
SLO, RTO, RPO, peak load, data classification, budget. Note anything unstated or contradictory.

## Findings
| # | Severity | Area | Finding | Risk in business terms | Recommendation | Owner | Due |
|---|----------|------|---------|------------------------|----------------|-------|-----|

Severity: Blocker (cannot meet a requirement or unacceptable exposure),
High (requirement at risk), Medium (likely cost, incidents or rework), Advisory (better option exists).

## Conditions of approval
Numbered list, each with an owner and a date.

## Decisions recorded
Links to ADRs created or updated.

## Open questions
Items that need an answer from the business, the platform team or a vendor.
```

## Failure mode analysis table

A lightweight format for step 3 of the [review method](#/review-method).

| Component | Failure mode | Effect on users | Detection | Automatic response | Manual response | Residual risk |
|---|---|---|---|---|---|---|
| Example: cache | Unavailable | Slower responses, higher database load | Dependency health probe, latency alert | Cache-aside falls through to database, circuit breaker opens | None | Database saturation at peak |
| Example: model deployment | Throttled (429) | Delayed or failed AI responses | Token and 429 metrics | Retry with backoff, spill to second deployment | Raise quota | Higher cost on spillover |
| | | | | | | |

## Sources

- [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/)
- [Design review checklist for Reliability](https://learn.microsoft.com/en-us/azure/well-architected/reliability/checklist)
- [Design review checklist for Security](https://learn.microsoft.com/en-us/azure/well-architected/security/checklist)
- [Design review checklist for Cost Optimization](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/checklist)
- [Design review checklist for Operational Excellence](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/checklist)
- [Design review checklist for Performance Efficiency](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/checklist)
- [Architecture decision record](https://learn.microsoft.com/en-us/azure/well-architected/architect-role/architecture-decision-record)
- [Recommendations for performing failure mode analysis](https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis)
- [Recommendations for designing a disaster recovery strategy](https://learn.microsoft.com/en-us/azure/well-architected/reliability/disaster-recovery)
- [AI workloads on Azure](https://learn.microsoft.com/en-us/azure/well-architected/ai/)
