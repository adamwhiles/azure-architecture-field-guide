# Cost levers by service

A reference for reviewing a bill of materials: for each major service, the meters that dominate the bill, the levers that move it, the commitment options that apply, and the cheap-looking choice that backfires. For method, pricing models and FinOps tooling see [Cost optimization](#/cost-optimization).

## How to use this page

- Find each line of the proposed design in the tables and check that the estimate includes every dominant meter, not just the headline one.
- Use the "backfires" column as a list of review questions.
- No prices are given. Meters and tiers change, so confirm against the linked pricing or "plan and manage costs" page before relying on a detail.
- Abbreviations used in the commitment column: RI is a reservation (reserved instance or reserved capacity), SP-C is the savings plan for compute, SP-D is the savings plan for databases, AHB is Azure Hybrid Benefit.

> [!NOTE]
> A reservation or savings plan covers the compute or capacity meter only. Licenses, storage, transactions, data transfer and software are billed on top unless the row says otherwise.

## Compute

| Service | Meters that dominate | Top cost levers | Commitments | Cheap-looking choice that backfires |
| --- | --- | --- | --- | --- |
| Virtual Machines and Virtual Machine Scale Sets | Compute per VM size while allocated. Windows and other software licenses. Disks, public IP addresses and bandwidth are separate. Scale sets themselves have no charge | Rightsize, move to current-generation or Arm-based sizes, deallocate on a schedule, autoscale, Spot for interruptible work, Hybrid Benefit | RI (1 or 3 years, compute only), SP-C, AHB for Windows, RHEL and SLES, dev/test | B-series for sustained load: throttled when credits run out. Stopping a VM from the operating system: still billed until deallocated. A small size that caps disk input/output operations per second (IOPS) and forces a resize later |
| Managed disks | Standard HDD, Standard SSD and Premium SSD bill by provisioned size tier, not used space. Premium SSD v2 and Ultra Disk bill capacity, IOPS and throughput separately. Standard disks also bill transactions. Snapshots bill on used size | Premium SSD v2 to buy performance without buying size, delete unattached disks, prune snapshots, match tier to workload | RI for Premium SSD P30 and larger only, one year | Oversizing a Premium SSD to reach an IOPS figure. Standard HDD under a transaction-heavy workload. Leaving disks behind when VMs are deleted |
| App Service | Hourly rate per plan instance by tier. Every app in the plan shares the instances. A plan with no apps still bills | Consolidate apps onto plans, pick Premium v3 or v4 for density, autoscale, remove empty plans, scale down non-production | RI for Premium v3 and later and Isolated v2 and later, SP-C, dev/test | One plan per app. Basic tier in production: no autoscale and no commitment discount. Zone redundancy needs at least two instances, which doubles a single-instance plan |
| Azure Functions | Flex Consumption: executions and GB-seconds, plus a baseline charge for always-ready instances. Premium: vCPU and memory seconds across instances, with at least one always billed. Dedicated: the App Service plan. Plus the storage account and telemetry | Choose the plan by duty cycle, limit always-ready and minimum instances, tune memory size, cap maximum instances | SP-C for the Premium plan. Dedicated follows App Service | Premium plan for a low-volume app to avoid cold starts: an always-on bill. Consumption-style billing under steady heavy load. Chatty logging to Application Insights that costs more than the compute |
| Azure Container Apps | Consumption: vCPU-seconds and GiB-seconds per replica, at a lower idle rate when a minimum replica is not processing, plus requests. Scaled to zero costs nothing. Dedicated: per workload profile instance plus a plan management fee | Scale to zero, right-size CPU and memory per container, share dedicated profiles between apps, limit maximum replicas | SP-C | Minimum replicas of one on dozens of small apps. A CPU or memory scale rule, which prevents scale to zero. A dedicated profile for a few small apps |
| Azure Kubernetes Service (AKS) | Node VMs, disks and networking. Control plane fee on the Standard and Premium tiers. AKS Automatic adds a per-cluster fee and a per-vCPU charge on top of VM cost. Container logs | Fix pod requests and limits, cluster autoscaler or node auto-provisioning, Spot node pools, fewer and larger clusters, the AKS cost analysis add-on | RI and SP-C apply to node VMs, AHB for Windows nodes | Free tier for production: no uptime service-level agreement. Many small clusters, each with its own system node pool, load balancer and egress. Collecting every container log line |

- Reservations for a list of older VM series cannot be bought or renewed since July 1, 2026. See [Cost optimization](#/cost-optimization).
- A reservation is a billing discount, not a capacity guarantee.
- Service selection is covered in [Compute services](#/compute) and [Containers: AKS, Container Apps and more](#/containers).

> [!CHANGED]
> Hosting function apps on Linux in a Consumption plan retires on September 30, 2028. Flex Consumption is the recommended serverless plan. Source: [Azure Functions scale and hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale).

## Databases and caching

### Azure SQL Database purchasing models

| Model | Meters that dominate | Best fit | Commitments | Cheap-looking choice that backfires |
| --- | --- | --- | --- | --- |
| Database transaction unit, DTU (Basic, Standard, Premium) | A bundled unit of compute, storage and I/O per tier | Small, simple databases with predictable load | No RI or AHB | Scaling a DTU database far up instead of moving to vCore, where commitments and Hybrid Benefit apply |
| vCore provisioned (General Purpose, Business Critical) | vCores per hour, license unless Hybrid Benefit is applied, storage, backup storage beyond the included amount, long-term retention. Zone redundancy is an add-on for General Purpose | Steady production databases | RI, SP-D, AHB, dev/test | Business Critical chosen for availability when General Purpose with zone redundancy meets the target |
| Serverless | vCore-seconds between a minimum and maximum, storage. When auto-paused, storage only | Intermittent or unpredictable single databases | SP-D. No AHB | A database that is busy all day: costs more than provisioned. Monitoring or a connection pool that never lets it pause |
| Hyperscale | vCores per replica, allocated storage, backup. Each high-availability and named replica is billed | Large or fast-growing databases, read scale-out | RI, SP-D. No AHB for new databases | Adding replicas for reads that a cache or better index would remove |
| Elastic pools | The pool's eDTUs or vCores for every hour it exists, at the highest setting in that hour, regardless of use | Many databases with low average use and peaks at different times | As the underlying model | Pooling databases whose peaks coincide. A pool sized for the sum of peaks |

> [!CHANGED]
> Azure Hybrid Benefit has not been available for new Hyperscale databases since December 2023. Existing provisioned Hyperscale single databases could keep using it until December 2026. Check any estimate that still applies it. Source: [Hyperscale service tier](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale).

### Other relational databases and caching

| Service | Meters that dominate | Top cost levers | Commitments | Cheap-looking choice that backfires |
| --- | --- | --- | --- | --- |
| Azure SQL Managed Instance | vCores, reserved storage, backup storage. Next-generation General Purpose also bills IOPS above an included amount | Right-size vCores, General Purpose over Business Critical where it meets targets, stop and start for non-production on General Purpose, instance consolidation | RI, SP-D, AHB. A standby replica can be free of SQL license cost | Managed Instance where SQL Database would do. Business Critical for every instance. Stopped instances still bill storage |
| Azure Database for PostgreSQL and MySQL flexible server | vCores by tier (Burstable, General Purpose, Memory Optimized), provisioned storage and IOPS, backup storage above the provisioned size. A high-availability standby is billed like a second server. Read replicas are full servers | Tier and vCore size, turn off high availability outside production, stop non-production, tune IOPS, connection pooling to avoid scaling for connections | RI for compute (1 or 3 years), SP-D. No AHB | Burstable tier in production: throttled when credits run out. High availability in development. A stopped server that restarts itself after the maximum stop period |
| Azure Managed Redis | Instance hours by tier and size. High availability doubles the nodes. Each geo-replicated region is another instance | Right tier for the memory to compute ratio, right size, time to live and eviction so the cache does not grow without bound, high availability off in development | RI (1 or 3 years) | Turning off high availability for session state. A large cache holding data nobody reads. Building new on Azure Cache for Redis |

### Azure Cosmos DB throughput models

| Model | How it bills | Best fit | Cheap-looking choice that backfires |
| --- | --- | --- | --- |
| Manual provisioned throughput | Request units per second (RU/s) per hour, per region | Steady, predictable load | Provisioning for peak and running at a fraction of it all day |
| Autoscale | The highest RU/s reached in each hour, with a floor of a tenth of the configured maximum. In single-write-region accounts the rate is 1.5 times manual | Variable load, unknown load | A maximum set far too high: you pay the floor every hour. Steady high use, where manual is cheaper |
| Serverless | Request units consumed, plus storage | Small, intermittent or development workloads | Sustained traffic, where provisioned throughput costs less |

Across all models:

- **Regions multiply.** Provisioned throughput is billed in every region added to the account. Multi-region writes use a higher rate.
- **Availability zones.** Microsoft's pricing page applies a multiplier to manual single-write-region throughput when zones are enabled, and none for autoscale.
- **Storage** is billed per GB per region. Continuous backup with the longer retention tier is charged, and restores are always charged.
- **Commitments:** reserved capacity for 1 or 3 years, which autoscale consumes at 1.5 times, and SP-D.
- **The real lever is the data model.** A poor partition key, cross-partition queries and large items raise request unit cost per operation, and no pricing option fixes that. See [Databases and data stores](#/data-stores).

> [!CHANGED]
> Azure Cache for Redis is retiring in favor of Azure Managed Redis. Basic, Standard and Premium tiers retire on September 30, 2028. Enterprise and Enterprise Flash retire on March 31, 2027, and new Enterprise caches have been blocked since April 1, 2026. New customers cannot create Basic, Standard or Premium caches since April 1, 2026. Existing customers can until retirement. Sources: [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/retirement-faq), [What's new in Azure Cache for Redis](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/cache-whats-new).

## Storage

| Service | Meters that dominate | Top cost levers | Commitments | Cheap-looking choice that backfires |
| --- | --- | --- | --- | --- |
| Blob Storage | Capacity per GB by access tier (hot, cool, cold, archive, smart) and redundancy. Operations per 10,000. Retrieval per GB from cooler tiers. Early deletion charges. Geo-replication transfer | Lifecycle management, right redundancy, delete old versions and soft-deleted data, batch small files, smart tier for unknown access patterns | Reserved capacity for hot, cool and archive in large fixed units, 1 or 3 years | Archive for data that gets read: rehydration, retrieval and early deletion fees. Tiering millions of tiny objects. Geo-redundancy by default. Versioning and soft delete with no lifecycle rule |
| Azure Files | Provisioned v2: provisioned storage, IOPS and throughput, each set separately. Pay-as-you-go: used GB plus transactions, by tier. Snapshots. Azure File Sync has a per-server fee after the first | Provisioned v2 for new shares, size IOPS to need, prune snapshots, pick the tier by transaction rate | Reservations for some models and tiers only. Not for provisioned v2 or the transaction optimized tier | Pay-as-you-go cool tier under a chatty workload, where transactions cost more than the storage saved |
| Azure NetApp Files | Provisioned capacity pool size by service level (Standard, Premium, Ultra, Flexible), whether or not volumes use it. Cool access, replication and backup are separate | Right-size pools, Flexible service level to buy throughput separately from capacity, cool access for cold data | Reserved capacity for Standard, Premium and Ultra in large units. Not for Flexible | An oversized pool. Ultra bought for throughput that Flexible would provide. NetApp Files for ordinary file shares that Azure Files would serve |

- Minimum retention before early deletion charges stop: 30 days in cool, 90 in cold, 180 in archive.
- Archive is not supported on zone-redundant account types.
- Soft-deleted data is billed at the same rate as active data.
- Tier and redundancy choice is covered by the [storage tier and redundancy tree](#/tree/storage-tier-redundancy) and [Storage](#/storage).

## Monitoring and security

| Service | Meters that dominate | Top cost levers | Commitments | Cheap-looking choice that backfires |
| --- | --- | --- | --- | --- |
| Log Analytics (Azure Monitor Logs) | Ingestion per GB by table plan: Analytics, Basic, Auxiliary. Query charges per GB scanned on Basic and Auxiliary. Retention beyond the included period. Search jobs, restore and export | Collect less at the source, filter in data collection rules, move verbose tables to Basic or Auxiliary, set retention per table, consolidate workspaces to reach a commitment tier | Commitment tiers from 100 GB per day, which Microsoft says can save as much as 30 percent. Dedicated clusters need a commitment | A daily cap as the cost control: collection stops and alerts go blind. Analytics plan and long retention for everything. Basic plan on a table that alert rules need |
| Application Insights | Billed as ingestion into its Log Analytics workspace. Availability tests | Sampling, lower log level, drop noisy dependencies and health probes, per-environment settings | As Log Analytics | Turning sampling off. Logging request and response bodies. One workspace per app, each below any commitment tier |
| Microsoft Sentinel | Analytics tier ingestion per GB, combined with Log Analytics in one meter. Data lake tier: ingestion, processing, storage, and query per GB scanned. Some Microsoft sources are free to ingest | Send high-volume, low-value logs to the data lake tier, filter before ingestion, use the free sources, right retention | Commitment tiers from 100 GB per day. One-year pre-purchase plan for the analytics tier, final once bought | Every firewall and flow log into the analytics tier. Connecting all sources on day one without a volume estimate |
| Microsoft Defender for Cloud | Per plan and protected unit: servers per hour, containers per vCore, storage per account with transaction overage and malware scanning per GB, databases and App Service per instance, Key Vault per vault, Resource Manager per subscription, AI services by tokens. Foundational posture management is free. Defender CSPM bills per billable resource | Enable plans per resource type and environment, pick Servers Plan 1 or Plan 2 deliberately, cap malware scanning, exclude what does not need it | Pre-purchase plan, one year, which Microsoft says saves up to 22 percent. No cancel or exchange | Enabling every plan at management group level, including sandboxes. Malware scanning on a high-churn storage account without a cap |

- The interactive retention included with the Analytics plan is 31 days, or 90 days when Microsoft Sentinel or Application Insights is in use. Total retention can go up to 12 years.
- A data collection rule transformation that filters out more than half of incoming data is charged for the filtered amount above 50 percent, unless Sentinel is enabled on the workspace.
- A restore has a minimum billable size and duration, so do not use it for small lookups.
- Monitoring design is on [Operational excellence](#/operations). Security plan scope is a decision for the security owner. See [Security architecture](#/security).

> [!CHANGED]
> After March 31, 2027, Microsoft Sentinel is supported only in the Microsoft Defender portal, not the Azure portal. Its data lake tier became generally available in September 2025 and changes the cost model for long-retention security logs. Source: [Plan costs and understand Microsoft Sentinel pricing and billing](https://learn.microsoft.com/en-us/azure/sentinel/billing).

## Networking

| Service | Meters that dominate | Top cost levers | Cheap-looking choice that backfires |
| --- | --- | --- | --- |
| Azure Firewall | Deployment hour by SKU (Basic, Standard, Premium), plus per GB processed. A firewall policy is charged once it is associated with more than one firewall | Share one firewall per region through a hub, choose the SKU by features used, route heavy trusted flows around it, stop it in non-production | Premium everywhere for features nobody turned on. A firewall per spoke. Basic for a workload that outgrows its throughput |
| Azure Virtual WAN | Standard hub deployment hour, data processed per GB for traffic between virtual networks through the hub, scale units and connection units for VPN and ExpressRoute gateways, routing infrastructure units. A secured hub adds Azure Firewall meters | Number of hubs, scale units sized to real throughput, keep chatty workloads in one virtual network | A hub in every region for symmetry. Virtual WAN for a handful of networks that peering would connect. Scale units left at a migration peak |
| VPN Gateway | Gateway hours by SKU, extra tunnels and point-to-site connections beyond those included, egress | Right SKU, share gateways through the hub, remove unused gateways | Leaving a gateway from a finished migration. The Basic SKU for production |
| ExpressRoute | Circuit fee by bandwidth, SKU (Local, Standard, Premium) and data plan (metered or unlimited). Gateway hours by SKU or scale unit. Global Reach and ExpressRoute Direct are extra | Local SKU where the peering location serves your region, metered or unlimited by outbound volume, right bandwidth, gateway SKU | An unlimited plan on a lightly used circuit. A metered plan carrying backup and replication. Premium bought to reach one distant region |
| NAT Gateway | Resource hours plus per GB processed, on top of normal data transfer. The hourly fee applies even with nothing attached | Share across subnets, keep bulk traffic to Azure services on private or service endpoints | Sending large transfers to storage through NAT. A NAT gateway per subnet |
| Private endpoints (Private Link) | Per endpoint hour, plus per GB processed inbound and outbound | Count endpoints: per service, per sub-resource, per network, per environment. Share through a hub where the design allows | "Private endpoints for everything" in sandboxes. Forgetting that each storage sub-resource needs its own endpoint |
| Application Gateway v2 | Fixed hourly fee plus capacity units. A capacity unit is measured on compute, persistent connections and throughput, and the highest of the three is billed. WAF_v2 has higher rates | Host many sites on one gateway, set a sensible minimum instance count, autoscale | A gateway per application. A high minimum instance count, which reserves capacity units that bill unused. WAF at both the edge and the gateway without a reason |
| Azure Front Door (Standard, Premium) | Base fee per profile, requests, data transfer from edge to client, data transfer from edge to origin | Share profiles, raise the cache hit ratio, compress, choose Standard unless you need Premium features | Premium for a simple static site. A profile per application. A low cache hit ratio, so every request also pays the origin leg |
| Azure Load Balancer | Standard: rules per hour, with the first few included, plus data processed per GB | Consolidate rules and load balancers | Rarely a material cost. Check for forgotten public IP addresses |

- Data transfer charges, the hairpin path and the current position on inter-zone transfer are in [Cost optimization](#/cost-optimization).
- Reservations and savings plans do not apply to these network services. The levers are topology, SKU and traffic path.
- ExpressRoute metered plans charge outbound data per GB. Unlimited plans charge a higher fixed fee and nothing per GB. Local circuits include egress.
- Front Door Premium includes managed web application firewall rule sets and Private Link origins at no extra fee. Compressed responses are billed on compressed size.
- Topology and service choice: [Network topology](#/network-topology), [Hybrid connectivity](#/hybrid-connectivity), [Load balancing and application delivery](#/load-balancing), [Private connectivity to PaaS](#/private-connectivity).

> [!CHANGED]
> Several network retirements change what a bill of materials may contain.
>
> - **Application Gateway v1** retired on April 28, 2026.
> - **Basic Load Balancer** retired on September 30, 2025.
> - **Azure Front Door (classic)** retires on March 31, 2027, and **Azure CDN Standard from Microsoft (classic)** on September 30, 2027. Neither accepts new resources. Azure CDN from Edgio was retired on January 15, 2025.
> - **VPN Gateway** SKUs without availability zone support can no longer be created since November 1, 2025, and are scheduled for deprecation after September 2026. The Basic SKU is not retiring.
> - **Default outbound access:** virtual networks created with API versions released after March 31, 2026 default to private subnets, so new designs need an explicit outbound method such as a NAT gateway, with its cost.
> - **NAT Gateway StandardV2** is generally available and zone redundant, at the same price as Standard.
>
> Sources are listed at the end of the page.

## Integration and messaging

| Service | Meters that dominate | Top cost levers | Cheap-looking choice that backfires |
| --- | --- | --- | --- |
| Azure API Management | Unit hours by tier (Developer, Basic, Standard, Premium, Basic v2, Standard v2, Premium v2), or per call on Consumption. Basic v2 and Standard v2 include a request allowance, then bill overage. Self-hosted and workspace gateways are extra | Pick the lowest tier with the required networking, share one instance across teams with workspaces, scale units to measured load, cache responses | Premium (classic) bought only for virtual network support, when a v2 tier provides it. Developer tier in production. A Premium instance per environment |
| Azure Service Bus | Basic: per operation. Standard: a base charge plus operations. Premium: messaging unit hours, with no per-operation charge. Geo-replication bills the messaging units again per replica plus transfer | Share namespaces, right-size messaging units, batch, keep messages small | A Premium namespace per application and per environment. Starting on Standard when private endpoints are required, which forces Premium later |
| Azure Event Hubs | Basic and Standard: throughput unit hours plus ingress events. Premium: processing unit hours. Dedicated: capacity unit hours. Capture is extra on Standard | Right tier for throughput, batch events, review units after peaks | Auto-inflate, which raises throughput units and never lowers them. A Dedicated cluster for moderate load |
| Azure Event Grid | Basic: per operation, counting publishes, delivery attempts and advanced filter matches. Namespaces: throughput unit hours plus operations | Filter at the subscription, fix failing endpoints | A broken subscriber: every retry is a billed delivery attempt |
| Azure Logic Apps | Consumption: per trigger and action execution, with connector calls priced by connector class, plus any integration account. Standard: workflow service plan vCPU and memory hours whether or not workflows run, plus managed connector calls and storage transactions | Trigger frequency, fewer actions per run, put many workflows on one Standard plan | A polling trigger on a short interval: every poll is billed even when nothing fires. A Standard plan for one small workflow. A forgotten integration account |
| Azure Data Factory | Orchestration per thousand activity runs, data movement per data integration unit hour, pipeline and external activity hours, data flow vCore hours, Azure-SSIS runtime node hours | Fewer, larger activities, data flow cluster size and time to live, stop the SSIS runtime when idle, right integration runtime type | Many tiny activities, each rounded up to a minute. Data flows for simple copies. An SSIS runtime left running |

- Messages and events are metered in 64 KB units on Service Bus, Event Hubs and Event Grid, so large payloads count several times. Lock renewals on Service Bus count as operations.
- Data Factory offers a reservation for data flows only. Other services in this table have no reservation or savings plan.
- API Management feature placement by tier changes often. Use the [API Management tier tree](#/tree/api-management-tier) and [APIs, workflows and integration](#/integration). Messaging choice is on [Messaging and eventing](#/messaging).

## Analytics and AI

| Service | Meters that dominate | Top cost levers | Commitments | Cheap-looking choice that backfires |
| --- | --- | --- | --- | --- |
| Microsoft Fabric capacity | Capacity units of an F SKU, billed per second while the capacity runs. OneLake storage per GB, separately. Opt-in capacity overage at three times the pay-as-you-go rate | Right-size the SKU, pause when idle, schedule heavy jobs off-peak, separate capacities for noisy workloads | Capacity reservation, 1 or 3 years | A SKU sized on average load: smoothing spreads usage, then throttling rejects work. A reservation on a capacity that is paused every night. A small SKU where every report viewer then needs a paid Power BI license |
| Azure Databricks | Databricks units (DBUs) by workload type, plus the VMs for classic compute. Serverless compute bills through DBUs | Jobs compute for scheduled work, auto-termination, autoscaling clusters, Spot workers, right node types | Databricks commit units for DBUs (1 or 3 years, no cancel or exchange). RI and SP-C for the VMs | All-purpose compute for production jobs. Clusters with no auto-termination. Photon enabled where it does not speed the workload |
| Foundry IQ (Azure AI Search) | Dedicated: search units, which are replicas multiplied by partitions, per hour by tier. Serverless: compute units and indexed storage. Semantic ranker and agentic retrieval beyond free allowances. Enrichment and embedding calls are billed by the model service | Tier and partition count, replicas matched to query load and the service-level agreement, vector compression, serverless for intermittent use | None | A dedicated service cannot be paused: only deletion stops billing. Development services left running. Three replicas everywhere when read-only workloads need two for the service-level agreement |
| Foundry Models (including Azure OpenAI) | Standard deployments: input and output tokens, with cached input discounted. Batch: tokens at a lower rate. Provisioned: PTUs per hour whether used or not. Fine-tuned models: hosting hours | Smaller model where it suffices, shorter prompts and outputs, prompt caching, batch for deferred work, token limits per consumer | Provisioned throughput reservation, one month or one year | PTUs sized for peak with no spillover. A reservation bought before the deployment is sized. A fine-tuned deployment left idle. Agent loops with no step or token cap |

- Fabric bills pay-as-you-go capacity per second with a one-minute minimum. Pausing a capacity adds any outstanding smoothed usage to the bill.
- To view Power BI content with a free license, the capacity must be F64 or larger.
- Global Batch and Data Zone Batch are priced at 50 percent less than Global Standard, with a 24-hour target turnaround.
- Provisioned throughput reservations for Global, Data Zone and Regional deployments are not interchangeable.
- Platform choice and model capacity are on [Analytics platforms](#/analytics), [Models, deployment types and capacity](#/ai-models) and [RAG and knowledge retrieval](#/ai-rag).

> [!CHANGED]
> - **Azure AI Search was renamed Foundry IQ** in November 2026 and appears as "Foundry IQ (Azure AI Search)". Resource provider, endpoints and meter names are unchanged. Its Serverless pricing model became generally available at the same time, and a service cannot move between Serverless and Dedicated.
> - **Azure Databricks Standard tier is going away.** New workspaces must use Premium since April 1, 2026, and remaining Standard workspaces are upgraded automatically from October 1, 2026.
>
> Sources: [What's new in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/whats-new), [Azure Databricks Standard tier](https://learn.microsoft.com/en-us/azure/databricks/admin/account-settings/standard-tier).

## Protection and secrets

| Service | Meters that dominate | Top cost levers | Commitments | Cheap-looking choice that backfires |
| --- | --- | --- | --- | --- |
| Azure Backup | A protected instance fee by size band, plus backup storage consumed by redundancy and tier. Instant restore snapshots bill as disk snapshots. Archive tier has early deletion and retrieval charges | Retention policy, vault redundancy matched to the recovery plan, snapshot retention, archive for long retention | Reserved capacity for vault storage, 1 or 3 years | Geo-redundant vaults with cross-region restore for workloads that will never be restored in another region. Daily points kept for years with no stated requirement |
| Azure Site Recovery | Per protected instance, free for the first 31 days, plus replica disks, cache storage, recovery points and transfer. Compute bills only on failover | Protect only what cannot be redeployed, replica disk type, recovery point retention | None | Replicating stateless VMs that infrastructure as code could rebuild. Test failover VMs left running |
| Azure Key Vault | Operations per 10,000 transactions. On Premium, each key version protected by a hardware security module (HSM) per month. Certificate renewals | Cache secrets in the application, limit key versions, share vaults within a trust boundary | None | Reading a secret on every request: transaction cost and throttling |
| Azure Key Vault Managed HSM | An hourly fee per HSM pool, regardless of use | Number of pools | None | A pool per environment. A soft-deleted pool, which bills at the full rate until purged |

- Backup soft delete is free for 14 days by default and billed for retention beyond that.
- Site Recovery failover capacity is best effort unless you hold an on-demand capacity reservation.
- Recovery design is on [Backup and recovery](#/backup-recovery) and [Disaster recovery strategies](#/dr-strategies). Key choices are on [Data protection and key management](#/data-protection).

## Patterns that repeat across services

| Pattern | Where it appears | What to check |
| --- | --- | --- |
| Fixed fee that bills when idle | Firewall, gateways, Application Gateway, Front Door profile, API Management, Premium messaging, dedicated search, PTUs, Managed HSM, App Service plans | Count instances per environment. Ask what the bill is at zero traffic |
| Per-GB processing on the path | Firewall, NAT gateway, private endpoints, Virtual WAN hub, peering, load balancers | Trace the heavy flows hop by hop |
| High availability doubles the data tier | PostgreSQL and MySQL standby, Managed Redis, SQL zone redundancy add-on, Service Bus and Event Hubs geo-replication | Confirm the recovery target that needs it, per environment |
| Regions multiply | Cosmos DB throughput, storage replication, every fixed network fee | Count regions for each service, not just for compute |
| Consumption with no upper bound | Functions, Container Apps, Logic Apps, tokens, log ingestion, autoscale | Maximum instances, rate limits, token limits, budgets |
| Tier chosen for one feature | Private networking, zone redundancy, scale limits | Is there a newer tier or another design that provides it? |
| Cannot be paused | Dedicated search, API Management classic tiers, gateways, Managed HSM | Smaller tier or deletion in non-production |

## Ten checks for any bill of materials

1. **Every dominant meter is present.** For each service, the estimate has the meters in the tables above, not just the hourly rate.
2. **Zero-traffic cost is known.** Sum the fixed fees. Multiply by the number of environments.
3. **Data transfer and path processing are priced.** Egress, inter-region replication, peering, firewall, NAT gateway, private endpoints.
4. **Log volume is estimated per day and per table**, with a table plan and a retention period chosen for each.
5. **Each tier above the minimum has a reason.** A measured need, or a required feature with no cheaper source.
6. **Redundancy matches criticality, per environment.** Standbys, zones, regions and geo-redundant storage are justified by a recovery target.
7. **Non-production is sized and scheduled separately**, with dev/test pricing where the team qualifies.
8. **Licenses are accounted for.** Hybrid Benefit applied where entitled, license-included where not, Marketplace software listed.
9. **Commitments are planned after rightsizing**, with the instrument named: reservation, savings plan or service capacity commitment, and an owner for utilization.
10. **Consumption-billed components have an upper bound** and someone receives the budget and anomaly alerts.

> [!REVIEW]
> When the estimate looks too low, the missing cost is usually in one of four places: networking between components, logging and security tooling, non-production environments, or the standby half of a highly available data service. Ask about those first.

## Sources

Pricing and billing overviews:

- [Azure pricing calculator](https://azure.microsoft.com/en-us/pricing/calculator/)
- [What are Azure Reservations?](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/save-compute-costs-reservations)
- [What are savings plans?](https://learn.microsoft.com/en-us/azure/cost-management-billing/savings-plan/savings-plan-compute-overview)

Compute:

- [States and billing status of Azure Virtual Machines](https://learn.microsoft.com/en-us/azure/virtual-machines/states-billing)
- [Prepay for Azure virtual machines with Reserved VM Instances](https://learn.microsoft.com/en-us/azure/virtual-machines/prepay-reserved-vm-instances)
- [Understand Azure Disk Storage billing](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-understand-billing)
- [Reserved capacity for Azure Disk Storage](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-reserved-capacity)
- [Plan and manage costs for Azure App Service](https://learn.microsoft.com/en-us/azure/app-service/overview-manage-costs)
- [Reliability in Azure App Service](https://learn.microsoft.com/en-us/azure/reliability/reliability-app-service)
- [Azure Functions scale and hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale)
- [Azure Functions Flex Consumption plan hosting](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan)
- [Billing in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/billing)
- [Free, Standard and Premium pricing tiers for AKS cluster management](https://learn.microsoft.com/en-us/azure/aks/free-standard-pricing-tiers)
- [Azure Kubernetes Service pricing](https://azure.microsoft.com/en-us/pricing/details/kubernetes-service/)
- [AKS cost analysis](https://learn.microsoft.com/en-us/azure/aks/cost-analysis)

Databases, caching and storage:

- [Plan and manage costs for Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/cost-management)
- [Serverless compute tier for Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/serverless-tier-overview)
- [Hyperscale service tier](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale)
- [Elastic pools in Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/elastic-pool-overview)
- [Azure Hybrid Benefit for Azure SQL Database and SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/azure-hybrid-benefit)
- [Reliability in Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/reliability/reliability-azure-database-postgresql)
- [High availability in Azure Database for MySQL flexible server](https://learn.microsoft.com/en-us/azure/mysql/flexible-server/concepts-high-availability)
- [Plan and manage costs for Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/plan-manage-costs)
- [Provisioned throughput with autoscale in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/provision-throughput-autoscale)
- [Optimize multi-region cost in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/optimize-cost-regions)
- [Azure Cosmos DB pricing: autoscale provisioned throughput](https://azure.microsoft.com/en-us/pricing/details/cosmos-db/autoscale-provisioned/)
- [What is Azure Managed Redis?](https://learn.microsoft.com/en-us/azure/redis/overview)
- [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/retirement-faq)
- [Access tiers for blob data](https://learn.microsoft.com/en-us/azure/storage/blobs/access-tiers-overview)
- [Plan and manage costs for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/common/storage-plan-manage-costs)
- [Optimize costs for Blob Storage with reserved capacity](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-blob-reserved-capacity)
- [Understand Azure Files billing](https://learn.microsoft.com/en-us/azure/storage/files/understanding-billing)
- [Cost model for Azure NetApp Files](https://learn.microsoft.com/en-us/azure/azure-netapp-files/azure-netapp-files-cost-model)

Monitoring and security:

- [Azure Monitor Logs cost calculations and options](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/cost-logs)
- [Cost optimization in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/best-practices-cost)
- [Transformations in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/data-collection/data-collection-transformations)
- [Sampling in Azure Monitor Application Insights with OpenTelemetry](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-sampling)
- [Plan costs and understand Microsoft Sentinel pricing and billing](https://learn.microsoft.com/en-us/azure/sentinel/billing)
- [Microsoft Defender for Cloud pricing](https://azure.microsoft.com/en-us/pricing/details/defender-for-cloud/)

Networking:

- [Bandwidth pricing](https://azure.microsoft.com/en-us/pricing/details/bandwidth/)
- [Azure Firewall pricing](https://azure.microsoft.com/en-us/pricing/details/azure-firewall/)
- [Azure Firewall FAQ](https://learn.microsoft.com/en-us/azure/firewall/firewall-faq)
- [Virtual WAN pricing concepts](https://learn.microsoft.com/en-us/azure/virtual-wan/pricing-concepts)
- [VPN Gateway SKU consolidation and migration](https://learn.microsoft.com/en-us/azure/vpn-gateway/gateway-sku-consolidation)
- [Plan to manage costs for Azure ExpressRoute](https://learn.microsoft.com/en-us/azure/expressroute/plan-manage-cost)
- [Azure NAT Gateway SKUs](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-sku)
- [Default outbound access in Azure](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access)
- [Azure Private Link pricing](https://azure.microsoft.com/en-us/pricing/details/private-link/)
- [Understanding pricing for Application Gateway](https://learn.microsoft.com/en-us/azure/application-gateway/understanding-pricing)
- [Application Gateway v1 retirement](https://learn.microsoft.com/en-us/azure/application-gateway/v1-retirement)
- [Understand Azure Front Door billing](https://learn.microsoft.com/en-us/azure/frontdoor/billing)
- [Azure Front Door (classic) retirement FAQ](https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq)
- [Azure CDN classic retirement FAQ](https://learn.microsoft.com/en-us/azure/cdn/classic-cdn-retirement-faq)
- [Azure Load Balancer SKUs](https://learn.microsoft.com/en-us/azure/load-balancer/skus)

Integration, analytics and AI:

- [Feature-based comparison of the Azure API Management tiers](https://learn.microsoft.com/en-us/azure/api-management/api-management-features)
- [Azure API Management v2 tiers overview](https://learn.microsoft.com/en-us/azure/api-management/v2-service-tiers-overview)
- [Service Bus pricing](https://azure.microsoft.com/en-us/pricing/details/service-bus/)
- [Event Hubs pricing](https://azure.microsoft.com/en-us/pricing/details/event-hubs/)
- [Event Grid pricing](https://azure.microsoft.com/en-us/pricing/details/event-grid/)
- [Usage metering, billing and pricing for Azure Logic Apps](https://learn.microsoft.com/en-us/azure/logic-apps/logic-apps-pricing)
- [Plan to manage costs for Azure Data Factory](https://learn.microsoft.com/en-us/azure/data-factory/plan-manage-costs)
- [Microsoft Fabric concepts and licenses](https://learn.microsoft.com/en-us/fabric/enterprise/licenses)
- [Microsoft Fabric throttling policy](https://learn.microsoft.com/en-us/fabric/enterprise/throttling)
- [Optimize Azure Databricks costs with a pre-purchase](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/prepay-databricks-reserved-capacity)
- [Choose a pricing tier for Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/search-sku-tier)
- [Plan and manage costs of Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/search-sku-manage-costs)
- [Deployment types for Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types)
- [Provisioned throughput for Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/provisioned-throughput)
- [Microsoft Foundry provisioned throughput reservations](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/microsoft-foundry)

Protection and secrets:

- [Azure Backup pricing](https://azure.microsoft.com/en-us/pricing/details/backup/)
- [Azure Site Recovery pricing](https://azure.microsoft.com/en-us/pricing/details/site-recovery/)
- [Key Vault pricing](https://azure.microsoft.com/en-us/pricing/details/key-vault/)
- [Managed HSM soft delete and purge protection](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/soft-delete-overview)
