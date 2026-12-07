# Disaster recovery strategies

How to choose a disaster recovery (DR) strategy that meets a recovery time objective (RTO) and recovery point objective (RPO) at a cost the business accepts, and how to tell whether a proposed DR design will work when it is needed.

## Decide in this order

1. **Agree RTO and RPO per flow with the business.** See [Reliability fundamentals](#/reliability-fundamentals) and the [workload criticality tree](#/tree/workload-criticality).
2. **Decide what you are recovering from.** Zone loss, region loss, data corruption and ransomware need different answers. Region failover does nothing for corruption.
3. **Pick the cheapest rung on the ladder that meets the targets.** Each rung up buys recovery time with standing cost and operational complexity.
4. **Design the data tier first.** Stateless compute is easy to recover. Data sets the RPO and usually the RTO.
5. **Map every dependency** the recovered workload needs, including the shared ones other teams own.
6. **Prove it.** A strategy that has not been exercised end to end is a hypothesis.

## The strategy ladder

Microsoft uses several overlapping vocabularies. Its DR design guide names backup and restore, active-passive (cold standby), active-passive (warm standby) and active-active. Its failover concepts page lists cold, pilot light, warm and hot standbys. The App Service multi-region guidance uses active-active, active-passive and passive-cold, with RTO and RPO of "real-time or seconds", "minutes" and "hours". This page uses the fuller six-rung ladder that most architects know and maps it to those terms.

> [!NOTE]
> Watch the word "cold". In Microsoft's redundancy guidance a "cold spare" is a secondary scaled for full load with compute stopped. In common usage "cold standby" means nothing is deployed until needed. Ask which one a design means.

### At a glance

RTO and RPO bands are qualitative unless a Microsoft figure is cited in the text below. Cost multiples are indicative field experience, relative to the single-region run cost, not Microsoft figures. They vary widely with how much of the bill is data.

| Strategy | How recovery works | RTO band | RPO band | Indicative cost (× single region) | Operational complexity | Must be pre-provisioned | Where it usually fails |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Backup and restore | Restore data from geo-redundant backups, rebuild everything else | Many hours to days | Hours (backup interval plus geo-replication lag) | About 1.0 to 1.1 | Low day to day, high on the day | Backups stored in or replicated to another region, restore procedure | Restore time never measured. Nothing to restore into. Capacity or quota missing |
| Cold standby (redeploy from infrastructure as code) | Deploy the environment from code in the second region, restore or attach replicated data | Hours | Minutes to hours, depending on how data gets there | About 1.1 to 1.2 | Medium | Templates and pipelines that work without the primary region, replicated data or backups, quota, network landing zone, images and artifacts | Code drift. Pipeline depends on the failed region. Capacity not available. Secrets, certificates and DNS missed |
| Pilot light | Data is replicated continuously. Core services exist but compute is off or absent. Start and scale compute, then switch traffic | Tens of minutes to a few hours | Seconds to minutes (asynchronous replication lag) | About 1.2 to 1.5 | Medium | Live data replicas, network, identity, key vault, registry, minimal core, deployment automation | Compute scale-out is slow or has no capacity. Configuration drift in the dormant tier |
| Warm standby | A scaled-down but running copy takes a trickle of traffic or synthetic traffic. Scale out, promote data, switch traffic | Minutes to tens of minutes | Seconds to minutes | About 1.5 to 1.8 | Medium to high | Everything, at reduced scale | Scale-out lag under full load. Standby never proven at production volume |
| Hot standby (active-passive at full scale) | A full-size copy runs idle. Promote data, switch traffic | Minutes | Seconds to minutes, or zero with synchronous replication | About 2 | High | Everything, at full scale | Failover decision and data promotion are manual and slow. Standby drifts because it serves no real traffic |
| Active-active (single write region) | All regions serve traffic. Reads are local, writes go to one region. On failure, routing drops the region and the write role moves | Seconds for reads and stateless paths, minutes for writes | Seconds to minutes | 2 or more, with headroom in each region | High | Everything, with spare capacity to absorb a lost region | Write failover is the weak point. Session and cache assumptions |
| Active-active with multi-region write | Every region accepts writes. Routing drops the failed region | Near zero | Near zero for replicated data. Unreplicated writes in the lost region are at risk | 2 or more, plus application work | Very high | Everything, plus a conflict-tolerant data model | Conflict resolution loses business data. Consistency assumptions in code |

### Backup and restore

**How it works on Azure:** Azure Backup vaults with geo-redundant storage and cross-region restore, database geo-restore from geo-redundant backups, and storage accounts with geo-redundancy or copies in another region. Compute and configuration are rebuilt. Microsoft states that backup and restore "must be part of all recovery strategies", because it is the only protection against logical data loss.

- **Best fit:** Tier 3 administrative workloads, development and test, and as the last line of defense under every other strategy.
- **Avoid when:** the RTO is shorter than a day, or nobody has timed a full restore.
- **Published figures:** Azure Backup cross-region restore states a secondary-region RPO of up to 36 hours in the worst case for virtual machine backups. Azure SQL Managed Instance documents geo-restore at an RPO of 1 hour and RTO of 12 hours. Azure Database for PostgreSQL documents geo-restore RPO under 1 hour with a variable RTO. See [Backup and recovery](#/backup-recovery).
- **Typical failure points:** restore duration grows with data size and is often days for large estates. The target region lacks quota. The restore needs a key or secret that was only in the lost region.

### Cold standby and redeploy

**How it works on Azure:** Bicep or Terraform deploys the full environment to the second region on demand. Data arrives through geo-replicated backups, geo-redundant storage or a low-cost replica. For virtual machines, Azure Site Recovery fits here and at pilot light: disks replicate continuously, and target virtual machines do not exist until you fail over.

- **Best fit:** Tier 2 workloads with an RTO of hours, mostly stateless or with modest data, built by teams with reliable infrastructure as code.
- **Avoid when:** the estate is hand-built, or the RTO cannot absorb a failed deployment and a retry.
- **Pre-provision:** the network landing zone in the second region, quota, a container registry and artifact store reachable from there, key vaults with the secrets and certificates, DNS records with short time-to-live values, and a pipeline that runs without the primary region.
- **Typical failure points:** a regional outage is exactly when on-demand capacity is scarce. Template drift. A long tail of manual steps nobody wrote down.

### Pilot light

**How it works on Azure:** the data tier is live in the second region (an Azure SQL failover group secondary, a Cosmos DB read region, a PostgreSQL cross-region read replica, replicated storage). Compute is deployed but scaled to zero or minimal, or defined and not deployed. On failover you promote data, scale compute and switch routing.

- **Best fit:** Tier 2 and lower Tier 1 workloads where data loss must be small but tens of minutes of downtime are acceptable.
- **Avoid when:** scale-out from zero cannot meet the RTO, or the compute tier needs long warm-up (large caches, model loading).
- **Pre-provision:** data replicas sized to take production load after promotion, identity, secrets, registry, network and private endpoints, compute definitions and quota.
- **Typical failure points:** a secondary database on a smaller tier than the primary that cannot carry production load. A dormant application tier that has not been deployed for months.

### Warm standby

**How it works on Azure:** a complete, running, scaled-down copy. Global routing sends it health probes and optionally a small share of traffic. Microsoft describes it as a "minimally provisioned secondary environment that can scale quickly".

- **Best fit:** Tier 1 workloads with RTO in minutes to tens of minutes. This is the common answer for business-critical systems on a relational database.
- **Avoid when:** autoscale cannot reach full capacity inside the RTO, or the budget cannot carry a second environment.
- **Pre-provision:** everything. Size the standby so that minimum instances can carry enough load to stay up while autoscale catches up.
- **Typical failure points:** the first real failover is the first time the standby sees production volume. Autoscale limits, quotas and downstream throttles were never raised.

### Hot standby

**How it works on Azure:** a full-scale copy that takes no production traffic until failover. Data is replicated asynchronously, or synchronously where the service supports it.

- **Best fit:** Tier 1 workloads that need RTO in minutes but cannot run active-active, for example because the application assumes a single writer or licensing prevents it.
- **Avoid when:** the application can serve reads from both regions. If you are paying for full scale in two regions, active-active gets more value and continuously proves the second region.
- **Typical failure points:** it is the most expensive way to own an unproven environment. The standby drifts because nothing exercises it.

### Active-active

**How it works on Azure:** two or more regions serve production traffic behind Azure Front Door or Traffic Manager. With a single write region, the data tier has one writable primary and readable secondaries. With multi-region write, every region accepts writes (Azure Cosmos DB multiple write regions, Azure Managed Redis active geo-replication) and conflicts are resolved by policy.

Microsoft distinguishes two sizings: active-active at capacity (each region sized for its own share, so losing one means degraded service or fast scale-out) and active-active overprovisioned (each region can absorb the other's load).

- **Best fit:** Tier 0 and upper Tier 1. Workloads where a region loss must be a routine high availability event.
- **Avoid when:** the data model cannot tolerate asynchronous replication or conflicts, the team does not have full deployment automation and a health model, or the business case does not cover at least double the infrastructure.
- **Pre-provision:** everything, in every region, with headroom. Microsoft's sizing formula for N locations is peak instances × N ÷ (N − 1).
- **Typical failure points:** the write path. Reads fail over in seconds, but a single-write database still needs a promotion. Session state, caches and background jobs that quietly assume one region. See the mission-critical section in [Reliability fundamentals](#/reliability-fundamentals).

> [!TRADEOFF]
> Moving up the ladder converts recovery time into standing cost and permanent operational load. Hot standby and active-active cost about the same. The difference is that active-active forces you to solve multi-region data and deployment up front, and in return the second region is tested by real traffic every day.

## Reference topologies

Warm standby, active-passive:

```mermaid
flowchart TD
  users["Users"] --> gr["Global router: Front Door or Traffic Manager"]
  gr -->|"all traffic"| app1["Region A: app tier at full scale"]
  gr -.->|"health probes only"| app2["Region B: app tier scaled down"]
  app1 --> db1["Primary database"]
  app2 --> db2["Geo-secondary database"]
  db1 -->|"asynchronous replication"| db2
  app1 --> kv1["Key vault, registry, config A"]
  app2 --> kv2["Key vault, registry, config B"]
```

Active-active with a multi-region write data tier:

```mermaid
flowchart TD
  users["Users"] --> gr["Global router with health probes"]
  gr --> s1["Region A stamp: app tier"]
  gr --> s2["Region B stamp: app tier"]
  s1 --> d1["Data: write region A"]
  s2 --> d2["Data: write region B"]
  d1 -->|"replicates, conflict policy"| d2
  d2 -->|"replicates, conflict policy"| d1
  s1 --> o["Shared observability and deployment, outside both stamps"]
  s2 --> o
```

## Data is the hard part

### Synchronous or asynchronous

| | Synchronous | Asynchronous |
| --- | --- | --- |
| RPO | Can be zero | Greater than zero, equal to the replication lag at the moment of failure |
| Write latency | Every write waits for the remote copy | Unaffected |
| Availability coupling | Loss of the secondary can block writes | Primary carries on |
| Practical distance | Within a region (zones), or between close regions | Any distance |
| Where Azure uses it | Zone-redundant tiers, Service Bus and Event Hubs geo-replication in synchronous mode, Cosmos DB strong consistency | Most cross-region features: SQL failover groups, read replicas, geo-redundant storage, Cosmos DB with session consistency |

Microsoft's summary: synchronous replication "can support an RPO of zero" at the cost of performance, and with asynchronous replication "your RPO must be greater than zero". If the business requires zero data loss across regions, the options are narrow: a service with synchronous geo-replication, Cosmos DB with strong consistency (with enough regions that losing one does not stop writes), or an application pattern that records intent durably in two regions before acknowledging. All of them add write latency and reduce write availability.

### Published replication figures

| Service and feature | What Microsoft publishes |
| --- | --- |
| Azure SQL Database failover groups or active geo-replication | RTO typically less than 60 seconds, RPO equal to or greater than 0 |
| Azure SQL Database or Managed Instance zone redundancy | RTO typically less than 30 seconds, RPO 0 |
| Azure Cosmos DB, more than one region, session, consistent prefix or eventual consistency | RPO less than 15 minutes |
| Azure Cosmos DB, more than one region, strong consistency | RPO 0 |
| Azure Cosmos DB, single region | RPO less than 240 minutes (from backup) |
| Azure Database for PostgreSQL cross-region read replicas | RPO typically 30 seconds to 5 minutes, RTO in minutes |
| Geo-redundant storage | RPO typically less than 15 minutes, not guaranteed. Customer-managed failover typically completes within 60 minutes |
| Service Bus and Event Hubs geo-replication | Synchronous: RPO 0. Asynchronous: within the configured lag. Promotion typically about 5 to 10 minutes |

These are typical values under normal conditions, mostly not guarantees. The [service resiliency matrix](#/service-resiliency-matrix) has the conditions and links.

### Monitor replication lag

The RPO you get is the lag at the moment of failure, not the documented typical value. Alert on it:

- Azure SQL: replication lag from the geo-replication dynamic management view and metrics
- Storage: the Last Sync Time property
- Cosmos DB: the replication latency metric and, for bounded staleness, the configured bounds
- PostgreSQL and MySQL: replica lag metrics
- Service Bus and Event Hubs geo-replication: replication lag metrics, and the maximum lag setting, which throttles the primary when exceeded

A replica under-sized for the write rate, or a batch job that outpaces replication, can turn a five-second RPO into an hour.

### Failover groups and connection endpoints

A failover is not complete until clients connect to the new primary. Prefer features that give a stable endpoint:

- **Azure SQL failover groups** provide read-write and read-only listener names that follow the primary. Active geo-replication alone changes the server name on failover.
- **PostgreSQL virtual endpoints** do the same for cross-region read replicas. Microsoft strongly recommends them.
- **MySQL read replicas** have no promote-and-swap. Failover means stopping replication, which is irreversible, and repointing the application.
- **Service Bus and Event Hubs geo-replication** keep one namespace name across regions.
- **Storage account failover** keeps the account endpoints and updates DNS.

Check connection string handling, DNS time-to-live values, connection pool behavior and retry logic. Many failovers succeed at the data tier and fail in the application.

### Consistency after failover

- **Forced failover with asynchronous replication loses the unreplicated tail.** The business needs a plan for those transactions: reconcile from logs, accept the loss or replay from an upstream source.
- **Different stores fail over to different points in time.** The database, the blob store, the search index and the message queue will not be mutually consistent. Design for idempotent processing and reconciliation, not for a consistent global snapshot.
- **Messages in flight.** Metadata-only geo-disaster recovery for Service Bus and Event Hubs replicates entities, not messages. Messages left in the old primary are unavailable until that region returns.
- **Caches and search indexes** are usually rebuilt, not failed over. Include rebuild time in the RTO.

### Multi-region write and conflicts

Multi-region write removes write failover and replaces it with conflict handling.

- Cosmos DB defaults to last writer wins on the timestamp. A custom policy with a merge procedure is available for the API for NoSQL only and must be set at container creation. Strong consistency is not available with multiple write regions.
- Azure Managed Redis active geo-replication uses conflict-free replicated data types.
- Last writer wins silently discards one of two concurrent updates. That is fine for a shopping basket and not for an account balance.

Ask how the design avoids conflicts in the first place: partition writes by region or tenant, make operations commutative, or route each entity to a home region.

### Failback

Failback is a second migration, done while the business is watching. Microsoft's advice is to automate failover and manage failback as a controlled process, and to keep the failback strategy separate.

- After a forced failover, the old primary holds writes that never replicated. Decide whether to discard, merge or reconcile them.
- Some failovers remove redundancy. An unplanned storage account failover converts the account to locally redundant storage, and geo-redundancy must be re-enabled and re-synchronized. A promoted PostgreSQL or MySQL replica has no high availability until you add it.
- Site Recovery requires you to commit, then reprotect, before you can fail back. Reprotection usually takes hours.
- Returning a Cosmos DB region to service after a forced offline can take a long time.
- Plan for running in the secondary for days or weeks. It must be a production-grade environment, with its own backups and monitoring.

## Traffic routing for failover

Global routing decides how quickly users reach the surviving region.

- **Azure Front Door** fails over at the HTTP layer using health probes. No DNS time-to-live delay for end users.
- **Azure Traffic Manager** is DNS-based. Failover time is probe interval plus tolerated failures plus the record's time to live, plus whatever client resolvers cache.
- **Global load balancer tier** gives a static anycast address in front of regional public load balancers for non-HTTP traffic.
- **Private workloads** have no native private global load balancer. Failover is usually a DNS change, automated or manual.

Health probes must test a real dependency path. A probe that returns 200 from a static page will route users to a region whose database is down. A probe that checks every dependency will fail over for a blip in a non-critical one. See [Load balancing and application delivery](#/load-balancing) and the [load balancer selection tree](#/tree/load-balancer-selection).

## Stateless and stateful tiers

| Tier | DR approach | Reviewer check |
| --- | --- | --- |
| Stateless compute (web, API, functions, containers) | Deploy in both regions from the same pipeline, route globally | Is it really stateless? Local files, in-memory sessions, sticky sessions and local caches are state |
| Session and cache | Externalize to a distributed cache. Either accept loss on failover or geo-replicate | What happens to signed-in users and in-flight work on failover? |
| Relational data | Failover groups or read replicas, asynchronous | Promotion procedure, endpoint, secondary sizing, lag monitoring |
| Document and key-value data | Multi-region accounts | Consistency level against RPO, write region failover or multi-write conflicts |
| Messaging | Geo-replication for data and metadata, or accept message loss with metadata-only recovery | Are consumers idempotent? Where do checkpoints live? |
| Files and blobs | Geo-redundant storage with customer-managed failover, or object replication | Last Sync Time, redundancy after failover, features that block failover |
| Virtual machines with local state | Azure Site Recovery, or application-level replication | Churn limits, recovery plan order, capacity in the target |
| Search indexes, analytics stores, vector stores | Usually dual-write or rebuild | Rebuild time against the RTO |

## Map every dependency

A workload's DR is only as good as the shared services it depends on. For each one, ask what happens when the primary region is gone.

| Dependency | What goes wrong | What to look for |
| --- | --- | --- |
| Identity | Microsoft Entra ID is a global service, but federation to an on-premises identity provider, domain controllers in one region or a single Entra Connect server are regional or on-premises single points | Password hash synchronization enabled, domain controllers in both regions, managed identities, tested emergency access accounts |
| DNS | Public and private Azure DNS zones are global. Custom DNS servers, a DNS Private Resolver in one region and conditional forwarding through an on-premises server are not | Resolvers in each region, private zones linked to the DR virtual networks, no dependency on on-premises DNS for Azure-to-Azure resolution |
| Network hub | A single regional hub with the firewall, gateways and route tables takes every spoke with it, including spokes in other regions that route through it | A hub or Virtual WAN hub in each region, with firewall policy, gateways and routing in place. Non-overlapping address space |
| On-premises connectivity | One ExpressRoute circuit, one peering location or one on-premises firewall that all traffic hairpins through | Circuits in two peering locations, gateways in both regions, Azure-to-Azure traffic that does not transit on-premises |
| Key Vault | Replication to the paired region is Microsoft-managed, failover is at Microsoft's discretion and the vault is read-only afterwards. Nonpaired regions have no replication | A vault per region with secrets, keys and certificates deployed by pipeline, or an accepted dependency with a documented risk |
| Container registry and artifacts | Images cannot be pulled, so nothing scales or starts | Geo-replicated registry (Premium), or a registry per region. Note that the registry control plane stays in its home region |
| Continuous integration and delivery (CI/CD) | Pipelines, agents, state files and service connections live in or depend on the failed region | Self-hosted agents in both regions, Terraform state in geo-redundant storage, pipelines pre-created for the second region |
| Monitoring | The Log Analytics workspace, alert rules and dashboards are in the failed region | Workspace replication or a workspace per region, alert rules deployed to both, Service Health alerts |
| Certificates and public endpoints | Certificates bound in one region only, firewall allow lists at partners that only know the primary's addresses | Certificates available in both regions, partner allow lists that include DR addresses |
| Third parties | A payment provider, an API or a software as a service dependency with its own regional footprint | Their DR position, and whether your DR addresses are allowed to call them |

> [!WARNING]
> The most common DR failure in landing-zone estates is a workload that is correctly deployed in two regions but routes through a single regional hub, resolves names through one resolver or depends on an on-premises firewall. The application team cannot fix this. Check the platform's regional design before accepting a workload's DR claim. See [Network topology](#/network-topology), [Hybrid connectivity](#/hybrid-connectivity) and [DNS design](#/dns).

The Cloud Adoption Framework guidance is to design the platform landing zone for multiple regions, especially connectivity, identity and management: a hub in each region, DNS forwarders and private DNS links, domain controllers extended to the new region and multiple ExpressRoute peering locations.

## Capacity in the secondary region

On-demand capacity is not guaranteed, least of all during a regional outage when every other customer is failing over to the same place.

- **Quota is not capacity.** Microsoft states they are separate checks. Raise quota in the DR region in advance for every virtual machine family, and for platform as a service (PaaS) limits such as database cores and AI model throughput.
- **On-demand capacity reservations** reserve compute capacity in a region or zone, for any duration, billed at the virtual machine rate whether used or not. Microsoft states reserved instances "provide a billing discount only and don't guarantee capacity". Capacity reservations do not cover every series, and do not support Spot or dedicated hosts.
- **Azure Site Recovery** failover capacity is best effort unless you attach a capacity reservation group. Its RTO service-level agreement (SLA) credits apply only when the secondary region has sufficient capacity.
- **PaaS services** have no general capacity reservation. The only guarantee is to have the resource running: a warm or hot standby. A pilot light that needs a new App Service plan or a larger database tier at failover time is exposed.
- **Size and tier parity.** Check that the same SKUs, zones and features exist in the DR region.

If the RTO depends on scaling out during a regional event, the design has an unstated assumption. Either pre-provision, reserve, or record the risk.

## Who initiates failover

Many designs assume Microsoft will fail a service over. For most services, it will not, or will only do so after a long delay. Microsoft's position for storage and SQL is explicit: do not rely on Microsoft-managed failover.

| Service | Zone failure | Region failure |
| --- | --- | --- |
| App Service, Functions, Container Apps (zone-redundant) | Microsoft, automatic | Customer: deploy to two regions and route |
| Virtual machines | Customer | Customer, through Site Recovery or application replication |
| Azure SQL Database and Managed Instance | Microsoft, automatic | Customer-managed failover policy recommended. Microsoft-managed policy acts only after a grace period of at least one hour and is a forced failover |
| Azure Cosmos DB | Microsoft, automatic | Multi-write: no failover needed. Single-write: service-managed failover can take an hour or more, a customer-initiated forced failover is the recommended fast path, per-partition automatic failover where enabled |
| PostgreSQL and MySQL flexible server | Microsoft, automatic with zone-redundant high availability | Customer. Azure does not promote read replicas automatically |
| Azure Storage | Microsoft with zone-redundant storage | Customer-managed failover. Microsoft-managed failover only in extreme circumstances |
| Service Bus and Event Hubs | Microsoft, automatic | Customer only. Azure never triggers a promotion |
| Key Vault | Microsoft, automatic | Microsoft only, best effort, in paired regions. No customer trigger |
| Event Grid | Microsoft, automatic | Microsoft, metadata only, paired regions |
| API Management (multi-region, Premium classic) | Microsoft | Microsoft for gateway traffic. The management plane stays in the primary region |
| Container Registry (geo-replicated) | Microsoft, automatic | Microsoft, automatic for the data plane |
| Front Door, Traffic Manager, Azure DNS | Global services, Microsoft | Global services, Microsoft |

For every customer-initiated failover, the design needs a named decision maker, a trigger condition and a tested procedure.

## Zone-level DR or cross-region DR

Some designs propose recovery within a region instead of a second region.

- **Zone-redundant services** already handle zone loss as high availability. That is not DR, but for many Tier 2 workloads zone redundancy plus cross-region backup is the right total answer. Microsoft suggests starting there if you are unsure.
- **Site Recovery zone-to-zone** replicates virtual machines to another zone in the same region. Microsoft notes it suits regions with no in-jurisdiction pair and estates with complex networking, and warns that zones might be too close to protect against a region-wide natural disaster.
- **Residency-bound workloads** that cannot leave a region rely on zones, in-region redundancy and backup, with the residual region risk documented and accepted. Microsoft describes this as a valid pattern, including restoring after the region recovers.

Zone-level recovery does not cover a regional control plane incident, a region-wide network event or a metro-scale disaster. Say so in the risk record.

## DR in regions without a pair

Nonpaired regions change which features you can use, not whether DR is possible.

| Need | Paired-region feature | Alternative for any region |
| --- | --- | --- |
| Blob replication | Geo-redundant storage | Object replication to an account in a region you choose |
| File shares | Geo-redundant storage for standard shares | Azure File Sync to a second region, or Storage Mover copies |
| Backup vault copy | Geo-redundant vault with cross-region restore | Zone-redundant vault in region, plus separate protection in the second region where the workload supports it |
| Database geo-restore | Geo-redundant backup storage | Failover groups, geo-replication or read replicas, which work with any region |
| Key Vault | Microsoft-managed replication | A vault per region, populated by pipeline |
| Virtual machines | Site Recovery works between any two regions | Same |
| Event Grid metadata | Paired-region metadata recovery | Per-region topics with client-side failover |

Pick the second region for residency, latency to users and dependencies, service and SKU availability, and capacity. Then check each service in the workload against the [service resiliency matrix](#/service-resiliency-matrix).

## Runbooks, authority and testing

### The DR plan

Microsoft says every DR plan needs a runbook, a communication plan and an escalation path. A runbook that works has:

- the trigger criteria for declaring a disaster, in measurable terms
- who has authority to declare, with a deputy, and how to reach them out of hours
- ordered steps with owners: detect, assess, declare, notify, prepare the secondary, check data integrity, recover applications, switch traffic, validate, close
- validation checks for each step and for the whole flow
- the failback procedure as a separate document
- a copy that is readable when the primary region, the wiki and the identity provider are unavailable

Treat it like code: version it, review it and change it with the system.

### Automate the steps, not necessarily the decision

Automatic failover suits stateless tiers and health-probe routing. For stateful failover with possible data loss, most organizations want a human decision and an automated execution: one command or pipeline that promotes data, scales compute and switches routing. A failover made of forty manual portal steps will not meet an RTO of minutes.

> [!TIP]
> Set a decision deadline. If the RTO is one hour and failover takes twenty minutes, the decision must be made within forty minutes of detection. Write that into the runbook, otherwise the team will spend the RTO hoping the region recovers.

### Testing cadence

Microsoft's guidance gives ranges, not a rule: run a Site Recovery test failover for each application every quarter, review the DR plan about every six months, and its maturity model suggests a six-month interval for drills. It also says production drills are the only way to verify RTO and RPO in real conditions. Starting points by tier, to agree with the business:

| Tier | Component failover tests | Full failover and failback drill | Restore test |
| --- | --- | --- | --- |
| Tier 0 | Continuous or in every release, with fault injection | At least twice a year in production, or routinely through region rotation | Quarterly |
| Tier 1 | Quarterly | Twice a year, at least one in production | Quarterly |
| Tier 2 | Twice a year | Yearly | Twice a year |
| Tier 3 | Yearly | Restore test only | Yearly |

Record measured RTO and RPO from each drill against the targets. Test after significant architecture changes, not only by calendar.

## DR claims that fall apart in review

| Claim | Why it fails | Ask |
| --- | --- | --- |
| "We use geo-redundant storage, so we have DR" | Data is replicated, but nobody has started a failover, the secondary is not readable without the read-access option, and nothing else exists in the second region | Who triggers account failover, how long does it take and what reads the data afterwards? |
| "Microsoft fails it over to the paired region" | True for very few services, and then only at Microsoft's discretion after a long delay | Which service, and where does Microsoft document that? |
| "We will redeploy from infrastructure as code" | Never tested end to end, pipeline lives in the failed region, capacity is assumed | When did you last deploy to an empty region from scratch, and how long did it take? |
| "The database has a failover group" | The application tier, secrets, network path and DNS in the second region do not exist | Walk the request path in the second region, hop by hop |
| "RPO is zero" | Replication is asynchronous | Which replication mode, and what is the measured lag at peak? |
| "RTO is 15 minutes" | That is the data-tier failover time. Detection, decision, scaling, DNS and validation are not counted | Show the timed drill, from fault to users served |
| "It is zone-redundant, so region failure is covered" | Zones are in one region | What is the region-loss plan and the accepted risk? |
| "We back up, so ransomware is covered" | Backups are deletable by the same compromised identity, or never test-restored | Immutability, soft delete, separate authorization, last restore test |
| "The standby is ready" | It is two tiers smaller, months behind on configuration and has never taken load | When did it last serve production traffic? |
| "The DR region is the pair" | The pair lacks a required SKU, model, zone support or quota | Show the service availability and quota check |
| "Our workload is multi-region" | It routes through one hub, one firewall, one resolver or on-premises | Draw the network and DNS path with the primary region removed |
| "Site Recovery covers everything" | It replicates virtual machines, not PaaS services, and not past its churn limits | What protects each PaaS component? |

> [!REVIEW]
> Questions to ask about a DR design:
>
> - Which rung of the ladder is this, and does it match the agreed RTO and RPO for each flow?
> - Which disasters are in scope: zone, region, corruption, ransomware, loss of the identity or network platform?
> - For each data store: replication mode, measured lag, who initiates failover, how clients find the new primary, and what happens to unreplicated writes?
> - What exists in the second region today, and at what scale? What must be created or scaled at failover time, and what guarantees the capacity?
> - Which shared services does the recovered workload need (identity, DNS, hub, firewall, hybrid connectivity, key vault, registry, pipelines, monitoring), and are they available with the primary region gone?
> - Who decides to fail over, on what trigger, and by what deadline?
> - Is failover executed by automation? How many manual steps remain?
> - How do you fail back, and how long can you run in the secondary?
> - When was the last full drill, and what RTO and RPO did it measure?
> - What does the DR posture cost, and did the business accept that cost against the downtime it avoids?

## Decision tree

{{tree:dr-strategy}}

Related trees: [availability design](#/tree/availability-design), [backup strategy](#/tree/backup-strategy), [AI capacity and resilience](#/tree/ai-capacity-resilience).

## Sources

- [Architecture strategies for disaster recovery (RE:09)](https://learn.microsoft.com/en-us/azure/well-architected/reliability/disaster-recovery)
- [Develop a disaster recovery plan for multi-region deployments](https://learn.microsoft.com/en-us/azure/well-architected/design-guides/disaster-recovery)
- [Using availability zones and regions](https://learn.microsoft.com/en-us/azure/well-architected/design-guides/regions-availability-zones)
- [Architecture strategies for designing for redundancy](https://learn.microsoft.com/en-us/azure/well-architected/reliability/redundancy)
- [Failover and failback](https://learn.microsoft.com/en-us/azure/reliability/concept-failover-failback)
- [Redundancy, replication, and backup](https://learn.microsoft.com/en-us/azure/reliability/concept-redundancy-replication-backup)
- [What are business continuity, high availability, and disaster recovery?](https://learn.microsoft.com/en-us/azure/reliability/concept-business-continuity-high-availability-disaster-recovery)
- [Azure region pairs and nonpaired regions](https://learn.microsoft.com/en-us/azure/reliability/regions-paired)
- [Azure services that support multiple regions](https://learn.microsoft.com/en-us/azure/reliability/regions-multiregion-support)
- [Multiple-region architectures for Azure App Service disaster recovery](https://learn.microsoft.com/en-us/azure/architecture/web-apps/guides/multi-region-app-service/multi-region-app-service)
- [Cloud business continuity and disaster recovery: Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/business-continuity-high-availability-disaster-recover-hadr-overview)
- [Failover groups overview and best practices: Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db)
- [Consistency level choices: Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels)
- [Conflict resolution types and resolution policies in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/conflict-resolution-policies)
- [Reliability in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/reliability/reliability-cosmos-db)
- [Overview of business continuity in Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/en-us/azure/postgresql/backup-restore/concepts-business-continuity)
- [Azure storage disaster recovery planning and failover](https://learn.microsoft.com/en-us/azure/storage/common/storage-disaster-recovery-guidance)
- [Reliability in Azure Blob Storage](https://learn.microsoft.com/en-us/azure/reliability/reliability-storage-blob)
- [Azure Service Bus geo-replication](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-geo-replication)
- [Reliability in Azure Key Vault](https://learn.microsoft.com/en-us/azure/reliability/reliability-key-vault)
- [About Site Recovery](https://learn.microsoft.com/en-us/azure/site-recovery/site-recovery-overview)
- [Enable zone-to-zone disaster recovery for Azure virtual machines](https://learn.microsoft.com/en-us/azure/site-recovery/azure-to-azure-how-to-enable-zone-to-zone-disaster-recovery)
- [On-demand capacity reservation](https://learn.microsoft.com/en-us/azure/virtual-machines/capacity-reservation-overview)
- [Create and configure Recovery Services vaults (cross-region restore)](https://learn.microsoft.com/en-us/azure/backup/backup-create-recovery-services-vault)
- [Business continuity and disaster recovery for Azure landing zones](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-area/management-business-continuity-disaster-recovery)
- [Landing zone regions](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/considerations/regions)
