# Reliability fundamentals

The vocabulary, the math and the platform concepts you need before you can judge whether a design meets its availability and recovery targets. Use this page to set targets with the business, check a composite availability claim, and decide how much redundancy a workload justifies.

## The short version

- Targets come from the business, not from the platform. A service-level agreement (SLA) from Microsoft is an input to your design, not your target and not a guarantee of your workload's availability.
- Availability multiplies down a dependency chain. A typical web, API, database, cache and gateway stack lands well below the number on any single component.
- High availability (HA), disaster recovery (DR) and backup solve different failures. A design needs an explicit answer for each.
- In a region with availability zones, zone-redundant is the default posture for production. Multi-region is a deliberate, costed decision. Mission-critical stamps are for the few workloads that justify the engineering.
- An untested recovery path is an assumption. Recovery time objective (RTO) and recovery point objective (RPO) are only credible when a drill has measured them.

## SLA, SLO, SLI and error budgets

| Term | What it is | Who owns it | Use it for |
| --- | --- | --- | --- |
| Service-level agreement (SLA) | A contractual commitment between a provider and a customer, with financial consequences when missed | Provider (Microsoft for Azure services; your organization for your customers) | Understanding what the provider commits to and under which conditions |
| Service-level objective (SLO) | A measurable target you set for a workload or a flow, based on what users expect | The workload team with business stakeholders | Design decisions, alerting, release gating |
| Service-level indicator (SLI) | The metric that measures compliance with an SLO, for example the success rate of checkout requests | The workload team | Dashboards, the health model, error budget burn |
| Error budget | The amount of unreliability the SLO permits in a window: 100% minus the SLO | The workload team | Deciding whether to ship features or fix reliability, and how much fault injection you can afford |

Points people get wrong:

- **An Azure SLA is narrower than it looks.** Microsoft states that "SLAs don't guarantee an offering as a whole". The App Service SLA does not cover deployment slots or built-in authentication. The Azure Front Door SLA is defined around a specific HTTP GET test, not caching or the rules engine. Anything not named is best effort.
- **SLA eligibility has conditions.** Many SLAs apply only with a minimum instance count, a specific tier, or zone redundancy. Microsoft says you are responsible for meeting the conditions and it does not check them for you.
- **An SLA pays service credits, not damages.** It does not compensate for lost revenue.
- **Your SLO and your SLA are separate decisions.** The SLO is an engineering target. An SLA you offer your own customers is a commercial decision and can be set above or below the SLO, as long as the business knows the risk.
- **SLOs belong to flows, not resources.** Rate user and system flows by criticality (Microsoft uses high, medium and low) and set targets per flow. "The database is 99.99%" is not an SLO. "99.95% of order submissions succeed within two seconds, measured monthly" is.

