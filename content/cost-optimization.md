# Cost optimization

How to judge whether a proposed architecture is cost-efficient, which pricing and commitment model fits each part of it, and which cost drivers designs usually leave out. For meters and levers service by service, see [Cost levers by service](#/cost-by-service).

## Decide in this order

1. **Agree what the workload is worth.** A cost-optimized workload is not the cheapest one. It is the one that meets its requirements at the lowest sustainable cost, with the trade-offs written down.
2. **Build a cost model before debating SKUs.** Fixed and variable parts, unit cost, growth, every environment.
3. **Fix usage before rate.** Remove, rightsize and make elastic first. Discounts applied to waste lock the waste in.
4. **Then optimize rate.** Azure Hybrid Benefit, reservations, savings plans, Spot, dev/test pricing.
5. **Put guardrails and feedback in place.** Budgets, alerts, tags, policy, and a named owner who reviews the bill.

> [!NOTE]
> Microsoft's own sequence for commitments is the same: rightsize first, exchange or trade in underused reservations, then buy new reservations for stable workloads, then savings plans. Source: [Decide between a savings plan and a reservation](https://learn.microsoft.com/en-us/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation).

## Well-Architected alignment

The Azure Well-Architected Framework (WAF) cost optimization pillar has five design principles. Use them as the headings of a cost review. The pillar summary and the other pillars are on [Well-Architected Framework](#/waf-overview).

| Principle | Microsoft's goal | What to look for in a design |
| --- | --- | --- |
| Develop cost-management discipline | A team culture with awareness of budget, expenses, reporting and cost tracking | A cost model, a budget with an owner, an accountability model, alerts |
| Design with a cost-efficiency mindset | Spend only on what you need for the highest return | A cost baseline with growth, guardrails, environments treated differently |
| Design for usage optimization | Maximize the use of resources and operations | Features of the chosen SKU are used, capacity scales with demand, paid-for standby capacity does useful work |
| Design for rate optimization | Increase efficiency without redesigning or renegotiating requirements | Commitments on stable usage, license reuse, consumption or fixed billing matched to utilization, shared resources, region price considered |
| Monitor and optimize over time | Continuously rightsize investment as the workload evolves | Cost data captured and classified, regular reviews, decommissioning of unused resources and data |

The pillar's design review checklist has 14 recommendations, CO:01 to CO:14: culture, cost model, cost data, guardrails, best rates, billing increments, then optimizing component, environment, flow, data, code, scaling and personnel costs, and consolidation. The full list is at [Design review checklist for Cost Optimization](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/checklist).

### Trade-offs with the other pillars

> [!TRADEOFF]
> Every cost saving is taken from somewhere. A review should name what was given up and who accepted it.

| Pillar | What cost cutting typically gives up | Review signal |
| --- | --- | --- |
| Reliability | Redundancy, headroom for spikes, recovery testing, backup retention, support level. Budget SKUs can cap the achievable service-level objective. Hard spending limits can block legitimate scale-out | Recovery targets stated, and the cheaper design still meets them |
| Security | Layered controls, scanning, segmentation. Shared hosts and shared identities widen blast radius and compliance scope | No control removed without a risk decision by the security owner |
| Operational excellence | Testing, automation, documentation, observability, patching cadence | Log reduction does not remove the signals alerts and incident response depend on |
| Performance efficiency | Under-provisioned or under-scaled resources, aggressive scale-in that causes flapping, no budget for performance testing | Performance targets stated, and tested at the reduced size |

Source: [Cost Optimization tradeoffs](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/tradeoffs).

## Build a cost model for a proposed architecture

A cost estimate is a number. A cost model explains how the number moves. Ask for the model.

### Fixed and variable components

Sort every line of the bill of materials into one of three groups.

| Type | Behavior | Examples |
| --- | --- | --- |
| Fixed | Billed per hour or month whether used or not | Azure Firewall deployment, gateways, Application Gateway base fee, Front Door profile, API Management units, App Service plan instances, provisioned databases, AKS control plane tier, provisioned throughput units (PTUs) for models, Managed HSM (hardware security module) |
| Step | Fixed until a threshold, then jumps | Scale units, partitions, replicas, a second firewall or region, the next tier up for one feature |
| Variable | Follows usage | Requests, executions, tokens, request units, GB stored, GB ingested, GB transferred, capacity units above the minimum |

A design that is mostly fixed cost is cheap per transaction at high volume and expensive at low volume. A mostly variable design is the reverse. Neither is wrong. The model should show where the workload sits.

### Unit cost

Divide the monthly cost by the business driver: per transaction, per active user, per tenant, per document processed, per thousand model calls. Unit cost is what makes costs comparable between options and between months.

- A unit cost that falls as volume grows shows fixed costs being amortized. Good.
- A unit cost that stays flat means the design is linear. Acceptable.
- A unit cost that rises with volume points to a non-linear driver: cross-partition queries, chatty calls, log volume per request, or tokens per conversation growing with history.

### Growth scenarios

Model at least three points: launch, expected steady state and a high case. For each, record which step costs are triggered and which limits are reached. Microsoft's guidance is not to design beyond planned growth, because it lowers return on investment.

### The non-production multiplier

Production is rarely the whole bill. List every environment and express each as a fraction of production cost: development, test, user acceptance, performance test, disaster recovery (DR), sandboxes.

- **Field experience:** the sum of non-production is often between half and the whole of production cost when environments copy production SKUs and run all the time.
- Microsoft's position is that environments should be treated differently: non-production can have different SKUs, instance counts, redundancy and logging, and pre-production can be created on demand and removed.
- Performance-test environments need production-like sizing only while a test runs.

### Hidden line items

These are the lines most often missing from an estimate.

- Data transfer: internet egress, inter-region replication, peering, and per-GB processing on firewalls, network address translation (NAT) gateways, private endpoints and hubs.
- Log and telemetry ingestion and retention, including security tooling that bills per protected resource or per GB.
- Backup storage, snapshots, soft-deleted data and long-term retention.
- Private endpoints: one per service per network, each with an hourly fee, plus private DNS zones.
- Zone redundancy and geo-replication multipliers on data services.
- Licenses: Windows Server, SQL Server, third-party appliances and Marketplace software.
- Shared platform charges allocated to the workload: hub firewall, ExpressRoute, monitoring, landing zone services.
- Support plan, and the people who run the thing.

> [!TIP]
> Ask for the estimate as an export from the [Azure pricing calculator](https://azure.microsoft.com/en-us/pricing/calculator/) plus a one-page list of assumptions: hours per month, request volume, data volume, growth rate, environment count. The assumptions are what you review. The total follows from them.

## Pricing and commitment models

### At a glance

| Model | What you commit to | Flexibility | Best fit | Avoid when |
| --- | --- | --- | --- | --- |
| Pay-as-you-go | Nothing | Complete | New, short-lived, variable or elastic usage | Usage is steady and always on |
| Azure Reservations | A specific product, and usually region, for 1 or 3 years | Scope and, for VMs, size within a group. Exchange rights are narrowing | Stable, always-on resources that will not change | The SKU, service or region may change in the term |
| Savings plan for compute | A fixed hourly spend for 1 or 3 years | Applies across eligible compute services, sizes and regions | Persistent compute whose shape is changing | Usage may fall below the commitment, since unused hourly amounts are lost |
| Savings plan for databases | A fixed hourly spend for 1 or 3 years | Applies across eligible database services and regions | Database estates that are being modernized or moved between engines and tiers | A single stable database, where reserved capacity discounts more |
| Spot | Nothing. Capacity can be taken back | None on availability | Interruptible batch, continuous integration (CI) agents, stateless workers | Anything that must stay up or cannot checkpoint |
| Azure Hybrid Benefit | Existing licenses with Software Assurance or subscriptions | Stacks with reservations and savings plans | Windows Server, SQL Server, RHEL and SLES estates | Licenses are lapsing or needed on-premises |
| Dev/test pricing | Non-production use by Visual Studio subscribers | Not for production | Development and test subscriptions | Anything that needs a service-level agreement |
| Service capacity commitments | Capacity of one service for a term | Service specific, often no exchange | Storage, Fabric, Databricks, Cosmos DB, model throughput at steady volume | Volume or tier mix is still moving |

Discount ceilings Microsoft quotes are best cases for particular SKUs and terms. It states reservations can reduce costs "by up to 72%" from pay-as-you-go, savings plan for compute "up to 65%", savings plan for databases "up to 35%" and Spot "up to 90%". Use the purchase recommendations for real numbers. Sources are in the sections below.

### Pay-as-you-go

- **Best fit:** new workloads without usage history, elastic tiers above the baseline, short projects, anything due to be rearchitected.
- **Avoid when:** a resource has run unchanged for months and will continue to. That is a missed commitment.
- **Gotchas:** it is the default, so it is where forgotten resources sit. Pay-as-you-go rates can still carry a negotiated discount under an enterprise agreement.

### Azure Reservations

A reservation is a billing discount for a one-year or three-year commitment to a specific product. It does not change or guarantee the running resource.

- **What is reservable:** virtual machine (VM) compute (which also covers scale sets and AKS nodes), Azure Dedicated Host, App Service Premium v3 and later and Isolated v2, Azure SQL Database and SQL Managed Instance vCore compute, Azure Database for PostgreSQL and MySQL compute, Cosmos DB throughput, Azure Managed Redis, Blob and Azure Files capacity, Azure NetApp Files, Premium SSD managed disks of P30 and larger, Backup vault storage, Data Factory data flows, Synapse, Data Explorer markup, Fabric capacity, Databricks commit units, Foundry provisioned throughput, and software plans for SUSE and Red Hat. The current list is in [What are Azure Reservations?](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/save-compute-costs-reservations).
- **What it does not cover:** a VM reservation covers compute only. Windows and SQL Server licenses, storage, networking and software are billed separately.
- **Term:** one or three years. Paying monthly costs the same in total as paying upfront.
- **Scope:** single resource group, single subscription, shared across the billing context, or a management group. Shared scope gives the highest utilization. Narrow scope gives clean chargeback.
- **Instance size flexibility:** on by default for VMs. The discount applies to other sizes in the same size group by ratio, so it survives a resize within the family.
- **Capacity:** a reservation does not reserve capacity. A deployment can still fail for lack of capacity. Use [on-demand capacity reservation](https://learn.microsoft.com/en-us/azure/virtual-machines/capacity-reservation-overview) for that, and combine the two.
- **Refunds:** self-service, but the total canceled commitment cannot exceed a fixed cap per billing profile or enrollment in a rolling 12-month window. Microsoft is not currently charging an early termination fee and says it might in future. Pre-purchase plans and Red Hat and SUSE plans cannot be refunded or exchanged.
- **Exchanges:** allowed within the same product family, with the new commitment at least equal to what remains on the old one. This right is being withdrawn for services that savings plans cover. See the callout.

> [!CHANGED]
> **Reservation exchanges end for most compute and database reservations.** Reservations bought on or after February 1, 2027 cannot be exchanged if the service is supported by savings plans, which includes Virtual Machines, App Service and Azure SQL Database. Reservations bought before that date keep one final exchange. Until then a grace period lets compute reservations be exchanged. Refund and trade-in policies are unchanged, and instance size flexibility is unaffected. Source: [Self-service exchanges and refunds for Azure Reservations](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/exchange-and-refund-azure-reservations).

> [!CHANGED]
> **Older VM series can no longer be reserved.** Since July 1, 2026, one-year reservations for Av2, Amv2, Bv1, D, Ds, Dv2, Dsv2, F, Fs, Fsv2, G, Gs, Ls and Lsv2, and one-year and three-year reservations for Dv3, Dsv3, Ev3 and Esv3, are not available to buy or renew. Existing ones run to term. Microsoft recommends a savings plan for compute or a move to newer series. Source: [Transition guide for retired Azure Reserved VM Instances](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/manage-legacy-vm-reservations-after-july-1-2026).

### Savings plans

A savings plan is a commitment to spend a fixed amount per hour for one or three years. Each hour, eligible usage is discounted, highest discount first, until the commitment is used. Usage above it is billed at pay-as-you-go rates. Commitment not used in an hour is lost.

- **Savings plan for compute covers:** Virtual Machines, App Service, Azure Functions premium plan, Container Instances, Dedicated Host, Container Apps and Azure Spring Apps Enterprise. It does not cover software, networking or storage.
- **Savings plan for databases covers:** Azure SQL Database including Hyperscale and serverless, SQL Managed Instance, Azure Database for PostgreSQL and MySQL, Cosmos DB, Azure DocumentDB, Database Migration Service and hourly SQL Server licenses on VMs and Azure Arc.
- **Who can buy:** Enterprise Agreement, Microsoft Customer Agreement and Microsoft Partner Agreement customers.
- **No way out:** savings plans cannot be canceled, refunded or exchanged.
- **Combining:** reservations are applied first, then savings plans, then pay-as-you-go. Underused compute and database reservations can be traded in for a savings plan of equal or greater remaining commitment.

> [!CHANGED]
> Savings plans now come in two types. The savings plan for databases joined the savings plan for compute, so "savings plan" no longer means compute only. Source: [What are savings plans?](https://learn.microsoft.com/en-us/azure/cost-management-billing/savings-plan/savings-plan-compute-overview) and [Azure savings plans offer page](https://azure.microsoft.com/en-us/pricing/offers/savings-plans/).

### Reservation or savings plan?

| Question | Reservation | Savings plan |
| --- | --- | --- |
| Discount when fully used | Deeper | Shallower |
| Tied to | Product, size group, region | Hourly spend across eligible services and regions |
| Survives rightsizing within a family | Yes, with instance size flexibility | Yes |
| Survives a move from VMs to containers or App Service, or a region move | No | Yes |
| Exit | Limited refund. Exchange rights ending for new purchases | None |
| Management effort | Higher: many SKUs to track | Lower: one number per plan type |

**Recommendation:** with exchange rights going, treat a reservation as fixed for its term. Reserve only what you are sure of, put the uncertain but persistent layer on a savings plan, and leave the rest on pay-as-you-go. The usual end state is all three layered.

### Spot VMs and Spot node pools

- **Best fit:** batch, rendering, simulation, CI agents, queue workers that checkpoint.
- **Avoid when:** the workload is stateful, quorum-based or user-facing on a single instance.
- **How it behaves:** no service-level agreement. Azure evicts with 30 seconds' notice when it needs capacity, or when the price exceeds your maximum. Set the maximum price to -1 to be evicted for capacity only and pay at most the regular rate.
- **Eviction policy:** Deallocate keeps the disks, which keep billing, and the VMs still count against quota. Delete removes both.
- **Gotchas:** B-series sizes are not supported. Not every offer type can use Spot. In AKS a Spot node pool cannot be the default pool. Mix regular and Spot capacity with Spot Priority Mix on Flexible scale sets. Spot Plus (preview) is an enhanced tier with better eviction signals.
- **Sources:** [About Azure Spot Virtual Machines](https://learn.microsoft.com/en-us/azure/virtual-machines/spot-vms), [Spot Virtual Machines product page](https://azure.microsoft.com/en-us/products/virtual-machines/spot/).

### Azure Hybrid Benefit

Azure Hybrid Benefit lets you apply licenses you already own, so Azure bills the base rate without the license component. It stacks with reservations and savings plans because they discount different parts of the rate.

| License | Requirement | What changes | Limits to check |
| --- | --- | --- | --- |
| Windows Server | Core licenses with active Software Assurance or qualifying subscription | Windows VMs bill at the base compute rate, equal to the Linux rate | Minimum of 8 core licenses per VM. Standard edition is either on-premises or Azure after a 180-day migration allowance. Datacenter allows dual use for VM licensing |
| SQL Server | Core licenses with Software Assurance | Azure SQL Database provisioned vCore, SQL Managed Instance and SQL Server on VMs bill without the SQL license | Not for the database transaction unit (DTU) model or serverless. Not available for new Hyperscale databases. One Enterprise core covers four General Purpose vCores. 180-day migration allowance |
| Linux | Existing Red Hat or SUSE subscriptions | RHEL and SLES VMs convert between pay-as-you-go and bring-your-own-subscription billing without redeploying | Red Hat needs Red Hat Cloud Access. Works on scale sets and with reserved instances |

- **Gotchas:** the benefit is valid only while Software Assurance or the subscription is active, and Microsoft can audit. It is off by default on new resources, so use Azure Policy to audit license type. The benefit also applies to Azure Local and AKS on Azure Local.
- **Sources:** [Windows Server](https://learn.microsoft.com/en-us/windows-server/get-started/azure-hybrid-benefit), [Azure SQL](https://learn.microsoft.com/en-us/azure/azure-sql/azure-hybrid-benefit), [Linux](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/azure-hybrid-benefit-linux).

### Dev/test pricing

- **Offers:** Pay-As-You-Go Dev/Test for individuals, Enterprise Dev/Test under an Enterprise Agreement, and Azure Plan for Dev/Test under a Microsoft Customer Agreement.
- **What you get:** Windows and SQL Server VMs billed at Linux VM rates, and lower rates on services such as Azure SQL Database, App Service and Logic Apps.
- **Conditions:** users need an active Visual Studio subscription, except acceptance testers. Use is restricted to development and testing. Dev/test subscriptions carry no financially backed service-level agreement.
- **Gotchas:** the Microsoft Customer Agreement plan is available only when buying through a Microsoft sales representative, and the offer is not available through the Cloud Solution Provider channel. Separate subscriptions are required, which suits landing zone designs that already split production and non-production.
- **Source:** [Azure dev/test offer overview](https://learn.microsoft.com/en-us/azure/devtest/offer/overview-what-is-devtest-offer-visual-studio).

### Service-specific capacity commitments

| Commitment | Term | What it covers | Watch |
| --- | --- | --- | --- |
| Foundry provisioned throughput reservation | One month or one year | PTUs for provisioned model deployments | Without it, PTUs bill hourly at a higher rate whether used or not. Global, Data Zone and Regional reservations are not interchangeable. Size the deployment first |
| Microsoft Fabric capacity reservation | One or three years | Capacity units of an F SKU | Does not apply to capacity overage or on-demand meters. OneLake storage is separate |
| Azure Databricks commit units | One or three years | Databricks unit (DBU) usage only, not the VMs | Cannot be canceled or exchanged |
| Cosmos DB reserved capacity | One or three years | Provisioned throughput | Autoscale consumes it at 1.5 times. Storage and networking are not covered |
| Blob, Azure Files, Azure NetApp Files, Backup reserved capacity | One or three years | Storage capacity in fixed units | Not transactions, retrieval or transfer. Not every tier or billing model is eligible |
| Microsoft Sentinel and Defender for Cloud pre-purchase | One year | Commit units against eligible meters | Cannot be canceled or exchanged |

Details and links per service are on [Cost levers by service](#/cost-by-service). For model capacity see [Models, deployment types and capacity](#/ai-models).

### Agreements and consumption commitments

How the organization buys Azure sets the base rate and the tools available. An Enterprise Agreement (EA) is structured as enrollment, departments and accounts, renews on a term and uses Azure Prepayment. A Microsoft Customer Agreement (MCA) is structured as billing account, billing profiles and invoice sections, does not expire, and invoices at the billing profile. Moving from EA to MCA cannot be reverted, and budgets, exports and saved views have to be recreated. Management groups are not currently supported in Cost Management features for MCA subscriptions, which affects how reports and budgets are scoped. A Microsoft Azure Consumption Commitment (MACC) is a contractual commitment to a level of Azure spend over a period, tracked in the portal for direct EA and MCA customers. Eligible Azure consumption and eligible Marketplace purchases count toward it, and a shortfall at the end date or at a milestone is charged. Architects rarely negotiate these, but should know whether a MACC exists: it changes the economics of buying eligible Marketplace software and makes reducing spend below the commitment pointless. Sources: [Understand and work with scopes](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/understand-work-scopes), [Track your MACC](https://learn.microsoft.com/en-us/azure/cost-management-billing/manage/track-consumption-commitment).

{{tree:cost-commitment}}

## Architectural cost drivers people miss

### Data transfer and the network path

Compute and storage are easy to estimate. Traffic is not, because one flow can cross several meters.

| Flow or hop | Charged? | Notes |
| --- | --- | --- |
| Data into Azure | No | Inbound transfer is free |
| Internet egress | Yes, per GB | Tiered by volume and source continent, with a small free monthly allowance. Routing preference changes the rate |
| Between regions | Yes, per GB | Intra-continental and inter-continental rates. Geo-replication generates it |
| Between availability zones in a region | No | See the callout |
| Within a virtual network | No | |
| Virtual network peering | Yes, per GB inbound and outbound | Same-region and global peering both bill. Global costs more |
| Private endpoint | Yes, per hour plus per GB processed in both directions | Per endpoint. Multiplies across services and networks |
| NAT gateway | Yes, per hour plus per GB processed | In addition to egress. The hourly fee applies even with no subnets attached |
| Azure Firewall | Yes, per deployment hour plus per GB processed | Every inspected flow pays the per-GB charge |
| Virtual WAN hub | Yes, per hub hour, plus per GB for traffic between virtual networks through the hub | Plus scale units for gateways |
| ExpressRoute | Circuit fee plus gateway hours | Metered plans charge outbound per GB. Unlimited plans do not. Local circuits include egress |
| VPN gateway | Per gateway hour, plus egress | Partial hours bill as full hours |

> [!CHANGED]
> **Data transfer between availability zones is not charged.** Microsoft had planned to charge for it, then announced that Azure will not charge for data transfer across availability zones, whether resources use private or public IP addresses. Designs and spreadsheets that still add an inter-zone transfer line are out of date. Sources: [Azure update on inter-availability zone data transfer pricing](https://azure.microsoft.com/updates?id=update-on-interavailability-zone-data-transfer-pricing), [Bandwidth pricing](https://azure.microsoft.com/en-us/pricing/details/bandwidth/).

**The hairpin path.** When traffic between two spokes, or from a spoke to a platform service, is forced through a central firewall, it pays peering on the way in, firewall processing, and peering on the way out. When the firewall is on-premises it also pays ExpressRoute or VPN egress, twice, and uses circuit bandwidth.

```mermaid
flowchart LR
  a["Spoke A workload"] -->|"peering per GB"| fw["Hub firewall (per GB processed)"]
  fw -->|"peering per GB"| b["Spoke B data service"]
  a -.->|"direct path: one peering charge or none"| b
```

- Rank flows by volume before applying "inspect everything". Backup, replication, analytics loads and container image pulls are the heavy ones.
- Keep high-volume flows inside one virtual network, or use a private endpoint in the caller's network, where security policy allows.
- A hairpin also costs latency. See [Performance efficiency](#/performance) and [Network security and inspection](#/network-security).

### Logs and telemetry

- Log Analytics bills per GB ingested on the Analytics plan. Verbose diagnostic settings, debug-level application logs and container output are the usual top sources.
- Decide per table whether it needs the Analytics plan, or can use Basic or Auxiliary, which cost less to ingest and charge per query.
- Sample application telemetry, but always keep failures.
- Security tooling adds its own meters on top: Microsoft Sentinel per GB, Defender for Cloud per protected resource.
- Details are on [Cost levers by service](#/cost-by-service) and [Operational excellence](#/operations).

### Idle and orphaned resources

Unattached disks, old snapshots, idle public IP addresses, empty App Service plans, stopped but not deallocated VMs, forgotten gateways, test environments that outlived the test. A VM that is stopped from inside the operating system is still billed for compute. Only deallocation stops it, and disks keep billing either way.

### Over-provisioned SKUs chosen "to be safe"

- Sizing copied from on-premises servers, which were sized for a five-year peak.
- Premium or business-critical database tiers with no latency or availability requirement behind them.
- Minimum instance counts set high to avoid thinking about autoscale.
- **Review move:** ask for the measured or load-tested utilization that justifies each large SKU. If there is none, the design should start smaller with autoscale and a rule to revisit.

### Redundancy multipliers

- A zone-redundant database standby is typically billed as additional compute and storage.
- Each added Cosmos DB region multiplies provisioned throughput.
- Geo-redundant storage costs well above locally redundant storage, and replicas pay transfer.
- A second region doubles fixed network and platform fees as well as compute.
- Redundancy is often applied to every environment through a shared template. Non-production rarely needs it.

### Premium tiers bought for one feature

A common cause of a bill several times larger than needed: a higher tier chosen only because it unlocks private networking, zone redundancy, a larger scale limit or a specific security feature.

- Check whether a newer tier provides the feature at lower cost. API Management v2 tiers, App Service Premium v3 and v4, and Azure Managed Redis have all changed where these features sit.
- Check whether the requirement is real. "Private endpoints everywhere" in a sandbox is a policy choice with a price.
- See the [API Management tier tree](#/tree/api-management-tier) and [Private connectivity to PaaS](#/private-connectivity).

### Licensing

License-included rates for Windows Server and SQL Server are often the largest avoidable cost on an infrastructure migration. vCore count drives license cost, so rightsizing reduces license spend as well. Marketplace appliances and software bill separately and are outside reservations and savings plans.

## Consumption or provisioned: break-even reasoning

Most services offer a consumption model and a provisioned model. The decision is the same each time.

1. **Estimate utilization.** What fraction of the provisioned capacity would be busy, averaged over the month?
2. **Compare rates.** Consumption charges more per unit of work but nothing when idle. Provisioned charges for capacity all the time, at a rate that commitments can lower further.
3. **Find the crossover.** Below some utilization, consumption is cheaper. Above it, provisioned is. Commitments move the crossover lower.
4. **Add the non-price factors.** Cold start, scale limits, networking features and predictability of the bill.

| Choice | Consumption side | Provisioned side | What tips it |
| --- | --- | --- | --- |
| Azure Functions | Flex Consumption: per execution and GB-second | Premium or Dedicated plan: instances always billed | Sustained load, need to avoid cold start |
| Container Apps | Consumption: vCPU-seconds and GiB-seconds, scale to zero | Dedicated workload profiles: per instance | Steady utilization, larger or specialized hardware |
| Azure SQL Database | Serverless: per vCore-second, auto-pause | Provisioned vCore with reserved capacity and Hybrid Benefit | Hours of activity per day. Serverless cannot use Hybrid Benefit |
| Cosmos DB | Serverless or autoscale | Manual throughput with reserved capacity | How far average use sits below peak. Autoscale bills 1.5 times the manual rate in single-write accounts |
| Foundry Models | Standard: per token | Provisioned: per PTU-hour, with reservation | Steady token volume and a need for consistent latency |
| Log Analytics | Pay-as-you-go per GB | Commitment tier | Stable daily volume above the entry tier |
| Foundry IQ (Azure AI Search) | Serverless: compute units and storage | Dedicated: search units, always billed | Query load that is intermittent or steady |

> [!TRADEOFF]
> Consumption pricing transfers utilization risk to Microsoft and volume risk to you. A runaway loop, a retry storm or an abusive client becomes a bill. Any consumption-billed component needs an upper bound: maximum instances, rate limits, token limits, a budget alert.

## Rightsizing, autoscale, scale to zero and scheduled shutdown

In order of yield:

1. **Delete** what is not used.
2. **Shut down on a schedule** what is used part time. Non-production that runs only in working hours runs for well under a third of the week.
3. **Scale to zero** what is event-driven: Container Apps, Functions, serverless databases.
4. **Autoscale** what varies, with a minimum that reflects the real floor and a maximum that caps spend.
5. **Rightsize** what is steady: smaller size, newer generation, or a different family for the actual constraint.
6. **Then commit** to what remains.

Things that defeat these:

- Minimum replica counts, always-ready instances and "at least one instance" plans that quietly recreate an always-on bill.
- Services that cannot be paused, where the only saving is a smaller tier or deletion.
- Stateful instances that cannot scale in without losing sessions. See [Performance efficiency](#/performance) for the statelessness prerequisites.
- Rightsizing on CPU alone. VM size also caps memory, disk input/output operations per second (IOPS), disk throughput and network bandwidth.
- Aggressive scale-in that causes flapping. It costs performance and saves little.

Azure Advisor produces rightsizing and shutdown recommendations for VMs and scale sets, and reservation and savings plan recommendations. Treat them as leads to verify, not instructions.

## The cost of reliability

Each step up the redundancy ladder buys recovery time with standing cost. The multiples below are indicative field experience relative to one production footprint in one region, not Microsoft figures. They match the ladder on [Disaster recovery strategies](#/dr-strategies), which has the recovery characteristics.

| Level | Indicative run cost | What the extra money buys | Risk still accepted |
| --- | --- | --- | --- |
| Single zone, local backups | 1 | Nothing beyond recovery from deletion or corruption | Zone or region loss means downtime |
| Zone-redundant in one region | About 1 to 1.5 | Automatic survival of a zone failure. No inter-zone transfer charge. Cost is in data-tier standbys and minimum instance counts | Region loss |
| Plus geo-redundant backups (backup and restore, cold standby) | Adds about 0.1 to 0.2 | Recoverability from region loss, slowly | Hours to days of downtime, hours of data |
| Pilot light | About 1.2 to 1.5 | Live data replica, so data loss is replication lag | Compute start-up time and capacity on the day |
| Warm standby | About 1.5 to 1.8 | Running reduced-size copy, recovery in minutes to tens of minutes | Scale-out lag under full load |
| Hot standby | About 2 | Full-size passive copy, recovery in minutes | Idle spend, drift, failover decision time |
| Active-active | 2 or more | All capacity serves traffic, region loss handled by routing | Consistency work, faults that replicate |

- Microsoft's cost guidance is to prefer active-active over active-passive when you have already paid for the resources, because idle standby capacity is waste.
- Commitments at shared scope cover standby compute as well as primary.
- The cheapest way to cut reliability cost is to tier workloads honestly. Most estates give every workload the redundancy of the most critical one.

{{tree:cost-vs-reliability}}

## FinOps practice and tooling

FinOps is the operating model for cloud cost: engineering, finance and business owners sharing responsibility for spend. The FinOps Framework, which Microsoft's guidance follows, has three iterative phases.

| Phase | Purpose | Azure tools |
| --- | --- | --- |
| Inform | Visibility, allocation, forecasting, benchmarking | Cost analysis, exports, tags and tag inheritance, cost allocation rules, FinOps hubs, Power BI reports |
| Optimize | Find and quantify usage and rate savings | Azure Advisor, Cost Optimization workbook, reservation and savings plan recommendations, Azure Copilot |
| Operate | Make it routine: budgets, policy, automation, review cadence | Budgets and alerts, anomaly alerts, Azure Policy, scheduled alerts, FinOps alerts |

### Microsoft Cost Management

| Feature | Use it for | Know this |
| --- | --- | --- |
| Cost analysis | Explore actual and amortized cost by scope, tag, service and meter | Use amortized cost for chargeback so that commitment purchases are spread over the term |
| Budgets | Alert on actual or forecast spend against a threshold | A budget does not stop resources or consumption. It notifies, or triggers an action group you build |
| Anomaly detection | Catch unexpected daily changes | Works at subscription scope. Anomaly alerts can be emailed |
| Exports | Scheduled delivery of cost data to storage | Actual, amortized, price sheet and reservation datasets, plus FOCUS, the FinOps Open Cost and Usage Specification format. CSV or Parquet |
| Cost allocation rules | Move shared costs, such as a hub, to the consuming subscriptions or tags | EA and MCA only. Does not allocate purchases such as reservations and savings plans |
| Tag inheritance | Apply subscription and resource group tags to usage records | Covers resources that do not emit their own tags. EA, MCA, and Microsoft Partner Agreement with Azure plan |

### Other tools

- **Azure pricing calculator:** estimates for a bill of materials, with exportable results. It models retail prices by default, so apply your agreement's rates and commitments separately.
- **Azure Advisor:** cost recommendations for underused VMs and scale sets, and commitment purchases. The Cost Optimization workbook groups findings into rate optimization and usage optimization.
- **Azure Copilot:** natural-language cost analysis, forecasting and simulation in the portal. Its Optimization agent (preview) proposes changes for VMs and scale sets on cost and carbon.
- **FinOps toolkit:** Microsoft's open-source collection. FinOps hubs build a cost data platform on Azure Data Explorer or Microsoft Fabric Real-Time Intelligence from Cost Management exports, with Power BI reports on top. It also includes optimization and governance workbooks, the Azure Optimization Engine, FinOps alerts, and an interface for AI agents to query hubs.
- **Carbon optimization:** in the Azure portal, shows emissions by subscription, resource group and resource across Scope 1, 2 and 3, with twelve months of data updated monthly, and lists recommendations that reduce emissions. Idle and oversized resources waste carbon as well as money, so the two lists overlap heavily.

> [!CHANGED]
> The Emissions Impact Dashboard for Azure, hosted in Power BI, retires on March 31, 2027. Use Carbon optimization in the portal and its API for emissions reporting. Source: [Carbon optimization overview](https://learn.microsoft.com/en-us/azure/carbon-optimization/overview).

### Tagging, allocation, showback and chargeback

- Decide the allocation key first: usually application or service, environment, cost center and owner. Keep the set small and enforce it.
- Subscriptions and resource groups are the most reliable allocation boundary. Tags fill gaps. Turn on tag inheritance so that untagged child usage is still attributed.
- **Showback** reports each team's cost without billing it. **Chargeback** bills it. Start with showback. Chargeback needs agreed rules for shared platform costs and for who gets the benefit of shared commitments.
- Untagged or unallocated spend is a metric. Report it and drive it down.

## Cost governance with Azure Policy

Policy turns cost decisions into guardrails. It corresponds to WAF recommendation CO:04, set spending guardrails.

| Guardrail | Mechanism | Trade-off |
| --- | --- | --- |
| Limit VM sizes and expensive SKUs | Built-in policy such as "Allowed virtual machine size SKUs", or custom deny rules per service | Exceptions needed for legitimate large workloads |
| Limit regions | "Allowed locations" | Can block a cheaper or required region if the list is stale |
| Block resource types | "Not allowed resource types" | Blunt. Review when new services are adopted |
| Require ownership tags | "Require a tag on resources", or inherit tags from the resource group | Deny effects break deployments that omit tags. Start with audit |
| Enforce license type and non-production SKUs | Custom policies per environment management group | Policy sprawl if every preference becomes a rule |
| Cap spend in sandboxes | Budgets with action groups that trigger automation | You build and own the automation |

Apply stricter policy to non-production management groups than to production. See [Governance and landing zones](#/governance-landing-zones).

## Cost considerations for AI workloads

AI workloads add meters that behave differently from the rest of the estate.

- Tokens, not requests, are the unit. Cost per interaction grows with prompt size, retrieved context, conversation history and the number of agent steps.
- The deployment type changes both cost and latency: standard per token, batch at a lower rate for deferred work, or provisioned throughput billed per hour.
- Retrieval adds search capacity, embedding calls and storage. Fine-tuned models add hosting hours.
- Set token limits and budgets per consumer at a gateway from the first release.

Depth is on [Models, deployment types and capacity](#/ai-models) and [AI workload architecture](#/ai-architecture).

## Common cost mistakes in proposed designs

- **An estimate with no model.** A total without assumptions, unit cost or growth cases.
- **Production only.** No non-production, DR or shared platform costs.
- **Networking priced as zero.** No egress, peering, firewall processing or private endpoint lines.
- **Every flow through the hub firewall**, including backup and bulk data, with no volume estimate.
- **Logging at full verbosity into the Analytics plan** with default retention extended "for compliance" and no stated requirement.
- **Premium tier for one feature**, when a newer tier or a different design provides it.
- **Redundancy by template.** Zone-redundant, geo-replicated databases in development.
- **Commitments before rightsizing**, or three-year reservations on a workload that is about to be modernized.
- **Savings plans assumed to be refundable.** They are not.
- **Reservation treated as a capacity guarantee.** It is a billing discount.
- **Autoscale with no maximum**, or consumption-billed services with no rate limit.
- **Hybrid Benefit not applied**, or applied without checking entitlement.
- **Budget alerts assumed to stop spending.** They notify.
- **No owner.** Nobody is named to review the bill after go-live.

> [!REVIEW]
> Questions to ask about any proposed design:
>
> - What is the unit cost, per transaction, user or tenant, at launch and at the expected steady state? What makes it rise?
> - Which costs are fixed, and what is the monthly cost with zero traffic?
> - What does each non-production environment cost as a fraction of production, and which run only when needed?
> - Which SKUs are larger than the minimum, and what measurement justifies each?
> - Which tiers were chosen for a single feature? Is there a cheaper way to get it?
> - Where does data leave a region, cross peering or pass through a firewall, and how many GB per month?
> - What is the expected log volume per day, by table, and what is the retention requirement behind each retention setting?
> - What is the redundancy level, what does it cost relative to a single-zone deployment, and which recovery target requires it?
> - Which usage will be covered by reservations, savings plans or Hybrid Benefit, when will that be decided, and who owns utilization?
> - What stops a fault or abuse from running up consumption charges?
> - How are costs allocated to this workload: subscription, tags, allocation rules? What happens to shared costs?
> - Who receives budget and anomaly alerts, and what do they do when one fires?

## Decision trees

Start from the bill when the workload already exists.

{{tree:cost-triage}}

Related trees: [storage tier and redundancy](#/tree/storage-tier-redundancy), [API Management tier](#/tree/api-management-tier), and [all decision trees](#/trees).

## Sources

- [Cost Optimization pillar overview](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/)
- [Cost Optimization design principles](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/principles)
- [Design review checklist for Cost Optimization](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/checklist)
- [Cost Optimization tradeoffs](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/tradeoffs)
- [Architecture strategies for creating a cost model](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/cost-model)
- [Architecture strategies for optimizing scaling costs](https://learn.microsoft.com/en-us/azure/well-architected/cost-optimization/optimize-scaling-costs)
- [What are Azure Reservations?](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/save-compute-costs-reservations)
- [Self-service exchanges and refunds for Azure Reservations](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/exchange-and-refund-azure-reservations)
- [Transition guide for retired Azure Reserved VM Instances](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/manage-legacy-vm-reservations-after-july-1-2026)
- [Prepay for Azure virtual machines with Reserved VM Instances](https://learn.microsoft.com/en-us/azure/virtual-machines/prepay-reserved-vm-instances)
- [Virtual machine size flexibility with Reserved VM Instances](https://learn.microsoft.com/en-us/azure/virtual-machines/reserved-vm-instance-size-flexibility)
- [What are savings plans?](https://learn.microsoft.com/en-us/azure/cost-management-billing/savings-plan/savings-plan-compute-overview)
- [Decide between a savings plan and a reservation](https://learn.microsoft.com/en-us/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation)
- [Reservation trade-in for savings plans](https://learn.microsoft.com/en-us/azure/cost-management-billing/savings-plan/reservation-trade-in)
- [Azure savings plans offer page](https://azure.microsoft.com/en-us/pricing/offers/savings-plans/)
- [About Azure Spot Virtual Machines](https://learn.microsoft.com/en-us/azure/virtual-machines/spot-vms)
- [Azure Hybrid Benefit for Windows Server](https://learn.microsoft.com/en-us/windows-server/get-started/azure-hybrid-benefit)
- [Azure Hybrid Benefit for Azure SQL Database and SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/azure-hybrid-benefit)
- [Azure Hybrid Benefit for Linux VMs](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/azure-hybrid-benefit-linux)
- [Azure dev/test offer overview](https://learn.microsoft.com/en-us/azure/devtest/offer/overview-what-is-devtest-offer-visual-studio)
- [Azure Dev/Test pricing](https://azure.microsoft.com/en-us/pricing/offers/dev-test/)
- [Microsoft Foundry provisioned throughput reservations](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/microsoft-foundry)
- [Track your Microsoft Azure Consumption Commitment](https://learn.microsoft.com/en-us/azure/cost-management-billing/manage/track-consumption-commitment)
- [Understand and work with scopes](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/understand-work-scopes)
- [Bandwidth pricing](https://azure.microsoft.com/en-us/pricing/details/bandwidth/)
- [Azure update: inter-availability zone data transfer pricing](https://azure.microsoft.com/updates?id=update-on-interavailability-zone-data-transfer-pricing)
- [Virtual WAN pricing concepts](https://learn.microsoft.com/en-us/azure/virtual-wan/pricing-concepts)
- [Plan to manage costs for Azure ExpressRoute](https://learn.microsoft.com/en-us/azure/expressroute/plan-manage-cost)
- [States and billing status of Azure Virtual Machines](https://learn.microsoft.com/en-us/azure/virtual-machines/states-billing)
- [Azure Monitor Logs cost calculations and options](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/cost-logs)
- [Tutorial: Create and manage budgets](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-acm-create-budgets)
- [Identify anomalies and unexpected changes in cost](https://learn.microsoft.com/en-us/azure/cost-management-billing/understand/analyze-unexpected-charges)
- [Tutorial: Create and manage Cost Management exports](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/tutorial-improved-exports)
- [Allocate Azure costs](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/allocate-costs)
- [Group and allocate costs using tag inheritance](https://learn.microsoft.com/en-us/azure/cost-management-billing/costs/enable-tag-inheritance)
- [FinOps Framework overview](https://learn.microsoft.com/en-us/cloud-computing/finops/framework/finops-framework)
- [FinOps toolkit overview](https://learn.microsoft.com/en-us/cloud-computing/finops/toolkit/finops-toolkit-overview)
- [Azure Advisor cost recommendations](https://learn.microsoft.com/en-us/azure/advisor/advisor-cost-recommendations)
- [Cost Optimization workbook](https://learn.microsoft.com/en-us/azure/advisor/advisor-workbook-cost-optimization)
- [Analyze, estimate and optimize cloud costs using Azure Copilot](https://learn.microsoft.com/en-us/azure/copilot/analyze-cost-management)
- [Carbon optimization overview](https://learn.microsoft.com/en-us/azure/carbon-optimization/overview)
- [Azure Policy built-in policy definitions](https://learn.microsoft.com/en-us/azure/governance/policy/samples/built-in-policies)
- [Architecture strategies for disaster recovery](https://learn.microsoft.com/en-us/azure/well-architected/reliability/disaster-recovery)
