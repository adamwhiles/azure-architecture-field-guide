# Databases and data stores

This page helps you pick a data model, then a service, then a tier, and check that a proposed database design meets its recovery time objective (RTO), recovery point objective (RPO), scale and cost targets. It covers the relational, NoSQL, cache, search, vector and time series stores on Azure, with the head-to-head comparisons that come up most in reviews.

## The decision in one minute

Choose in this order. Most bad database decisions come from starting at step 3.

1. **Access pattern, then model.** List the queries and writes first: point reads, joins, aggregations, full-text, similarity, time-window scans. The model follows from them (relational, document, key-value, graph, time series, search, vector, object).
2. **Constraints that remove options.** Engine compatibility, licenses already owned, multi-region writes, strict consistency, data residency, team skills.
3. **Service.** Pick the most managed service that meets the constraints.
4. **Tier and configuration.** Size, high availability (HA) mode, zone redundancy, geo-replication, capacity mode.
5. **Add a second store only when access patterns clearly diverge.** Each extra store adds a backup regime, a failover runbook, a security surface and a consistency problem.

Use [Choose a data store](#/tree/data-store-selection) for steps 1 to 3 and [Choose a relational database](#/tree/relational-database) once you know the answer is relational.

> [!CHANGED]
> The data services have been renamed and retired heavily since 2023. The ones that most often appear in old diagrams:
> - **Azure Cosmos DB for MongoDB (vCore)** was renamed **Azure DocumentDB** on November 18, 2025 and is now a separate service.
> - **Azure Cosmos DB for PostgreSQL** is on a retirement path. New deployments are blocked. Use elastic clusters in Azure Database for PostgreSQL.
> - **Azure Database for PostgreSQL Single Server** retired March 28, 2025. **MySQL Single Server** retired in September 2024. **Azure Database for MariaDB** retired September 19, 2025.
> - **Azure Cache for Redis** is retiring: Enterprise tiers on March 31, 2027, Basic, Standard and Premium on September 30, 2028. The replacement is **Azure Managed Redis**.
> - **Azure HorizonDB**, a new PostgreSQL-compatible service with shared storage, became generally available in November 2026.
> - **SQL Managed Instance Next-gen General Purpose** became generally available in November 2025. **Hyperscale** is now Microsoft's default recommendation for new Azure SQL Database workloads.
> - **Azure Synapse Link for Azure Cosmos DB** is closed to new projects. Use Fabric mirroring.
> - **Azure AI Search** was renamed **Foundry IQ** in November 2026. Product docs show it as "Foundry IQ (Azure AI Search)". This page uses Azure AI Search.

## Data models and when each fits

| Model | Fits when | Poor fit when | Azure services |
| --- | --- | --- | --- |
| Relational | Multi-row transactions, joins, constraints, reporting on operational data | Write volume exceeds one primary and the schema cannot be sharded cleanly | Azure SQL Database, SQL Managed Instance, Azure Database for PostgreSQL, Azure HorizonDB, Azure Database for MySQL, SQL database in Fabric |
| Document | Aggregates read and written as a unit, evolving schema, JSON APIs | Many ad hoc joins across entity types | Azure Cosmos DB for NoSQL, Azure DocumentDB, Cosmos DB in Fabric |
| Key-value | Point lookups by key at very high rate, caching, sessions | Queries by value, range scans across keys | Azure Managed Redis, Azure Cosmos DB for NoSQL or Table, Azure Table storage |
| Column-family (wide column) | Write-heavy, sparse, wide rows with a known row key | Flexible querying, secondary indexes | Azure Managed Instance for Apache Cassandra, Azure Cosmos DB for Apache Cassandra |
| Graph | Variable-depth traversals are the main query (fraud rings, dependencies) | Relationships are shallow: a join is enough | SQL graph tables in Azure SQL, Azure Cosmos DB for Apache Gremlin, Graph in Microsoft Fabric |
| Time series | High-rate append of timestamped events, window queries, retention policies | Frequent updates to old rows, transactional lookups | Azure Data Explorer, Eventhouse in Fabric, TimescaleDB extension on PostgreSQL |
| Search | Full-text relevance, facets, fuzzy matching | Used as the system of record | Azure AI Search, full-text search in Azure SQL or PostgreSQL |
| Vector | Similarity search over embeddings for retrieval-augmented generation (RAG) or recommendations | Exact-match lookups | Azure AI Search, Cosmos DB for NoSQL, DocumentDB, PostgreSQL (pgvector, DiskANN), Azure SQL, Managed Redis |
| Object | Large binaries, lake files, backups | Record-level queries or partial updates | Azure Blob Storage, Azure Data Lake Storage. See [Storage](#/storage) |
| Analytical | Large historical scans and aggregation | Low-latency single-row operations | Microsoft Fabric, Azure Databricks. See [Analytics platforms](#/analytics) |

Many services are multimodel. Azure SQL and PostgreSQL both store JSON, graph and vectors. Choose the best-fit primary model and use the secondary capability only when it avoids running another service.

{{tree:data-store-selection}}

## At a glance

| Service | Model | Best fit | Scaling model | HA and DR built in | Pricing model | Operational burden | Key limits to check |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Azure SQL Database, General Purpose | Relational | Budget production and dev/test | Scale up. Serverless autoscale. Elastic pools | Local HA. Zone redundancy at extra charge. Geo-replication, failover groups | vCore or DTU. Serverless per vCore-second | Lowest | 4 TB. Remote storage latency |
| Azure SQL Database, Business Critical | Relational | Low-latency online transaction processing (OLTP), in-memory OLTP | Scale up. One free readable secondary | Four-node replica set. Zone redundancy at no extra cost | vCore. About 2.7 times General Purpose compute | Lowest | 4 TB |
| Azure SQL Database, Hyperscale | Relational | Default for new workloads. Large or fast-growing databases, read scale-out | Scale up fast. 0 to 4 HA replicas, named replicas, geo-replicas | Zone redundancy with at least one HA replica. Failover groups | vCore per replica plus allocated storage. Serverless available | Lowest | 128 TB. No in-memory OLTP. Limited route back to other tiers |
| Azure SQL Managed Instance | Relational | SQL Server migrations that need instance features | Scale up. Flexible memory and IOPS on Next-gen General Purpose | Local HA. Zone redundancy. One failover group per instance | vCore, storage, optional IOPS and memory | Low | 32 TB on Next-gen General Purpose. Slow management operations |
| SQL Server on Azure VMs | Relational | OS access, exact version, features outside the engine | You design it | You build it: availability groups or failover cluster instances | VM plus disks plus SQL license | High | VM and disk limits |
| Azure Database for PostgreSQL | Relational | Open-source default. Extensions, PostGIS, pgvector | Scale up, up to five read replicas, elastic clusters for sharding | Zone-redundant or same-zone standby. Geo read replicas | vCore, storage, backup. Standby doubles compute | Low | Connection limits. Network mode fixed at creation |
| Azure HorizonDB | Relational (PostgreSQL) | High-throughput PostgreSQL with many readers | One writer, up to 15 readers on shared storage | Zone-resilient storage by default. Replica-based HA | vCore and storage. See pricing page | Low | No cross-region readers, no built-in PgBouncer, limited regions |
| Azure Database for MySQL | Relational | MySQL applications, web content platforms | Scale up, up to 10 read replicas | Zone-redundant or local-redundant standby | vCore, storage, IOPS | Low | Zone-redundant HA only at creation |
| Oracle Database@Azure | Relational | Oracle workloads that cannot leave Oracle | Exadata, Autonomous, Base Database | Real Application Clusters (RAC), Data Guard | Azure Marketplace private offer | Shared with Oracle | Region and zone coverage |
| SQL database in Fabric | Relational | Operational data next to Fabric analytics | Autoscale up to 32 vCores | Zones automatic. No geo-replication | Fabric capacity units | Lowest | 4 TB. Microsoft Entra authentication only |
| Azure Cosmos DB for NoSQL | Document, key-value | Global, elastic, low-latency operational data | Horizontal by partition key | Zones, multi-region, optional multi-region writes | Request units (RUs) per second or serverless, plus storage | Low to run, high to design | 20 GB logical partition, 2 MB item |
| Azure DocumentDB | Document (MongoDB) | MongoDB applications and migrations | Scale up, then shard | Standby per shard. One cross-region replica cluster | vCore plus storage | Low | No multi-region writes |
| Azure Table storage | Key-value | Cheap, simple structured data | Automatic by partition key | Storage account redundancy | Capacity plus transactions | Lowest | 1 MB entity. Index on keys only |
| Azure Managed Instance for Apache Cassandra | Wide column | Real Apache Cassandra, hybrid rings | Add nodes | Multi-datacenter rings | VM-based | Medium | You own data model and repair behavior |
| Azure Managed Redis | In-memory key-value | Cache, session, rate limiting, vector cache | Scale up or out, clustered by default | Replication, zones by default, active geo-replication | Per instance by tier and size | Low | Private Link only. One database |
| Azure AI Search | Search, vector | Full-text, hybrid and vector retrieval over many sources | Replicas and partitions, or serverless | Zones with two or more replicas. Single region | Search units or serverless | Low | Not a system of record. No native geo-replication |
| Azure Data Explorer and Fabric Eventhouse | Time series, logs | Telemetry and log analytics with Kusto Query Language (KQL) | Scale out cluster or Fabric capacity | Zones. Follower databases. Single region | Cluster VMs plus markup, or Fabric capacity | Low to medium | Append-oriented. See [Analytics platforms](#/analytics) |

## Relational options

{{tree:relational-database}}

### Azure SQL Database

A fully managed single database or elastic pool on the SQL Server engine. The logical server is a management boundary and not an instance.

**Purchasing models.** Microsoft recommends the vCore model. The database transaction unit (DTU) model (Basic, Standard, Premium) bundles compute, memory and input/output (I/O) into one number. It still works for small databases, but it has no serverless, no Hyperscale, no Azure Hybrid Benefit and no reservation pricing. Conversion between the two is online.

**Service tiers (vCore).**

| | General Purpose | Business Critical | Hyperscale |
| --- | --- | --- | --- |
| Storage | Remote premium storage | Local solid-state drive (SSD) | Decoupled page servers with local SSD cache |
| Maximum size | 4 TB | 4 TB | 128 TB |
| Storage latency (Microsoft guidance) | 5 to 10 ms | 1 to 2 ms | 1 to 2 ms for cached data |
| Replicas | One compute replica, spare capacity for failover | Three secondaries, one readable at no charge | 0 to 4 HA replicas, up to 30 named replicas, up to 4 geo-replicas |
| In-memory OLTP | No | Yes | No |
| Zone redundancy | Yes, extra charge | Yes, no extra charge | Yes, needs at least one HA replica, set at creation |
| Serverless | Yes, with auto-pause | No | Yes. Auto-pause is in preview |
| Azure Hybrid Benefit | Yes | Yes | Not for new databases |

- **Best fit:** New cloud applications on the SQL Server engine. Software as a service (SaaS) with a database per tenant in elastic pools. Workloads that do not need instance-scoped features.
- **Avoid when:** The application uses cross-database queries, SQL Server Agent, common language runtime (CLR) assemblies, Service Broker or linked servers. Those need SQL Managed Instance.
- **Pros:** Fastest provisioning and scaling in the family. Built-in backups with point-in-time restore (PITR) for 1 to 35 days and long-term retention up to 10 years. Failover groups give a listener endpoint that does not change after failover. Native vector type and DiskANN vector indexes are generally available.
- **Cons and trade-offs:** No instance-level features. Business Critical costs about 2.7 times General Purpose for the same vCores because you pay for the replica set. Hyperscale bills each HA replica and named replica as compute.
- **Gotchas:** Hyperscale zone redundancy can only be set at creation and needs zone-redundant backup storage. Reverse migration from Hyperscale is only to General Purpose, only within 45 days, and only for databases that were migrated in, not created there. Serverless bills per second but a resumed database has a cold cache and a resume delay: do not use auto-pause behind latency-sensitive APIs. Microsoft-managed failover policy has a grace period of at least one hour: use the customer-managed policy and automate it. SQL Data Sync retires on September 30, 2027.
- **Cost model:** Provisioned compute billed per hour, serverless per vCore-second, storage and backup separately. Reservations and Azure Hybrid Benefit reduce provisioned vCore cost on General Purpose and Business Critical. A geo-secondary used only for disaster recovery (DR) can be designated a standby replica with no SQL license cost. A free offer exists for small databases with no service level agreement (SLA).
- **Reliability:** Microsoft's published targets: zone-redundant failover typically under 30 seconds with zero data loss, failover group or geo-replication failover typically under 60 seconds with RPO greater than or equal to zero because replication is asynchronous, and geo-restore from backups in minutes to hours. Business Critical with active geo-replication carries an SLA-backed RPO of 5 seconds and RTO of 30 seconds. See the [Service resiliency matrix](#/service-resiliency-matrix).

> [!TIP]
> Elastic pools fit many databases whose peaks do not coincide. Review the pool by its peak aggregate use, not the sum of database maximums. Hyperscale elastic pools are generally available but cannot contain named replicas, and a pool cannot be converted to or from Hyperscale.

### Azure SQL Managed Instance

A managed SQL Server instance injected into your virtual network. It exists to make SQL Server migrations work without rewriting.

- **Best fit:** Migrating SQL Server estates that use cross-database queries and transactions, SQL Server Agent, CLR, Service Broker, linked servers, Database Mail, native backup to URL or Windows authentication. Microsoft describes it as best for most migrations to the cloud.
- **Avoid when:** The workload is a new single-database application (Azure SQL Database is cheaper and faster to operate), or you need OS access (SQL Server on VMs), or you need a database larger than the tier limit.
- **Pros:** Near-complete engine compatibility. Private by default. The Managed Instance link replicates to and from SQL Server using distributed availability groups: one-way from SQL Server 2016 to 2019, and two-way with failback for SQL Server 2022 and 2025 when the instance uses the matching update policy. Instance pools pack small General Purpose instances onto shared compute.
- **Cons and trade-offs:** Management operations are slow compared with SQL Database. Microsoft states that most instance creations finish within 30 minutes, and zone-redundant creation and scaling can take much longer. A failover group covers all user databases on the instance and you get only one per instance.
- **Gotchas:** The update policy (SQL Server 2022, SQL Server 2025 or Always-up-to-date) is one-way. Always-up-to-date gives new features first, such as generally available DiskANN vector indexes, but an instance on it cannot replicate or fail back to SQL Server. Stop and start is General Purpose only and not available with zone redundancy or failover groups. Both instances in a failover group must share a DNS zone, and the first instance in a subnet fixes the DNS zone for that subnet: plan the secondary before you deploy it.
- **Cost model:** vCores plus storage. Next-gen General Purpose includes three IOPS per GB of reserved storage and lets you buy extra IOPS and memory separately. Zone redundancy is a paid add-on. Azure Hybrid Benefit and reservations apply. A license-free passive DR replica is available.
- **Reliability:** Local HA in every tier, zone redundancy in General Purpose, Next-gen General Purpose and Business Critical. Cross-region DR through a failover group with asynchronous replication.

| | General Purpose | Next-gen General Purpose | Business Critical |
| --- | --- | --- | --- |
| Storage | Remote page blobs | Azure Elastic SAN | Local SSD |
| Maximum storage | 16 TB | 32 TB | 4 TB standard-series, up to 16 TB premium-series |
| Databases per instance | 100 | 500 | 100 |
| In-memory OLTP, readable secondary | No | No | Yes |

> [!NOTE]
> Next-gen General Purpose is an upgrade of General Purpose at the same baseline price and is the sensible default for new General Purpose instances. Its zone redundancy depends on Elastic SAN zone-redundant storage, which is not in every region that supports zone-redundant instances.

### SQL Server on Azure Virtual Machines

SQL Server installed on a VM you manage, registered with the SQL IaaS Agent extension for automated backup, patching and license management.

- **Best fit:** You need OS access, a specific SQL Server version or build, SQL Server Reporting Services, Analysis Services or Integration Services on the same host, third-party agents, or a database beyond platform as a service (PaaS) size limits.
- **Avoid when:** A PaaS option meets the feature list. You take on patching, HA design, backup verification and capacity management.
- **Pros:** Full compatibility. Full control of storage layout and instance configuration.
- **Cons and trade-offs:** HA is your design: Always On availability groups across zones or regions, or failover cluster instances on Azure shared disks or premium file shares. Every design decision the platform makes for you in PaaS becomes a review item.
- **Gotchas:** Storage is the usual performance failure. Microsoft's guidance: Premium SSD v2 on memory-optimized VM sizes for price-performance, Ultra Disk or Premium SSD v2 for very high IOPS, read-only host caching for data files and none for log files (where the disk type supports caching), tempdb on the local disk. Check the VM's uncached IOPS and throughput caps before sizing disks.
- **Cost model:** VM, disks and SQL Server license (pay-as-you-go or Azure Hybrid Benefit). Passive DR replicas can be license-free under the conditions in the HADR documentation.
- **Reliability:** Depends on what you build. The VM SLA depends on zones or availability sets, not on SQL Server.

### Azure Database for PostgreSQL

The managed community PostgreSQL service. The resource is a flexible server. Single Server is retired.

- **Best fit:** New relational workloads without a SQL Server constraint. Applications that need PostgreSQL extensions (PostGIS, pgvector, pg_diskann, TimescaleDB). Oracle migrations. Sharded multi-tenant SaaS on elastic clusters.
- **Avoid when:** The team and tooling are SQL Server throughout, or you need a readable synchronous standby (the HA standby cannot serve reads).
- **Pros:** Zone-redundant HA with synchronous commit to a standby in another zone. Up to five asynchronous read replicas in the same or other regions, with virtual endpoints so applications keep the same connection string after promotion. In-place major version upgrade. Built-in PgBouncer connection pooling. Microsoft Entra authentication. Elastic clusters (managed Citus) for horizontal sharding, generally available since November 2025.
- **Cons and trade-offs:** HA doubles compute cost because the standby is a full server. Read replicas are never promoted automatically. Storage only scales up.
- **Gotchas:** Network mode is fixed at creation: private access through virtual network integration, or public access with optional private endpoints. You cannot move between them. HA and read replicas are not available on the Burstable tier, and neither is built-in PgBouncer. Default `max_connections` scales with memory and caps at 5,000: use PgBouncer in transaction mode instead of raising it. Elastic clusters do not support virtual network injection, major version upgrades or scale-in, and support a single read replica. Geo-redundant backup must be chosen at creation.
- **Cost model:** vCores by tier (Burstable, General Purpose, Memory Optimized), storage, backup beyond the included amount. Stop and start saves compute for non-production servers. Reservations apply to compute.
- **Reliability:** Microsoft's published figures: 99.99 percent SLA with zone-redundant HA, 99.95 percent with same-zone HA, 99.9 percent without HA. Zone-redundant failover typically completes in 60 to 120 seconds with zero data loss expected. Forced promotion of a read replica typically takes 1 to 3 minutes and can lose unreplicated transactions.

> [!NOTE]
> Storage options are Premium SSD (up to 32 TiB) and Premium SSD v2 (up to 64 TiB with higher IOPS). Premium SSD v2 supports HA, geo-replicas and major version upgrade, but there is no online migration from Premium SSD and storage autogrow for it is in preview. Check the storage page before committing.

### Azure HorizonDB

A PostgreSQL-compatible service with compute separated from a shared, log-based storage layer. Generally available since November 2026. It is Microsoft's counterpart to Amazon Aurora PostgreSQL.

- **Best fit:** High-throughput PostgreSQL workloads that need many read replicas without replication lag from separate storage copies, fast failover and storage that grows without sizing. AI applications that want DiskANN vector indexes at scale.
- **Avoid when:** You need cross-region read replicas, virtual network injection, built-in PgBouncer, in-place major version upgrade, custom maintenance windows or long-term backup retention. None of these is available at the time of writing. Avoid it when your region is not on its region list.
- **Pros:** One writer and up to 15 reader nodes share one copy of the data. Storage is zone-resilient by default and grows automatically with no size or IOPS to choose. Zero data loss failover within the cluster.
- **Cons and trade-offs:** New service with a short operating history and a smaller feature set than flexible server. Fewer regions. Field experience: treat the first year of any new database engine as early adoption and require a tested exit path.
- **Gotchas:** HA needs at least two nodes. Private connectivity is by Private Link only. Backup retention is 1 to 35 days.
- **Cost model:** Compute per node plus consumed storage. Check the pricing page: the model differs from flexible server.
- **Reliability:** Zone-redundant HA mode places nodes in different zones. Cross-region DR relies on geo-redundant backup, not replicas. Microsoft's launch announcement cites scale up to 192 vCores and 128 TB. The product documentation does not state an SLA figure: read the SLA page.

### Azure Database for MySQL

The managed community MySQL service (flexible server).

- **Best fit:** Applications built for MySQL: content management systems, e-commerce platforms, existing MySQL and MariaDB estates.
- **Avoid when:** Starting a new build with no MySQL dependency. PostgreSQL has the broader feature set and extension ecosystem on Azure.
- **Pros:** Zone-redundant or local-redundant HA, up to 10 read replicas including cross-region, autoscale IOPS, accelerated logs for write-heavy workloads.
- **Cons and trade-offs:** No automatic failover to read replicas. HA standby is not readable. Microsoft notes a latency increase of 5 to 10 percent with zone-redundant HA because of synchronous replication across zones.
- **Gotchas:** Zone-redundant HA can only be chosen when the server is created. Version 5.7 is past standard support and version 8.0 standard support ends January 31, 2027: plan upgrades to 8.4. HA and replicas are not available on Burstable.
- **Cost model:** vCores by tier (Burstable, General Purpose, Memory-Optimized), storage, IOPS and backup.
- **Reliability:** Failover typically 60 to 120 seconds. Geo-redundant backup is set at creation.

### Oracle Database@Azure

Oracle database services running on Oracle Cloud Infrastructure (OCI) hardware inside Azure datacenters, operated by Oracle and bought through Azure. Learn now titles it Oracle AI Database@Azure.

- **Best fit:** Oracle workloads that depend on RAC, Exadata performance or Oracle-specific features, where the applications are moving to Azure and need low-latency access to the database.
- **Avoid when:** The database can move to PostgreSQL or Azure SQL within the project's time and budget. Avoid when the target region or zone pair is not on the availability list.
- **Pros:** Services include Exadata Database Service on Dedicated Infrastructure, Autonomous Database, Exadata Database Service on Exascale Infrastructure and Base Database Service. Billing goes through Azure and counts toward a Microsoft Azure Consumption Commitment. Existing Oracle licenses can be brought.
- **Cons and trade-offs:** Two operating models: Azure for networking and identity integration, an OCI tenancy for database administration. Support and SLA come from Oracle.
- **Gotchas:** It needs a delegated subnet, one per virtual network, and IPv4. Network security groups, global peering and private endpoints depend on advanced network features being available in the region. Azure credits cannot be used.
- **Cost model:** A private offer through Azure Marketplace. Infrastructure plus license, or bring your own license.
- **Reliability:** RAC for node failure. Data Guard across zones or regions for DR, using Oracle's managed backup and Data Guard tooling. Region coverage is either two zones in the region or one zone with a paired DR region.

### SQL database in Microsoft Fabric

A database on the Azure SQL Database engine, created and billed inside a Fabric workspace, with automatic mirroring of its data to OneLake.

- **Best fit:** Operational applications whose data must be available for analytics in Fabric with no pipeline. Small and medium applications built by teams already working in Fabric.
- **Avoid when:** You need cross-region DR with a defined RTO, virtual network injection, SQL authentication, change data capture (CDC), or control over compute size and HA configuration.
- **Pros:** Autoscaling compute with automatic pause. Data lands in OneLake in Delta format with no action. Zone redundancy is automatic where available.
- **Cons and trade-offs:** No geo-replication, failover groups, geo-restore or long-term retention. Limits at the time of writing: up to 32 vCores and 4 TB. Microsoft Entra authentication only.
- **Gotchas:** It consumes Fabric capacity units. A busy database can throttle analytics in the same capacity and the reverse. Restore is only into the same workspace. Workspace-level private links are in preview for this item.
- **Cost model:** Fabric capacity units for compute, billed storage for data and backups.
- **Reliability:** PITR for 7 days by default, up to 35 days. Single region.

## NoSQL options

### Azure Cosmos DB

A distributed database with horizontal partitioning, tunable consistency and optional multi-region writes. The design work is in the partition key and the capacity mode. The API is the first choice and cannot be changed later.

| API | Status and guidance |
| --- | --- |
| NoSQL | The native API and the default for new work. New features land here first, and some (per-partition automatic failover, global secondary indexes, Fabric mirroring) are NoSQL only |
| MongoDB (RU) | Supported. For new MongoDB-compatible work Microsoft directs you to Azure DocumentDB first. Use the RU-based API when you need Cosmos DB's elastic scale-out and multi-region writes with MongoDB drivers |
| Apache Cassandra | Supported. Not Apache Cassandra underneath. For real Cassandra, use Azure Managed Instance for Apache Cassandra |
| Apache Gremlin | Supported. Microsoft's docs also point to Graph in Microsoft Fabric |
| Table | Supported. An upgrade path for Azure Table storage applications |
| PostgreSQL | On a retirement path. New deployments are blocked. Use elastic clusters in Azure Database for PostgreSQL |

- **Best fit:** Operational workloads that need single-digit-millisecond point reads and writes at any scale, elastic throughput, multi-region distribution, or an always-on write path. Session stores, catalogs, device state, chat history and agent memory for AI applications.
- **Avoid when:** The access pattern is ad hoc joins and aggregates across entity types, the data is small and relational, or the team has no time to design and test a partition strategy.
- **Pros:** Availability zones, multi-region replication and multi-region writes are configuration, not architecture. Change feed for event-driven processing. Vector search (DiskANN), full-text search and hybrid search in the NoSQL API. Continuous backup with PITR. Microsoft Entra role-based access control (RBAC) on the data plane, with the option to disable keys.
- **Cons and trade-offs:** You pay for provisioned throughput whether or not you use it. Cross-partition queries cost more and get slower as the container grows. Transactions are scoped to one logical partition.
- **Gotchas:** See the partition key and capacity sections below. Serverless accounts are single region. Strong consistency is not available with multi-region writes.
- **Cost model:** RU per second (provisioned or autoscale) or RUs consumed (serverless), plus storage, plus backup options. Every added region multiplies provisioned throughput cost. Reserved capacity discounts provisioned throughput.
- **Reliability:** Microsoft's documentation states a 99.99 percent availability SLA for single-region accounts and 99.999 percent read availability for multi-region accounts, with up to 99.999 percent for multi-region write accounts or accounts using per-partition automatic failover. Confirm against the SLA page.

#### Partition key: the make-or-break decision

- A logical partition (all items with one partition key value) is limited to 20 GB. A physical partition serves up to 10,000 RU per second and 50 GB. Throughput is divided evenly across physical partitions, so one hot key throttles while the container looks under-used.
- You cannot change a partition key in place. The supported route copies data to a new container.
- Choose a key that appears in the filter of most queries, has high cardinality, and spreads both storage and request volume. Hierarchical partition keys (up to three levels) fit multi-tenant data: tenant, then a sub-key, so one large tenant can exceed 20 GB.
- Model for the queries. Embed data that is read together. Use the change feed or global secondary indexes (read-only containers kept in sync, eventually consistent, with a different partition key) for a second access pattern.

> [!REVIEW]
> For any Cosmos DB design, ask for the list of the top five queries with their filters, the partition key, the expected largest logical partition in two years, and the expected RU per second per physical partition at peak. If the team cannot produce these, the design is not ready.

#### Capacity modes

| Mode | How it bills | Fits | Watch |
| --- | --- | --- | --- |
| Provisioned (manual) | Fixed RU per second per hour | Steady, predictable load. Combine with reserved capacity | Paying for peak all day |
| Autoscale | Scales between 10 percent and 100 percent of the maximum. Billed per hour for the highest RU per second reached | Variable or unpredictable load | Costs more per RU than manual. Microsoft's guide: it saves money when you would use the maximum in 66 percent of hours or fewer |
| Serverless | RUs consumed | Dev/test, intermittent and low-volume workloads | Single region only. Throughput ceiling of 5,000 RU per second per physical partition. No latency SLA, only objectives |

Burst capacity lets a physical partition use up to five minutes of accumulated idle throughput. Throughput buckets cap how much of a container's throughput one workload can use. Both help with noisy neighbors inside a container. Neither replaces sizing.

#### Consistency and multi-region behavior

| Level | What you get | What it costs |
| --- | --- | --- |
| Strong | Reads always see the latest committed write | Read RU cost doubles. Multi-region write latency is twice the round trip between the two farthest regions plus 10 ms. Not available with multi-region writes. RPO 0 across regions |
| Bounded staleness | Reads lag by at most K versions or T time | Read RU cost doubles. Microsoft calls it an anti-pattern with multi-region writes |
| Session (default) | Read your own writes within a session | Baseline cost. The application must carry the session token across instances |
| Consistent prefix | No out-of-order reads | Baseline cost |
| Eventual | No ordering guarantee | Baseline cost |

Microsoft's stated RPO: under 240 minutes for a single-region account (restore from backup), under 15 minutes for multi-region accounts on session, consistent prefix or eventual, and zero for strong.

Multi-region writes remove the write failover step, but every conflict needs a policy: last writer wins (the default) or a custom merge procedure. Service-managed failover for single-write accounts can take an hour or more. Per-partition automatic failover recovers typically within three minutes but is NoSQL only, needs recent SDK versions and belongs to the Business Critical service tier.

> [!TRADEOFF]
> Strong consistency across regions buys RPO zero and costs write latency and double read RUs. Session consistency with multi-region writes buys an always-on write path and costs conflict handling. You cannot have both strong consistency and multi-region writes.

### Azure DocumentDB

A MongoDB-compatible document database on a vCore cluster model, built on the open-source DocumentDB engine (PostgreSQL-based). Formerly Azure Cosmos DB for MongoDB (vCore).

- **Best fit:** Existing MongoDB applications and teams. Workloads that use the MongoDB query language, aggregation pipelines and tooling. Document workloads where a familiar scale-up model is preferred over request units.
- **Avoid when:** You need multi-region writes, instant elastic throughput or the highest availability SLA. That is Cosmos DB.
- **Pros:** High MongoDB compatibility. Predictable vCore pricing. Vector indexes including DiskANN. Online sharding when a single node is not enough. Backups included.
- **Cons and trade-offs:** One read-only replica cluster in one other region, asynchronous. Scale-up first, so headroom is bought in steps. Storage cannot be reduced.
- **Gotchas:** HA is optional per cluster: without it there is no standby. Choose the zone-redundant preferred mode. Burstable tiers are for development.
- **Cost model:** vCores plus storage per node, doubled by HA. Reserved capacity available.
- **Reliability:** Synchronous standby per shard with zero data loss failover. Cross-region promotion is forced, graceful or service-managed. Microsoft's pages give 99.99 percent with HA and 99.995 percent with HA plus a replica cluster: confirm on the SLA page.

### Azure Table storage

A schemaless key-attribute store inside a storage account.

- **Best fit:** Simple, large, cheap structured data read by partition key and row key: logs, device registries, lookup tables. Cost matters more than latency.
- **Avoid when:** You need secondary indexes, latency guarantees, global distribution or throughput beyond a storage account's limits.
- **Pros:** Very low cost. No capacity planning. Storage account redundancy options.
- **Cons and trade-offs:** Index on partition key and row key only. No upper bound on latency. Entity limit 1 MB.
- **Gotchas:** Queries on any other property scan. Shared key is the common access path in old code: move to Microsoft Entra authorization.
- **Cost model:** Stored capacity plus transactions.
- **Reliability:** Follows the storage account: locally redundant, zone-redundant or geo-redundant storage. See [Storage](#/storage).

### Azure Managed Instance for Apache Cassandra

Managed open-source Apache Cassandra clusters, with the option to join on-premises or other-cloud datacenters into one ring.

- **Best fit:** Existing Cassandra workloads that need real Cassandra behavior, configuration control, or a hybrid ring for migration.
- **Avoid when:** The team does not already run Cassandra. For a new wide-column workload, Cosmos DB for NoSQL is easier to operate.
- **Pros:** Real Cassandra, patched and repaired by the service. Hybrid and multi-region rings.
- **Cons and trade-offs:** You still own data modeling, consistency levels per query and capacity planning by node.
- **Gotchas:** Datacenters deploy as virtual machine scale sets into your virtual network: check the networking prerequisites and the supported Cassandra versions (up to 5.0 at the time of writing).
- **Cost model:** VM-based: nodes and disks.
- **Reliability:** Cassandra's own replication across racks (zones) and datacenters (regions). Your replication factor and consistency level set the RPO.

### Cosmos DB in Microsoft Fabric

The Cosmos DB for NoSQL engine offered as a Fabric item, billed through Fabric capacity, with data automatically available in OneLake. Autoscale only, with a lower default throughput ceiling, no Private Link and no customer-managed keys at the time of writing. Use it for analytics-adjacent applications inside Fabric. Use Azure Cosmos DB for mission-critical operational workloads.

## Caching: Azure Managed Redis

Azure Managed Redis is the current Redis service, built on Redis Enterprise. Azure Cache for Redis is retiring: Enterprise and Enterprise Flash on March 31, 2027, and Basic, Standard and Premium on September 30, 2028. New Azure Cache for Redis instances are already blocked for new customers.

| Azure Managed Redis tier | Memory to vCPU | Use |
| --- | --- | --- |
| Memory Optimized | 8 to 1 | Large datasets with modest throughput. Dev/test |
| Balanced | 4 to 1 | Default starting point |
| Compute Optimized | 2 to 1 | Highest throughput |
| Flash Optimized | Memory plus NVMe | Very large datasets where lower performance is acceptable. No search, time series or geo-replication |

Microsoft gives no one-to-one SKU mapping from the old tiers. Match on memory, then choose Balanced unless you know otherwise, and allow for about 20 percent of memory reserved by the service.

Migration differences that break applications: the hostname and port change (port 10000), clustering is on by default with a choice of cluster policy, there is one database only (database 0), virtual network injection and IP firewall rules are not supported (use Private Link), and running without high availability removes the SLA. Active geo-replication is available on the in-memory tiers.

A cache is not a system of record. Design for a cold cache after failover. See [Performance efficiency](#/performance) and [Choose a caching strategy](#/tree/caching-strategy).

## Search and vector stores

**Azure AI Search as a store.** It holds indexes (inverted indexes for text, vector indexes for embeddings), not source data. Microsoft states it is not designed as a primary data store and has no self-service backup and restore. It is a single-region service with no automatic index replication: multi-region means two services, two indexing paths and a global router. You need two replicas for a read SLA and three for a read-write SLA.

**Where to put vectors.** Microsoft's vector search guide compares six services.

| Service | Index types | Choose when |
| --- | --- | --- |
| Azure AI Search | HNSW, exhaustive KNN. Built-in hybrid search and reranking | Content from many sources, relevance tuning, document cracking and chunking pipelines |
| Azure Cosmos DB for NoSQL | DiskANN, quantized flat, flat | Vectors live with operational documents and change often |
| Azure DocumentDB | DiskANN, HNSW, IVF | MongoDB applications adding similarity search |
| Azure Database for PostgreSQL | pgvector (HNSW, IVFFlat), pg_diskann | Relational data plus vectors in one transaction. Filtered search with SQL |
| Azure SQL Database | DiskANN | SQL Server applications adding similarity search |
| Azure Managed Redis | HNSW, flat | Semantic cache and low-latency lookups on a small corpus |

The rule in Microsoft's guide: if vectors change frequently and must be searchable in near real time alongside the operational data, keep them in the database. If you need one managed index over content from several sources, use Azure AI Search. See [RAG and knowledge retrieval](#/ai-rag) and [Choose a vector store](#/tree/ai-vector-store).

## Time series and telemetry

Use Azure Data Explorer or Eventhouse in Microsoft Fabric for high-rate append-only telemetry, logs and time series queried with KQL. Both use the same engine. Choose Azure Data Explorer for PaaS-level control of cluster size, networking and cost. Choose Eventhouse for a SaaS experience integrated with OneLake and Fabric capacity. For time series that must join transactional data in the same database, the TimescaleDB extension on Azure Database for PostgreSQL is an option. Azure Time Series Insights is retired. Details are in [Analytics platforms](#/analytics).

## Cross-cutting design decisions

### Consistency in practical terms

The CAP theorem says a distributed store cannot keep both consistency and availability during a network partition. PACELC adds the part that matters every day: even with no partition, you trade latency against consistency.

| Choice | During a regional failure | Every day |
| --- | --- | --- |
| Synchronous replication in region (SQL zone redundancy, PostgreSQL zone-redundant HA) | No data loss, short failover | Small write latency cost |
| Asynchronous geo-replication (failover groups, read replicas, geo-redundant storage) | Possible data loss up to the replication lag | No write latency cost |
| Strong consistency across regions (Cosmos DB strong) | No data loss. Writes stop if quorum is lost | Write latency includes cross-region round trips |
| Multi-region writes (Cosmos DB, Managed Redis active geo-replication) | Writes continue everywhere | Conflicts must be resolved |

State the RPO as a number, then check which row delivers it. "Zero data loss across regions" is only met by strong consistency in Cosmos DB or by an application-level design. For cross-store consistency inside one application, see [Choose a data consistency pattern](#/tree/data-consistency-pattern).

### Polyglot persistence or one database

Microsoft's guidance: most production systems use more than one model, but combine models only where access patterns or life cycles clearly diverge. Field experience: teams add stores faster than they add operational maturity. A PostgreSQL or Azure SQL database with JSON columns, full-text search and a vector index covers a large share of applications with one backup, one failover and one security model. Add a specialized store when you can name the query it serves that the primary cannot, at the scale you actually expect.

### Partitioning and sharding

- **Scale up first** in relational engines. Hyperscale and large PostgreSQL servers move the ceiling a long way.
- **Read replicas** next, if the load is read-heavy and can tolerate lag.
- **Shard** when writes exceed one primary. Options: Cosmos DB (native), PostgreSQL elastic clusters (row-based or schema-based), database per tenant in elastic pools, or application-level sharding. Sharding fixes the shard key for the life of the system and makes cross-shard queries and transactions expensive.

### Read replicas

A read replica is not HA and not a backup. It is asynchronous in every Azure relational service except the Business Critical and Hyperscale HA replicas inside a region. Review questions: which queries tolerate stale data, how does the application route them, and what happens to those queries when the replica is promoted or lost.

### Connection limits

Serverless and container platforms multiply connections. Each relational service has a connection or worker limit tied to its size. Use built-in PgBouncer for PostgreSQL, connection pooling in drivers, and a singleton client for Cosmos DB and Redis. Check limits against the maximum instance count of the compute tier, not the average.

### Multi-tenant data models

| Model | Isolation | Cost per tenant | Operations | Azure fit |
| --- | --- | --- | --- | --- |
| Shared database, tenant column | Lowest. Noisy neighbors, one schema | Lowest | Simplest until one tenant outgrows it | Azure SQL with row-level security, Cosmos DB partition key per tenant |
| Sharded shared databases | Medium | Low | Shard map and rebalancing | PostgreSQL elastic clusters, Cosmos DB hierarchical partition keys |
| Database per tenant | High. Per-tenant restore and keys | Higher, offset by pooling | Many databases to deploy and patch schema on | Azure SQL elastic pools, Cosmos DB account per tenant |
| Stamp per tenant group | Highest | Highest | Full stack per stamp | Any, with the deployment stamps pattern |

Microsoft's Cosmos DB guidance recommends partition key per tenant or account per tenant, and advises against container per tenant and database per tenant.

### High availability and disaster recovery summary

| Service | In-region HA | Zone redundancy | Cross-region | Failover |
| --- | --- | --- | --- | --- |
| Azure SQL Database | Built in | Option on vCore tiers and Premium | Failover groups, active geo-replication (asynchronous) | Customer-managed recommended |
| SQL Managed Instance | Built in | Option on all tiers | One failover group per instance | Customer-managed recommended |
| Azure Database for PostgreSQL | Optional standby | Zone-redundant HA option | Geo read replicas, geo-redundant backup | Automatic in region. Manual promote across regions |
| Azure HorizonDB | Replica nodes | Storage zone-resilient by default | Geo-redundant backup | Automatic in region |
| Azure Database for MySQL | Optional standby | Zone-redundant HA option | Read replicas, geo-redundant backup | Automatic in region. Manual across regions |
| Azure Cosmos DB | Built in | Per-region option | Multi-region, optional multi-region writes | Service-managed, per-partition automatic, or none needed with multi-region writes |
| Azure DocumentDB | Optional standby per shard | Zone-redundant preferred mode | One replica cluster | Automatic in region. Promotion across regions |
| Azure Managed Redis | Optional replication | On by default where zones exist | Active geo-replication | Application switches endpoints |
| Azure AI Search | Replicas | With two or more replicas | None native | You build it |

Tiers, SLAs and failover behavior for each are in the [Service resiliency matrix](#/service-resiliency-matrix). Backup retention and restore are in [Backup and recovery](#/backup-recovery).

## SQL Database, SQL Managed Instance or SQL Server on a VM?

| Question | SQL Database | SQL Managed Instance | SQL Server on VM |
| --- | --- | --- | --- |
| Scope | Database | Instance | Server and OS |
| Instance features (Agent, cross-database, CLR, Service Broker, linked servers) | No | Yes | Yes |
| OS access, exact version, co-located SSRS or SSAS | No | No | Yes |
| Maximum database size | 128 TB (Hyperscale) | 32 TB per instance (Next-gen General Purpose) | Bounded by disks |
| Networking | Public endpoint with firewall, or private endpoint | In your virtual network | In your virtual network |
| Speed of create and scale | Minutes or less | Tens of minutes to hours | Depends on your automation |
| Patching and HA | Managed | Managed | Yours |

Decision rule: start at SQL Database and move right only when a named feature forces you. "We might need SQL Agent" is not a named feature: elastic jobs, Azure Functions or Logic Apps cover most scheduling. A migration of dozens of interdependent databases with cross-database queries is a real reason for Managed Instance. A vendor application certified only on a specific SQL Server build is a real reason for a VM.

## Hyperscale or Business Critical?

Choose **Hyperscale** by default. It is Microsoft's recommended tier for new workloads, scales to 128 TB, adds or removes replicas without copying data, backs up and restores quickly regardless of size, and lets you pay for zero to four HA replicas.

Choose **Business Critical** when you need in-memory OLTP, when every read and write must hit local SSD with consistent 1 to 2 ms latency (Hyperscale gives that only for pages in the local cache), or when you rely on the SLA-backed 5-second RPO and 30-second RTO with geo-replication.

Cost shape differs. Business Critical always pays for the full replica set. Hyperscale pays per replica you choose, but new Hyperscale databases cannot use Azure Hybrid Benefit. An organization with spare SQL Server licenses should compare both prices before defaulting.

> [!WARNING]
> Moving into Hyperscale is close to one-way. Reverse migration is only to General Purpose, only within 45 days, and not for databases created in Hyperscale. Test the workload before migrating production.

## PostgreSQL or Azure SQL when nothing forces the choice?

Microsoft publishes no direct comparison. Its guidance is to select by engine first. Field experience when there is no existing skill or license constraint:

| Factor | Azure Database for PostgreSQL | Azure SQL Database |
| --- | --- | --- |
| License and portability | Open source. Runs the same on any cloud or on-premises | Proprietary engine. No license fee line in Hyperscale, but the engine is only portable to SQL Server |
| Managed HA | Optional standby you pay for. 60 to 120 second failover | Built in to every tier. Faster failover |
| Scale ceiling on one database | 64 TiB with Premium SSD v2. Elastic clusters or HorizonDB beyond that | 128 TB in Hyperscale |
| Serverless and scale to zero | Stop and start only | Serverless with auto-pause |
| Extensions and data types | Broad: PostGIS, pgvector, TimescaleDB and more | Fixed feature set, strong built-ins (temporal tables, columnstore, ledger) |
| Operations tooling | Standard PostgreSQL tooling | Deep built-in tuning and diagnostics |
| Cross-region DR | Read replica promotion with virtual endpoints | Failover groups with listener endpoints |

Pick PostgreSQL when portability, extensions or an open-source policy matter. Pick Azure SQL Database when you want the most managed HA, serverless compute, or the team knows T-SQL. Both are sound defaults. Changing engine later is a rewrite, so let the team's skills decide a tie.

## Cosmos DB or a relational database?

Choose **Cosmos DB** when at least one of these is a requirement, not a wish: writes in more than one region, elastic throughput far beyond one node, single-digit-millisecond point operations at high volume with an SLA, or a schema that varies per item.

Choose **relational** when the application needs joins and multi-entity transactions, when query patterns are not yet known, or when the data fits comfortably on one server. Unknown query patterns are the strongest signal: a relational engine tolerates new queries, and Cosmos DB charges for every query the partition key does not serve.

Cost comparison is not vCore against RU. Estimate RUs from the real operations: point reads are the cheapest, and writes, queries and cross-partition fan-out cost more. Measure the request charge of each top operation in a test container, then multiply by rate and by regions.

## Cosmos DB for NoSQL or Azure DocumentDB?

| | Cosmos DB for NoSQL | Azure DocumentDB |
| --- | --- | --- |
| Query interface | SQL-like query, native SDKs | MongoDB wire protocol and query language |
| Scaling | Scale-out by partition key, elastic RU | Scale-up vCore cluster, then shard |
| Multi-region | Many regions, optional multi-region writes | One read replica cluster in another region |
| Pricing | RU per second or serverless | vCores plus storage |
| Best for | Global, elastic, high-availability operational data | MongoDB compatibility, familiar cluster model, predictable cost |

Microsoft frames it as scale-out against scale-up. If the application already speaks MongoDB, choose DocumentDB unless you need multi-region writes or instant elasticity, in which case the choice is Cosmos DB for MongoDB (RU) or a move to the NoSQL API.

## Cosmos DB or Table storage?

Choose **Table storage** when the data is simple, access is by partition key and row key, latency with no guaranteed upper bound is acceptable, and cost per GB dominates.

Choose **Cosmos DB for Table** (same API, so the code change is small) or the NoSQL API when you need latency guarantees, automatic indexing of all properties, multi-region distribution or higher throughput. Cosmos DB bills for throughput as well as storage, so idle tables cost more there. Serverless narrows that gap for low-volume tables.

## Common mistakes

- **Choosing Cosmos DB for scale that never arrives.** A small relational dataset forced into a document model, with cross-partition queries everywhere.
- **Partition key chosen for convenience.** Tenant ID with one dominant tenant, a date that concentrates all writes on today, or a low-cardinality status field.
- **Treating a read replica as HA or as backup.** It is neither. Corruption and deletes replicate.
- **Zone redundancy assumed, not configured.** It is an option on most services, sometimes only at creation, sometimes at extra cost.
- **Geo-replication with no tested failover.** No runbook, no listener or virtual endpoint, connection strings pointing at the primary server name.
- **Business Critical chosen for availability alone.** Zone-redundant General Purpose or Hyperscale with HA replicas usually meets the same availability target for less.
- **SQL Managed Instance chosen "to be safe".** It costs more, deploys slower and needs a dedicated subnet. Name the feature that requires it.
- **A search index or cache as the system of record.** Neither has the durability or restore features of a database.
- **Retired or retiring services in new designs.** Azure Cache for Redis, Cosmos DB for PostgreSQL, Single Server, MariaDB, Synapse Link for Cosmos DB.
- **Connection storms.** Functions or containers scaling out against a database sized for a fixed pool.
- **Serverless auto-pause in production APIs.** The first request after a pause fails or waits.
- **One Fabric capacity for operational databases and heavy analytics** with no surge protection or separate capacity.

> [!REVIEW]
> Questions to ask about any proposed data store:
> - What are the top queries and writes, and how does the chosen model serve each one?
> - What is the RTO and RPO, and which specific feature (zone redundancy, failover group, multi-region) delivers each?
> - Is zone redundancy enabled, and could it have been set only at creation?
> - Is cross-region replication synchronous or asynchronous, and what is the data loss on forced failover?
> - Who triggers failover, how does the application find the new primary, and when was it last tested?
> - What is the largest the data gets in three years, and what is the tier limit?
> - For Cosmos DB: partition key, largest logical partition, capacity mode, consistency level, number of regions, conflict policy.
> - For relational: why this tier, what is the connection limit against the maximum compute instance count, where do reporting queries run?
> - How is access authenticated? Microsoft Entra identities and managed identities, or keys and SQL logins? See [Data protection and key management](#/data-protection).
> - Is the network path private, and was the network mode a one-time choice? See [Private connectivity to PaaS](#/private-connectivity).
> - Does the design use any service with a published retirement date?
> - If there is more than one store, what keeps them consistent and what is the recovery order?

## Sources

- [Understand data models](https://learn.microsoft.com/en-us/azure/architecture/data-guide/technology-choices/understand-data-store-models)
- [Choose a data store for your Azure workload](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/data-stores-getting-started)
- [Architectural approaches for storage and data in multitenant solutions](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/approaches/storage-data)
- [vCore purchasing model, Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tiers-sql-database-vcore)
- [Compare vCore and DTU purchasing models](https://learn.microsoft.com/en-us/azure/azure-sql/database/purchasing-models)
- [Serverless compute tier for Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/serverless-tier-overview)
- [Hyperscale replicas](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale-replicas)
- [Reverse migrate from Hyperscale](https://learn.microsoft.com/en-us/azure/azure-sql/database/reverse-migrate-from-hyperscale)
- [Availability through local and zone redundancy, Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/high-availability-sla-local-zone-redundancy)
- [Failover groups overview, Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db)
- [Business continuity overview, Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/business-continuity-high-availability-disaster-recover-hadr-overview)
- [Features comparison: Azure SQL Database and Azure SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/database/features-comparison)
- [What is Azure SQL?](https://learn.microsoft.com/en-us/azure/azure-sql/azure-sql-iaas-vs-paas-what-is-overview)
- [Resource limits, Azure SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/resource-limits)
- [Next-gen General Purpose service tier](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/service-tiers-next-gen-general-purpose-use)
- [Managed Instance link overview](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/managed-instance-link-feature-overview)
- [Update policy, Azure SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/update-policy)
- [SQL Server on Azure VMs: HADR overview](https://learn.microsoft.com/en-us/azure/azure-sql/virtual-machines/windows/business-continuity-high-availability-disaster-recovery-hadr-overview)
- [SQL Server on Azure VMs: storage best practices](https://learn.microsoft.com/en-us/azure/azure-sql/virtual-machines/windows/performance-guidelines-best-practices-storage)
- [Vectors in the SQL Database Engine](https://learn.microsoft.com/en-us/sql/sql-server/ai/vectors)
- [Azure Database for PostgreSQL overview](https://learn.microsoft.com/en-us/azure/postgresql/overview)
- [Reliability in Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/reliability/reliability-database-postgresql)
- [Read replicas in Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/read-replica/concepts-read-replicas)
- [Elastic clusters in Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/elastic-clusters/concepts-elastic-clusters)
- [Limits in Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/configure-maintain/concepts-limits)
- [Storage options, Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/compute-storage/concepts-storage)
- [Azure HorizonDB overview](https://learn.microsoft.com/en-us/azure/horizondb/overview/overview)
- [Azure HorizonDB release notes](https://learn.microsoft.com/en-us/azure/horizondb/release-notes/release-notes)
- [Azure Database for MySQL: high availability concepts](https://learn.microsoft.com/en-us/azure/mysql/flexible-server/concepts-high-availability)
- [Azure Database for MySQL version support policy](https://learn.microsoft.com/en-us/azure/mysql/concepts-version-policy)
- [Products retiring or reaching end of support in 2025](https://learn.microsoft.com/en-us/lifecycle/end-of-support/end-of-support-2025)
- [Oracle Database@Azure overview](https://learn.microsoft.com/en-us/azure/oracle/oracle-db/database-overview)
- [SQL database in Microsoft Fabric overview](https://learn.microsoft.com/en-us/fabric/database/sql/overview)
- [Limitations in SQL database in Microsoft Fabric](https://learn.microsoft.com/en-us/fabric/database/sql/limitations)
- [Azure Cosmos DB documentation](https://learn.microsoft.com/en-us/azure/cosmos-db/)
- [Partitioning and horizontal scaling in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/partitioning)
- [Consistency levels in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels)
- [Provisioned throughput with autoscale](https://learn.microsoft.com/en-us/azure/cosmos-db/provision-throughput-autoscale)
- [Azure Cosmos DB serverless](https://learn.microsoft.com/en-us/azure/cosmos-db/serverless)
- [Reliability in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/reliability/reliability-cosmos-db)
- [Global secondary indexes in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/global-secondary-indexes)
- [Azure Cosmos DB for PostgreSQL introduction](https://learn.microsoft.com/en-us/azure/cosmos-db/postgresql/introduction)
- [Multitenancy and Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/service/cosmos-db)
- [Azure DocumentDB overview](https://learn.microsoft.com/en-us/azure/documentdb/overview)
- [Compare Azure DocumentDB and Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/documentdb/compare-cosmos-db)
- [Cosmos DB in Microsoft Fabric overview](https://learn.microsoft.com/en-us/fabric/database/cosmos-db/overview)
- [Azure Table storage overview](https://learn.microsoft.com/en-us/azure/storage/tables/table-storage-overview)
- [Azure Table storage and Azure Cosmos DB for Table differences](https://learn.microsoft.com/en-us/azure/cosmos-db/table/support)
- [Azure Managed Instance for Apache Cassandra](https://learn.microsoft.com/en-us/azure/managed-instance-apache-cassandra/introduction)
- [What is Azure Managed Redis?](https://learn.microsoft.com/en-us/azure/redis/overview)
- [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/retirement-faq)
- [Migrate Basic, Standard and Premium caches to Azure Managed Redis](https://learn.microsoft.com/en-us/azure/redis/migrate/migrate-basic-standard-premium-understand)
- [Choose an Azure service for vector search](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/vector-search)
- [Reliability in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/reliability/reliability-foundry-iq)