Microsoft does not print SLA percentages in the reliability guides. Current figures live in the [Service Level Agreements for Online Services](https://www.microsoft.com/licensing/docs/view/Service-Level-Agreements-SLA-for-Online-Services) document. Always read the definition of "downtime" for the service, not just the percentage.

### What the nines mean

Microsoft's reliability targets guide publishes this conversion (a 30-day month):

| Objective | Allowed noncompliance per week | Per month | Per year |
| --- | --- | --- | --- |
| 99% | 1.68 hours | 7.20 hours | 3.65 days |
| 99.9% | 10.10 minutes | 43.20 minutes | 8.76 hours |
| 99.95% | 5 minutes | 21.60 minutes | 4.38 hours |
| 99.99% | 1.01 minutes | 4.32 minutes | 52.56 minutes |
| 99.999% | 6 seconds | 25.90 seconds | 5.26 minutes |

Two consequences. At 99.99% and above there is no time for a human to respond, so detection and failover must be automatic. And a single bad deployment can spend a month of error budget, so deployment safety matters as much as infrastructure redundancy.

## Composite availability

### The two rules

- **Serial dependencies multiply.** If a request needs A and B and C, availability is A × B × C. Every hard dependency you add lowers the result.
- **Redundant paths combine.** If either of two independent instances can serve the request, availability is 1 − (1 − A) × (1 − B). Redundancy raises the result, but only if failures are independent and failover works.

### Worked example: a single-region web stack

Assume these availabilities. The numbers are illustrative only. Replace them with the current SLA for the tier and configuration you actually deploy.

| Component in the request path | Assumed availability |
| --- | --- |
| Application gateway with web application firewall | 99.95% |
| Web tier | 99.95% |
| API tier | 99.95% |
| Database | 99.99% |
| Cache (treated as a hard dependency) | 99.9% |

Composite = 0.9995 × 0.9995 × 0.9995 × 0.9999 × 0.999 = 99.74%. That is about 112 minutes of allowed downtime in a 30-day month, more than double the 43 minutes that the weakest single component (99.9%) suggests.

Add identity and DNS at an assumed 99.99% each and the result drops to about 99.72%, roughly 121 minutes a month. Nobody put "99.7%" on the architecture slide.

### Why the real number is lower still

- **The platform figure is only one factor.** Microsoft's own worked example starts from a platform composite of 99.68%, then multiplies in separate allowances for application code defects, configuration errors and deployment operations, and ends with an overall SLO of 99.45% (about four hours a month). Your code and your changes are usually the largest source of downtime.
- **Hidden serial dependencies.** Key Vault at scale-out, a container registry at pod start, a private DNS zone, an on-premises firewall, a shared hub: each is a multiplier if the flow cannot proceed without it.
- **Components without a published SLA.** Microsoft notes that virtual networks have no defined SLA. Its example assumes a value for such components. Yours should too, explicitly.
- **SLA scope gaps.** The feature you depend on may not be covered (see above).

### Adding redundancy

Take the 99.74% stack and deploy it in two regions behind a global router assumed at 99.99%:

- Two independent regions: 1 − (1 − 0.9974)² = 99.9993%
- Multiplied by the router: 99.9993% × 99.99% = 99.989%, about 4.6 minutes a month

The math shows why the global entry point becomes the limiting factor, and why mission-critical designs worry about a second ingress path. It also overstates the result, because it assumes:

- failures in the two regions are independent (a bad global configuration push, a shared identity provider or a common code defect breaks that)
- failover is instant and always works (in an active-passive design the failover time comes straight out of the budget)
- the data tier is available for writes in both regions (often it is not)

> [!TIP]
> Make optional dependencies actually optional. If the cache, the recommendation service or the telemetry pipeline can fail without failing the request, it drops out of the serial chain. Graceful degradation is often cheaper than another nine of infrastructure. See the [resilience pattern tree](#/tree/resilience-pattern).

## Recovery metrics

| Metric | Definition | Notes |
| --- | --- | --- |
| Recovery time objective (RTO) | Maximum acceptable time a flow can be unavailable after an incident | Clock starts at the incident, not when someone declares a disaster. Includes detection, decision, failover and validation |
| Recovery point objective (RPO) | Maximum acceptable duration of data loss, measured in time | Set by replication lag or backup interval. Synchronous replication can support zero. Asynchronous cannot |
| Mean time to recover (MTTR) | Average time to restore a component after a failure is detected | Measured, not targeted. If MTTR in drills exceeds RTO, the design fails |
| Mean time between failures (MTBF) | Average time a component runs before failing | Microsoft warns it is hard to define for platform services, which can fail and recover without notice. Apply it only to components you control |
| Mean time to detect (MTTD) | Average time from failure to detection | Not in Microsoft's table, but it is part of RTO. Poor detection is the most common reason an RTO is missed |
| Recovery level objective (RLO) | The granularity at which you must be able to recover: whole region, a database, a table, a single tenant or item | A general continuity term, not one Microsoft defines in the Well-Architected Framework. It decides whether geo-failover is enough or you also need item-level restore |

Microsoft publishes RTO and RPO figures for only a few services (Azure SQL is the main one). For most services you measure your own. The [service resiliency matrix](#/service-resiliency-matrix) lists the published figures.

### Getting the numbers from the business

Targets set by engineers default to "as high as possible". Targets set by a business impact analysis (BIA) can be defended and funded. A workable sequence:

1. **List the flows** and their owners. Rate each one by criticality.
2. **Quantify the cost of downtime per hour** for each flow: lost revenue, contractual penalties, staff idle time, regulatory exposure, safety impact, reputational harm. Note where cost is non-linear (the first ten minutes are tolerable, the fourth hour triggers a penalty).
3. **Quantify the cost of data loss**: can transactions be re-entered from another source, or is lost data gone?
4. **Ask for the maximum tolerable outage and data loss**, then show what each option costs. Microsoft notes that an RTO and RPO of zero are "difficult and costly" and that requirements are normally negotiated against budget.
5. **Assign a criticality tier** and record the agreed SLO, RTO and RPO per flow, with the name of the person who accepted them.
6. **Revisit** when the workload changes. Microsoft suggests reviewing the DR plan about every six months.

Microsoft's disaster recovery design guide uses four tiers. Treat the figures as starting points:

| Tier | Microsoft's description | Typical approach named by Microsoft |
| --- | --- | --- |
| Tier 0, mission critical | SLOs above 99.99%, RTO in seconds, RPO approaching zero | Active-active, multi-region |
| Tier 1, business critical | SLOs around 99.95%, RTO and RPO in minutes | A mix of active-active or warm standby |
| Tier 2, business operational | SLOs around 99.9%, RTO and RPO in hours | Active-passive with warm or cold standby |
| Tier 3, administrative | SLOs below 99.9%, RTO from hours to days, RPO in hours | Backup and restore |

Microsoft's line on who decides: "Azure doesn't decide what's mission critical, you do." Use the [workload criticality tree](#/tree/workload-criticality) to get a first classification, and the [cost versus reliability tree](#/tree/cost-vs-reliability) when the budget and the target disagree.

> [!WARNING]
> A workload inherits the tier of its most critical consumer. A shared API, an identity service or an integration hub used by a Tier 1 workload is Tier 1, whatever its own team thinks.

## High availability, disaster recovery, backup and business continuity

People use these words interchangeably. They are different controls for different risks.

| Concept | Protects against | Typical mechanisms | Measured by | What it does not do |
| --- | --- | --- | --- | --- |
| High availability | Common, expected failures: instance crashes, node patching, hardware faults, a zone outage | Multiple instances, zone redundancy, health probes, automatic failover, retries | SLO, error budget | Recover deleted or corrupted data. Survive a region loss (unless multi-region active-active) |
| Disaster recovery | Uncommon, large events: region loss, a destructive deployment, a major security incident | A secondary region or zone, replication, failover runbooks, infrastructure as code | RTO, RPO | Keep you running day to day. Fix logical corruption, because replication copies it |
| Backup | Data loss and corruption: accidental deletion, bad code, ransomware | Point-in-time restore, vaulted backups, immutable storage | RPO (backup interval), restore time, retention | Provide fast failover. Restores typically take hours |
| Business continuity | The business stopping, for any reason | All of the above plus people, manual workarounds, communication, suppliers | Whether the business kept operating | It is not a technology. It is the plan the technology serves |

Microsoft's classification rule is useful in reviews: common risks belong to the HA design, uncommon risks to the DR plan. The same event can be either. A region outage is a DR event for a single-region workload and an HA event for a true active-active one.

See [Disaster recovery strategies](#/dr-strategies) and [Backup and recovery](#/backup-recovery) for the options in each area.

## Failure mode analysis

Failure mode analysis (FMA) is how you find the single points of failure before production does. Microsoft's method, in order:

1. **Decompose the workload** into components, per flow.
2. **Identify dependencies.** Classify each as internal (inside the workload's scope, such as its own Key Vault) or external (outside it, such as Microsoft Entra ID or ExpressRoute), and as strong (the flow fails without it) or weak (a feature degrades).
3. **Evaluate failure points in each flow.** Microsoft's list of failure modes to consider: regional outage, availability zone outage, service outage, distributed denial of service or other attack, misconfiguration, operator error, planned maintenance and component overload.
4. **Plan mitigations**, prioritized by severity and likelihood. The two categories are more resilience, or designing to run degraded.
5. **Implement detection** for each failure mode.
6. **Document the findings** and keep them current.

A usable FMA table has one row per component and failure mode:

| Component | Failure mode | Likelihood | Effect on the flow | Detection | Mitigation | Residual outage |
| --- | --- | --- | --- | --- | --- | --- |
| Regional gateway | Zone outage | Low | None if zone-redundant | Platform metrics, synthetic probe | Zone-redundant deployment, two or more instances | None |
| Database | Region outage | Very low | Writes unavailable | Health model, replication lag alert | Failover group, tested runbook | Partial, until failover completes |
| Key Vault | Throttling at scale-out | Medium | New instances fail to start | Dependency failures in logs | Cache secrets, reduce calls | Potential partial |

In a review, ask to see the FMA. If it does not exist, walk the critical flow on the diagram and ask "what happens when this box is unavailable?" for each component, including the ones the team does not own.

## Availability zones

An availability zone is a logical grouping of one or more physically separate datacenters within a region, with independent power, cooling and networking. Zones are typically several kilometres apart and usually within 100 kilometres of each other. Microsoft targets inter-zone round-trip latency of under about 2 milliseconds and does not charge for data transfer between zones in a region. Regions that have zones have at least three. Not every region has them.

### The terms Microsoft uses now

| Term | Meaning | Who handles a zone failure |
| --- | --- | --- |
| Zone-redundant | The service spreads one resource's instances or replicas across multiple zones | Microsoft, automatically |
| Zonal (zone-pinned) | A resource deployed to one zone that you choose | You. A single zonal resource is not resilient to the loss of its zone |
| Zone-resilient | An outcome, not a resource type: the workload survives the loss of one zone, either through zone-redundant resources or through several zonal resources in different zones that you replicate and route between | Depends on which of the two you built |
| Nonzonal or regional | No zone configuration. Azure can place the resource in any zone | Nobody. It might be in the failed zone |

Microsoft's guidance: use zone-redundant resources wherever possible in production, use zonal resources only when there is a clear need (usually latency between chatty components or a service that offers nothing else), and avoid nonzonal deployments for production in regions that have zones.

### Things a reviewer must check

- **Zone support is tier-gated and usually opt-in.** Do not assume. Some services are zone-redundant automatically (Key Vault, Service Bus, Container Registry), many need a setting and a specific tier (App Service, Azure SQL Database, API Management), and some can only be zonal (virtual machines). The [service resiliency matrix](#/service-resiliency-matrix) has the detail.
- **Some zone settings are fixed at creation.** Container Apps environments, Azure Kubernetes Service (AKS) node pools and Hyperscale databases are examples. Getting it wrong means a rebuild.
- **Count instances, not just zones.** A zone-redundant plan with one instance is in one zone. Microsoft distinguishes zones in the region, zones the resource uses and the number of instances. A service may use two zones in a three-zone region.
- **Capacity after a zone loss.** With three zones, losing one removes a third of capacity. Either overprovision so that the remaining instances carry peak load (Microsoft's formula: peak instances × N ÷ (N − 1) for N zones) or accept degraded performance. Autoscale is not guaranteed to get capacity during a zone outage.
- **Zonal data pins compute.** A locally redundant disk in zone 1 cannot attach to a virtual machine in zone 2. Stateful workloads need zone-redundant storage or application-level replication.
- **Zone-pinned for latency is a trade.** Pinning all tiers to one zone gives the lowest latency and no zone resilience. If you do it, deploy a second pinned copy in another zone and own the failover.

### Physical and logical zones

The zone numbers you see are logical. Each subscription gets its own mapping of logical zone numbers to physical zones when it is created, so "zone 1" in one subscription can be a different physical zone from "zone 1" in another.

This matters when:

- components in different subscriptions must be co-located in the same physical zone for latency
- you believe two things are in different zones because the numbers differ, but they share a physical zone
- a provider or another team quotes you a zone number

Look up the mapping with `az account list-locations` (the `availabilityZoneMappings` property) or the List Locations and Check Zone Peers APIs.

### Regions with and without zones

- In a region with zones, zone redundancy is the baseline for production.
- In a region without zones, in-region redundancy means availability sets and locally redundant services. If the SLO needs more, the options are a different region or a second region.
- Zones do not protect against a region-wide event, a regional control plane problem or your own bad deployment. Microsoft says to plan in-region redundancy together with backup when a second region is not allowed, and to set recovery objectives that reflect it.

> [!CHANGED]
> Zone support keeps expanding and several defaults have changed. Azure Firewall, Application Gateway v2 and Container Registry are now zone-redundant by default in zone regions, Service Bus and Key Vault are automatically zone-redundant, and App Service zone redundancy now needs a minimum of two instances and can be changed on many existing plans. Designs copied from 2022 often carry obsolete constraints.

## Regions and region pairs

Azure has over 70 regions grouped into geographies, which are data residency boundaries. Regions are independent of each other.

### What pairing gives you today

Some regions are paired with another region, usually in the same geography. Pairing gives you three things:

- **Region recovery sequence.** In a geography-wide outage, one region of each pair is prioritized for recovery.
- **Sequential updates.** Microsoft staggers planned platform updates across a pair.
- **Data residency.** Almost all pairs sit in the same geography.

And a small number of services use the pair for built-in geo-replication, including geo-redundant storage, Key Vault replication, Azure Backup geo-redundant vaults and cross-region restore, geo-restore from Azure SQL backups and Event Grid metadata recovery.

What pairing does not give you, in Microsoft's words: deploying to a paired region "doesn't automatically make them more resilient, nor does it provide automatic high availability, disaster recovery capabilities, or failover." Microsoft also says not to rely on Microsoft-managed failover between pairs as your primary DR approach, because it happens only in catastrophic situations and after repeated recovery attempts.

### Regions without pairs

Many newer regions have availability zones and no pair, for example Italy North, Spain Central, Poland Central, Israel Central, Qatar Central, Mexico Central and New Zealand North. Some pairs are one-directional (West US 3 pairs to East US, but East US pairs with West US; Brazil South pairs to South Central US, outside its geography). Some paired regions are restricted and intended only as DR targets.

For design, this means:

- You can choose any second region that meets residency, latency and service availability needs. You are not limited to the pair.
- Most data services replicate to any region: Azure SQL failover groups, Cosmos DB, PostgreSQL and MySQL read replicas, Managed Redis active geo-replication, Service Bus and Event Hubs geo-replication, Container Registry geo-replication.
- Pair-dependent features need an alternative in a nonpaired region: object replication instead of geo-redundant storage, a second Key Vault with your own synchronization, zone-redundant backup vaults. The [DR strategies page](#/dr-strategies) covers nonpaired designs.
- Check that the second region has the services, tiers, virtual machine sizes and quota you need. Parity is not guaranteed.

## Redundancy at each layer

Redundancy is only as good as the least redundant layer in the flow. Check each one:

| Layer | Local redundancy | Zone resilience | Regional resilience |
| --- | --- | --- | --- |
| Global ingress and DNS | Built in (global services) | Built in | Front Door or Traffic Manager routing. Consider a second ingress path for mission-critical |
| Regional ingress | Two or more instances | Zone-redundant gateway or load balancer frontend | One per region, behind a global router |
| Compute | Two or more instances, availability sets | Zone-redundant plan, zone-spanning scale set or node pool | A deployment per region |
| Data | Multiple replicas in the service | Zone-redundant tier or configuration | Geo-replication, failover groups, multi-region writes |
| Messaging | Built in | Often automatic | Geo-replication or paired namespaces |
| Secrets and configuration | Built in | Automatic for Key Vault | Paired-region replication, or one store per region |
| Network | Redundant platform links | Zone-redundant gateways and firewall | A hub per region, redundant hybrid circuits |
| Identity | Global service | Global service | Avoid single federation or on-premises dependencies |
| Observability and deployment | Service-managed | Varies by region for Log Analytics | Monitoring and pipelines that still work when the primary region does not |

See [Load balancing and application delivery](#/load-balancing), [Databases and data stores](#/data-stores) and [Network topology](#/network-topology) for the choices at each layer.

> [!TRADEOFF]
> Every layer of redundancy adds cost and something else that can fail: a replication link, a failover controller, a split-brain case, a second deployment target. The Well-Architected recommendation RE:01 is simplicity. Add redundancy where the failure mode analysis shows the flow needs it, not uniformly.

## Deployment stamps and scale units

A deployment stamp (also called a scale unit, service unit or cell) is a complete, independent copy of the workload: compute, data and supporting resources, deployed from one template. A scale unit is a set of resources that scales together as one unit.

Stamps help reliability by limiting blast radius. A fault, a bad release or a noisy tenant affects one stamp, not everyone. They also give you a tested unit of capacity and make blue-green replacement of whole environments possible.

Use stamps when a single instance hits scaling limits, when tenants need isolation, when data must stay in particular geographies, or when you need to contain failures. Avoid them for simple solutions that scale within one instance, or when every instance needs all the data (that is the Geode pattern).

What they cost: Microsoft notes stamps substantially increase cost, need fully automated deployment, complicate cross-stamp queries and tenant moves, and need a routing layer that knows which stamp serves which request. A stamp is not regionally redundant by itself. Stamps in several regions, with spare capacity in each, are what give regional resilience. See [Architecture styles](#/architecture-styles) and [Cloud design patterns](#/patterns).

## Shared responsibility for reliability

Microsoft describes three levels:

| Level | Who is responsible | Examples |
| --- | --- | --- |
| Core platform reliability | Microsoft | Datacenter power and cooling, hardware redundancy, network links, safe deployment of platform updates, service DR plans |
| Reliability-enhancing capabilities | Microsoft provides them. You choose and configure them | Regions, availability zones, service tiers, backups, governance controls |
| Applications | You | Fault handling in code, recovery when failures occur, resilience testing, deployment safety |

The practical reading for a review: a platform as a service (PaaS) offering does not make the workload reliable. If zone redundancy was not enabled, backups were not configured or the application does not retry transient faults, that is the workload team's gap. Infrastructure as a service shifts even more to you: replication, patching, failover and backup of virtual machines are all yours.

## Health modeling and monitoring

You cannot meet an SLO you do not measure, and resource metrics alone do not tell you whether users are being served.

- **Build a health model.** A health model maps the workload as a graph: user flows at the top, then application components, then platform resources. Each node has a definition of healthy, degraded and unhealthy, fed by metrics, logs, traces, health probes and SLIs. The value is the layering: a degraded cache replica is an event, a failing checkout flow is an incident.
- **Alert on the SLO and its burn rate**, not on every resource metric. Alerts should be actionable and tied to a flow.
- **Use synthetic probes from outside the region** for the critical flows, so that you detect an outage that also takes out your telemetry.
- **Feed the same health signal to automation**: global routing probes, deployment gates and rollback, failover decisions.
- **Check where monitoring lives.** If the Log Analytics workspace, alert rules and dashboards are all in the primary region, a regional outage blinds you at the moment you need them. Microsoft recommends deploying an Azure Monitor health model in a different region and subscription from the resources it watches.
- **Subscribe to Azure Service Health and Resource Health alerts.** They are the fastest way to distinguish a platform incident from your own fault.

Azure Monitor health models are the platform feature for this: entities, signals from metrics, log queries, Prometheus queries and Resource Health, and rolled-up health states with alerting. See [Operational excellence](#/operations) for the wider observability design.

## Testing reliability

Microsoft's recommendation RE:08 is to test resiliency and availability scenarios by applying chaos engineering principles. In practice there are four kinds of test, and a critical workload needs all of them.

| Test | What it proves | How on Azure |
| --- | --- | --- |
| Fault injection | The workload tolerates component and zone failures as the FMA claims | Azure Chaos Studio |
| Failover and failback drill | The DR runbook works and meets RTO and RPO | Planned failover of data services, Site Recovery test failover, traffic manager switch |
| Restore test | Backups are usable and restore time is known | Restore to an isolated environment and validate the data |
| Game day | People, communication and decision-making work under pressure | A scheduled exercise with a scenario the team has not seen |

### Azure Chaos Studio

Chaos Studio runs controlled fault experiments against Azure resources.

- **Workspaces and scenarios** are the current model. A workspace has a scope (subscription, resource group or service group), a managed identity and a scenario library. Scenario templates include compute zone down, zone down combined with database failover (SQL Database, SQL Managed Instance, PostgreSQL), DNS outage, Microsoft Entra ID outage and Key Vault endpoint outage.
- **Experiments (classic)** is the earlier model and now receives critical fixes only. Its fault library has agent-based faults (CPU and memory pressure, network latency and disconnect, process kill) and service-direct faults (virtual machine and scale set shutdown with a zone filter, network security group rules, Key Vault deny access, Cosmos DB failover, AKS faults through Chaos Mesh).
- Workspaces can be created in a limited set of regions but can target resources in any region.

> [!CHANGED]
> Chaos Studio Workspaces with Scenarios now replace the original experiments model, which Microsoft labels "classic". Zone-down scenarios are the documented way to test zone failure for virtual machines, scale sets and disks.

### Practice

- Start in non-production. Microsoft says to move to production testing only after non-production has no more to teach you and safeguards are in place.
- Limit chaos tests to the error budget, and stop when the budget is spent.
- Test failback as well as failover. Microsoft notes it is often more complex.
- Validate that the failover environment actually has the capacity to take the load.
- Use real incidents and planned maintenance as tests: after an outage, test the mitigation and look for the same weakness elsewhere.
- Cadence: Microsoft gives no single number. It suggests a six-month interval for DR drills in its maturity model, running a Site Recovery test failover for each application every quarter, and reviewing the DR plan about every six months. Critical workloads usually test more often. Tie the cadence to the criticality tier.

## The Well-Architected reliability checklist

The Reliability pillar of the Azure Well-Architected Framework has ten recommendations, RE:01 to RE:10: simplicity, flows, failure mode analysis, targets, redundancy, scaling, self-healing, testing, disaster recovery and health monitoring. This page follows that order loosely. For the checklist itself, the trade-offs with the other pillars and how to run an assessment, see [Well-Architected Framework](#/waf-overview). For a review workflow, see [How to review an architecture](#/review-method).

Microsoft also publishes a five-level reliability maturity model: get resilient, self-preservation, recovery readiness, maintain stability and stay resilient. It is a useful way to tell a team what to do next without asking for everything at once.

## Mission-critical guidance

The Well-Architected mission-critical workload guidance is a design methodology and reference architecture for workloads that "must always be available, resilient to failures, and operational". Microsoft defines mission-critical as a criticality scale covering significant financial cost (business-critical) or human cost (safety-critical) from unavailability or underperformance.

### What the pattern looks like

- **Three resource tiers.** Global resources (routing, globally replicated state), regional stamps (compute and stamp-local data, kept as stateless as possible, with no dependency on other stamps) and regional resources that outlive stamps (such as observability).
- **Active-active across regions**, with each stamp sized to absorb failover load from another.
- **Health modeling** as the control signal for routing, scaling and deployment.
- **Zero-downtime deployment.** Stamps are treated as ephemeral: a release deploys a new stamp, traffic shifts gradually and the old stamp is removed.
- **End-to-end automation**, including testing, with fault injection as part of the release process.
- **Eight design areas**: application design, application platform, data platform, networking and connectivity, health modeling and observability, deployment and testing, security, and operational procedures.

### When a workload justifies it

- The agreed SLO leaves no room for human response (99.99% and above), and the business has costed that target against the downtime it avoids.
- A regional outage must be handled as a routine HA event, not a declared disaster.
- The data model can work with multi-region replication: either conflicts are acceptable and resolvable, or the write path can tolerate the latency of strong consistency.
- The team already operates with full automation, safe deployment practices and on-call maturity.

### What it costs

- At least double the infrastructure of a single-region design, plus overprovisioning so that surviving stamps carry peak load.
- Engineering effort in the application: idempotency, conflict handling, degraded modes, health reporting.
- A deployment system that can build and retire entire environments, with test stages that take hours.
- Sustained operational rigor. Microsoft says operating these workloads "requires a high degree of engineering rigor and maturity".

Microsoft's own caution is worth quoting in reviews: avoid "defaulting to complex solutions like active-active multi-region unless there are strong requirements to do so", and a "single-region, multi-zone setup may suffice for many critical workloads". Applying the full pattern to a Tier 2 workload wastes money and usually lowers reliability, because the team cannot operate the complexity.

## Common mistakes

- Quoting a single service SLA as the workload's availability.
- Setting RTO and RPO in a design document with no business owner and no test evidence.
- Treating geo-replication as backup, or backup as DR for a workload with an RTO of minutes.
- Zone-redundant compute in front of a zonal or locally redundant data tier.
- One instance on a zone-redundant plan.
- Assuming the paired region is the DR region without checking service availability, quota or capacity there.
- Assuming Microsoft will fail a service over. For most services that matter, failover is yours to start.
- Counting on autoscale to supply capacity during a zone or region outage.
- Monitoring and deployment tooling that only exist in the primary region.
- Never testing failback.

> [!REVIEW]
> Questions to ask about any design:
>
> - What are the critical flows, and what SLO, RTO and RPO did the business agree for each? Who signed them off?
> - Show the composite availability calculation. Which dependencies are in it, and which were left out and why?
> - Where is the failure mode analysis? For each component in the critical flow, what happens when it fails, how is it detected and what is the mitigation?
> - Which resources are zone-redundant, which are zonal and which are nonzonal? How many instances, and what capacity remains with one zone down?
> - Which settings are fixed at creation, and are they right?
> - What is the plan for loss of the region? Is the second region chosen for a reason, and does it have the services, quota and capacity?
> - For every failover in the design: who or what starts it, how long does it take and when was it last tested?
> - What protects against deletion, corruption and ransomware, as distinct from outages?
> - How would the team know the workload is unhealthy if the primary region's monitoring is down?
> - What is the test cadence for fault injection, failover, failback and restore? Show the last results against RTO and RPO.
> - Does the complexity match the criticality tier and the team's ability to operate it?

## Decision trees

{{tree:workload-criticality}}

{{tree:availability-design}}

## Sources

- [Azure Well-Architected Framework: Reliability quick links](https://learn.microsoft.com/en-us/azure/well-architected/reliability/)
- [Design review checklist for Reliability](https://learn.microsoft.com/en-us/azure/well-architected/reliability/checklist)
- [Architecture strategies for defining reliability targets](https://learn.microsoft.com/en-us/azure/well-architected/reliability/metrics)
- [Architecture strategies for identifying and rating flows](https://learn.microsoft.com/en-us/azure/well-architected/reliability/identify-flows)
- [Architecture strategies for performing failure mode analysis](https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis)
- [Architecture strategies for designing a reliability testing strategy](https://learn.microsoft.com/en-us/azure/well-architected/reliability/reliability-test)
- [Reliability maturity model](https://learn.microsoft.com/en-us/azure/well-architected/reliability/maturity-model)
- [Develop a disaster recovery plan for multi-region deployments (criticality tiers)](https://learn.microsoft.com/en-us/azure/well-architected/design-guides/disaster-recovery)
- [Using availability zones and regions](https://learn.microsoft.com/en-us/azure/well-architected/design-guides/regions-availability-zones)
- [Health modeling for workloads](https://learn.microsoft.com/en-us/azure/well-architected/design-guides/health-modeling)
- [Azure Monitor health models overview](https://learn.microsoft.com/en-us/azure/azure-monitor/health-models/overview)
- [Azure reliability documentation](https://learn.microsoft.com/en-us/azure/reliability/)
- [What are business continuity, high availability, and disaster recovery?](https://learn.microsoft.com/en-us/azure/reliability/concept-business-continuity-high-availability-disaster-recovery)
- [Shared responsibility for reliability](https://learn.microsoft.com/en-us/azure/reliability/concept-shared-responsibility)
- [Redundancy, replication, and backup](https://learn.microsoft.com/en-us/azure/reliability/concept-redundancy-replication-backup)
- [What are Azure availability zones?](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview)
- [Zonal resources and zone resiliency](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-zonal-resource-resiliency)
- [What are Azure regions?](https://learn.microsoft.com/en-us/azure/reliability/regions-overview)
- [Azure region pairs and nonpaired regions](https://learn.microsoft.com/en-us/azure/reliability/regions-paired)
- [Azure services that support multiple regions](https://learn.microsoft.com/en-us/azure/reliability/regions-multiregion-support)
- [Azure reliability guides by service](https://learn.microsoft.com/en-us/azure/reliability/overview-reliability-guidance)
- [Deployment Stamps pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/deployment-stamp)
- [What is Azure Chaos Studio?](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-overview)
- [Mission-critical workloads](https://learn.microsoft.com/en-us/azure/well-architected/mission-critical/)
- [Mission-critical workload overview](https://learn.microsoft.com/en-us/azure/well-architected/mission-critical/mission-critical-overview)
- [Architecture pattern for mission-critical workloads](https://learn.microsoft.com/en-us/azure/well-architected/mission-critical/mission-critical-architecture-pattern)
