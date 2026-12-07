# Analytics platforms

This page helps you choose between Microsoft Fabric, Azure Databricks, Azure Synapse Analytics, Azure Data Explorer and the stream and pipeline services around them, and review an analytics design for network isolation, recovery and cost. It also places the older services correctly: which are still current, which are in maintenance, and which are retired.

## The decision in one minute

1. **Name the primary workload.** Business intelligence (BI) and reporting, lakehouse data engineering, data science, real-time event analytics, or a SQL data warehouse. Platforms overlap, but each has a center of gravity.
2. **Check the hard constraints.** Network isolation model, existing investment, multicloud, governance tooling, and the team's skills (SQL, Spark, Kusto Query Language).
3. **Pick one platform as the center** and integrate the others through open table formats (Delta Lake, Apache Iceberg) and shortcuts or mirroring, not through copies.
4. **Decide the cost model you can govern.** Reserved capacity, pay per compute hour, or pay per query.

Use [Choose an analytics platform](#/tree/analytics-platform).

> [!CHANGED]
> Since 2023:
> - **Microsoft Fabric** is now where Microsoft directs new analytics projects. Microsoft calls it its strategic platform for new analytics innovation. It added databases, Fabric IQ (preview), data agents and many mirroring sources.
> - **Azure Synapse Analytics** has no announced retirement date, but its documentation tells new users to start with Fabric. **Synapse Data Explorer** retired October 7, 2025. **Synapse Link** is replaced by Fabric mirroring.
> - **Azure Data Factory** is still supported. Microsoft describes Data Factory in Fabric as its next generation and tells new users to start there.
> - **Microsoft Purview data governance** (Unified Catalog, Data Map and the classic experience) is being retired: no new accounts, maintenance mode through November 12, 2027. Data governance is consolidating in Fabric. Purview data security and compliance are not affected.
> - **Azure HDInsight on AKS** retired January 31, 2025. Classic HDInsight continues on version 5.1.
> - **Azure Databricks Standard tier** ended: new workspaces are Premium only since April 1, 2026 and remaining Standard workspaces are upgraded from October 1, 2026. Delta Live Tables became Lakeflow pipelines, Jobs became Lakeflow Jobs, Delta Sharing became OpenSharing.
> - **Power BI Premium P SKUs** are no longer sold. Capacity is bought as Fabric F SKUs.
> - **Azure Data Explorer virtual network injection** retired February 1, 2025. Use private endpoints.

## At a glance

| Platform | Center of gravity | Compute model | Storage and format | Network isolation | Pricing model | Operational burden |
| --- | --- | --- | --- | --- | --- | --- |
| Microsoft Fabric | Unified SaaS analytics with Power BI. BI, warehouse, lakehouse, real-time | Shared capacity (capacity units) across all workloads | OneLake. Delta Parquet and Iceberg | Tenant and workspace private links, managed virtual networks for Spark, outbound access protection | Capacity (F SKUs), pay-as-you-go or reserved. Storage separate | Lowest |
| Azure Databricks | Lakehouse engineering, data science and machine learning on Spark | Clusters and SQL warehouses, classic in your subscription or serverless | Your storage accounts. Delta Lake and Iceberg, governed by Unity Catalog | Virtual network injection, Private Link front-end and back-end, private endpoints from serverless | Databricks units (DBUs) plus VMs for classic compute. Serverless DBUs include compute | Medium |
| Azure Synapse Analytics | Existing dedicated SQL pools, serverless SQL and Spark pools | Provisioned pools, serverless SQL per query | Azure Data Lake Storage | Managed workspace virtual network, private endpoints | Per pool. Serverless SQL by data processed | Medium. No new investment from Microsoft |
| Azure Data Explorer | Interactive analytics on logs, telemetry and time series | Dedicated cluster | Cluster storage with hot cache | Private endpoints, managed private endpoints | Cluster VMs plus a markup per engine vCPU | Medium |
| Fabric Eventhouse | The same Kusto engine as SaaS inside Fabric | Fabric capacity, autoscaling | Eventhouse storage, optional OneLake availability | Fabric controls | Fabric capacity | Low |
| Azure Stream Analytics | SQL-based stream processing jobs | Streaming units | None. Processes in flight | Virtual network integration, dedicated clusters | Streaming unit hours | Low |
| Azure Data Factory | Orchestration and data movement | Integration runtimes | None | Managed virtual network, self-hosted integration runtime | Activity runs, data integration unit hours, data flow vCore hours | Low |
| Azure HDInsight | Open-source Hadoop, Spark, HBase, Kafka clusters you configure | Provisioned clusters | Azure Storage | Virtual network injection | Cluster node hours | High |

{{tree:analytics-platform}}

## Microsoft Fabric

A software as a service (SaaS) analytics platform. One tenant-wide data lake (OneLake), a set of workloads that all read and write it, and one pool of compute (a capacity) shared between them.

**The pieces.**

- **OneLake.** One per tenant, built on Azure Data Lake Storage, storing tables in Delta Parquet or Iceberg format. Workspaces and items are folders in it. You cannot create a second one.
- **Workloads.** Data Factory (pipelines, Dataflow Gen2, copy job, mirroring), Data Engineering (lakehouse, Spark notebooks), Data Warehouse (T-SQL warehouse), Data Science, Real-Time Intelligence, Databases (SQL database, Cosmos DB), Power BI, Industry Solutions, and Fabric IQ (preview).
- **Power BI** is a Fabric workload. Semantic models can read Delta tables directly from OneLake in Direct Lake mode, without an import refresh.
- **Shortcuts.** Pointers from OneLake to data elsewhere: other OneLake locations, Azure Data Lake Storage, Azure Blob Storage, Amazon S3 and compatible stores, Google Cloud Storage, Dataverse, Iceberg tables, and on-premises sources through a data gateway. No copy. The source stays the system of record.
- **Mirroring.** Continuous replication of an operational database into OneLake as Delta tables. Sources include Azure SQL Database, SQL Managed Instance, SQL Server, Azure Cosmos DB, Azure Database for PostgreSQL, Snowflake, Oracle, SAP and Google BigQuery, with others in preview. Azure Databricks mirroring is metadata only: the Unity Catalog structure appears in Fabric and the data is reached through shortcuts. Open mirroring lets any application write change data to a landing zone.
- **Real-Time Intelligence.** Eventstreams (ingest and transform), Eventhouses (KQL databases), Real-Time dashboards, Activator (rules and actions) and the Real-Time hub (catalog of streams).
- **Data agents and Fabric IQ.** A Fabric data agent is a generally available conversational interface over up to five sources such as lakehouses, warehouses, KQL databases and semantic models. Fabric IQ (preview) adds ontology, graph and operations agent items. See [Agents and orchestration](#/ai-agents).

**Evaluation.**

- **Best fit:** Organizations that are Microsoft-first and Power BI-heavy. Teams that want one platform for ingestion, lakehouse, warehouse, real-time and reporting without assembling Azure services. Analytics over operational databases through mirroring.
- **Avoid when:** You need fine control over compute sizing, runtime versions and network placement per workload, or strict workload isolation that a shared capacity makes hard. Avoid as the only platform when the engineering team is already productive on Databricks.
- **Pros:** One security, catalog and billing model. No infrastructure. Direct Lake removes the import copy for BI. Mirroring and shortcuts reduce pipelines. Lakehouse and warehouse share the same storage.
- **Cons and trade-offs:** All workloads draw on the same capacity, so a heavy Spark job, an inefficient semantic model and an operational database compete. Fewer tuning options than platform as a service (PaaS) engines. Features arrive quickly and several are in preview at any time: check each item's status.
- **Gotchas:** Throttling is delayed and cumulative. Smoothing spreads interactive use over at least five minutes and background use over 24 hours, so overload shows up later as delays, then rejections, and can take a long time to clear. Pausing a capacity bills the outstanding smoothed usage at once. OneLake storage is billed separately and continues while a capacity is paused. Enabling a managed virtual network disables the fast-start Spark starter pools.
- **Cost model:** Capacity units through F SKUs from F2 to F8192, billed per second on pay-as-you-go or discounted with a reservation. F64 or larger lets users with a free license view Power BI content. OneLake storage per GB. Mirroring compute for replication is free and each capacity unit includes free mirroring storage.
- **Reliability:** Fabric uses availability zones automatically where the region has them. Cross-region DR is an opt-in capacity setting that replicates OneLake data asynchronously to the paired region. It does not replicate everything: after a failover Power BI is read-only and KQL databases are not accessible. Plan to redeploy items and reingest in a second capacity if your RTO needs more.

> [!WARNING]
> Capacity overage is on by default for new F capacities and bills usage above the capacity at three times the pay-as-you-go rate, up to a threshold you set. It is not a hard spending cap. Decide deliberately whether to keep it on, and configure surge protection so background jobs cannot starve interactive users.

### Warehouse or lakehouse inside Fabric

| | Lakehouse | Warehouse |
| --- | --- | --- |
| Primary interface | Spark notebooks and jobs | T-SQL |
| Writes | Spark. The SQL analytics endpoint is read-only | Full multi-table ACID transactions in T-SQL |
| Data | Structured and unstructured files, Delta tables | Structured tables |
| Team | Data engineers, data scientists | SQL developers, warehouse teams |

Both store Delta in OneLake and can query each other's tables. Choose by the team's main language. Many designs use a lakehouse for bronze and silver and a warehouse for gold.

## Azure Databricks

A first-party Azure service operated by Microsoft and Databricks. Compute runs either in your subscription (classic) or in Databricks-managed serverless compute. Data stays in your storage accounts, governed by Unity Catalog.

- **Best fit:** Engineering-led teams building large lakehouse pipelines in Spark. Data science and machine learning at scale. Multicloud organizations that want the same platform on every cloud. Workloads needing control over cluster shape, runtime and network placement.
- **Avoid when:** The need is mostly BI and SQL reporting with a small team. Fabric gets there with less platform work. Avoid running both platforms as equals without a rule for which owns what.
- **Pros:** Mature Spark runtime and Delta Lake. Unity Catalog for access control, lineage and sharing across workspaces. Lakeflow for ingestion (Lakeflow Connect), declarative pipelines and jobs. Serverless SQL warehouses that start in seconds. Strong machine learning and agent tooling. Reads and writes Iceberg as well as Delta.
- **Cons and trade-offs:** More to design and operate: workspaces, networking, cluster policies, cost controls. Two bills for classic compute (DBUs and Azure VMs). Product names change often, so diagrams age fast.
- **Gotchas:** Serverless compute needs Unity Catalog and reaches your data sources from Databricks-managed networks: private access to your storage needs network connectivity configurations and private endpoints, with per-region limits. Front-end and back-end Private Link need a workspace with virtual network injection and secure cluster connectivity. Pro and classic SQL warehouses take minutes to start, serverless takes seconds. Customer-managed keys for managed disks do not apply to serverless compute.
- **Cost model:** DBUs by workload type and tier, plus VM, disk and network cost for classic compute. Serverless DBU rates include the compute. Commitment discounts exist: see the pricing page. Cluster policies, auto-termination and budgets are the main controls.
- **Reliability:** The control plane is zone-redundant where zones exist and cluster nodes are spread across zones automatically. Cross-region DR is your design: Databricks recommends its managed disaster recovery feature (public preview, gated) or an active-passive second workspace with code, jobs, permissions and metadata replicated by automation and data replicated with Delta deep clone. Microsoft's guidance says not to rely on geo-redundant storage for the workspace root.

> [!NOTE]
> Fabric and Databricks interoperate without copies. Fabric can mirror a Unity Catalog (metadata plus shortcuts) so Power BI reads Databricks tables in Direct Lake mode. Databricks can federate OneLake as a read-only catalog. Agree which platform writes each table: both reading is safe, both writing is not.

## Azure Synapse Analytics

A PaaS workspace combining dedicated SQL pools (massively parallel warehouse), serverless SQL pools, Spark pools and pipelines.

- **Best fit:** Existing Synapse estates that work and have no pressing reason to move. Serverless SQL pool for ad hoc queries over lake files with pay-per-query pricing.
- **Avoid when:** Starting anything new. Microsoft's dedicated SQL pool documentation says to start with Fabric Data Warehouse if you are new to data warehousing, and its Spark documentation calls Fabric the strategic platform for new analytics innovation.
- **Pros:** Stable and well understood. Deep integration with Azure networking through a managed workspace virtual network and private endpoints. Dedicated SQL pools can pause.
- **Cons and trade-offs:** Feature investment has moved to Fabric. Spark runtimes lag and older ones are being disabled. Synapse Data Explorer pools are retired.
- **Gotchas:** There is no announced retirement date and no required migration deadline: a proposal to migrate must stand on benefits, not on a deadline. Migration is not in place. Microsoft provides a migration assistant for dedicated SQL pool to Fabric Data Warehouse and a Spark migration assistant (preview). Pipelines move through the Azure Data Factory upgrade path.
- **Cost model:** Dedicated SQL pool by data warehouse units while running. Serverless SQL by data processed per query. Spark pools by vCore hours. Pipelines as Data Factory.
- **Reliability:** Dedicated SQL pool takes automatic restore points (Microsoft states an eight-hour RPO) and a daily geo-backup to the paired region (24-hour RPO for geo-restore). Workspace-level DR is your design.

## Azure Data Explorer and Fabric Eventhouse

Both run the Kusto engine and are queried with Kusto Query Language (KQL). They are stores you ingest into and query, optimized for append-only, high-volume, timestamped data with fast ad hoc exploration.

| | Azure Data Explorer | Eventhouse in Fabric |
| --- | --- | --- |
| Model | PaaS cluster in your subscription | SaaS item in a Fabric workspace |
| Control | Cluster SKU, node count, scaling rules, hot cache and retention policies | Policies per database. Compute scales automatically and suspends when idle |
| Networking | Private endpoints inbound, managed private endpoints outbound | Fabric private links and workspace controls |
| Cost | Engine and data management VMs, storage, and a markup per engine vCPU | Fabric capacity units |
| Integration | Event Hubs, IoT Hub, Event Grid, Kafka, Azure Monitor export | Eventstreams, OneLake availability per database or table, Real-Time dashboards, Activator |
| DR | Single region. Zone redundancy option. No native backup: replicate by dual ingestion or follower databases in the same region | Fabric DR setting does not cover KQL databases after failover |

- **Best fit:** Application and device telemetry, security and operational logs, time series, clickstream. Interactive investigation over billions of rows. Azure Monitor Logs uses the same query language: use Data Explorer or Eventhouse when you need your own schema, retention, cost model or scale.
- **Avoid when:** Data is updated in place, or the workload is transactional, or the need is in-flight transformation with no store.
- **Pros:** Very fast ingestion and query on semi-structured data. Built-in time series, anomaly detection and geospatial functions. Update policies transform data at ingestion.
- **Cons and trade-offs:** KQL is a separate skill. Not a general warehouse: joins across very large tables and row-level updates are weak points.
- **Gotchas:** In Data Explorer, hot cache size drives cluster size and cost: set cache and retention policies per table. Enabling zone redundancy cannot be undone. Microsoft's guidance for choosing: Data Explorer for granular control of cluster configuration, networking and scaling, Eventhouse for a SaaS experience integrated with OneLake. No retirement of Data Explorer is announced.
- **Cost model:** See table. Data Explorer dev clusters have no markup and no SLA.
- **Reliability:** See table. For regional resilience, ingest to two regions.

## Stream processing

Three engines, three styles. All read from Azure Event Hubs. See [Messaging and eventing](#/messaging) for the brokers.

| | Azure Stream Analytics | Fabric eventstreams | Spark Structured Streaming |
| --- | --- | --- | --- |
| Style | SQL jobs with windowing | No-code canvas, SQL operator in preview | Code: Python, Scala, SQL |
| Processing | Micro-batch, stateful | Micro-batch and event-based, stateful | Micro-batch by default, stateful |
| Sources | Event Hubs, IoT Hub, Blob | Azure brokers, change data capture from databases, Kafka, Amazon Kinesis, Google Pub/Sub | Anything Spark reads |
| Sinks | Many Azure services | Eventhouse, lakehouse, Activator, custom endpoints, derived streams | Delta tables and others |
| Scaling unit | Streaming units | Fabric capacity | Cluster or serverless compute |
| Guarantees (Microsoft) | Exactly-once processing, at-least-once delivery | Not stated on the pages reviewed | Exactly-once with Delta sinks |
| Hosting | Azure PaaS job, optional virtual network integration or dedicated cluster | Fabric | Databricks or Fabric Spark |

- Choose **Stream Analytics** for a standalone, SQL-defined job with an SLA inside an Azure application architecture, or at the edge. Microsoft calls it the recommended service for stream analytics on Azure, and it has no retirement notice.
- Choose **Fabric eventstreams** when the destination is Fabric, when you want connectors to other clouds or database change feeds without running Kafka Connect or Debezium, or when the builders are analysts.
- Choose **Spark Structured Streaming** when the logic is complex, shares code with batch pipelines, or lands in Delta tables in a lakehouse.
- Use **Azure Functions** for simple per-event reactions with no windowing or state.

## Data integration: Azure Data Factory or Data Factory in Fabric

| | Azure Data Factory | Data Factory in Fabric |
| --- | --- | --- |
| Status | Supported PaaS. No retirement announced | Microsoft's stated next generation. Recommended starting point for new users |
| Pipelines | Yes | Yes. Microsoft says about 90 percent of activities are available |
| Transformations | Mapping data flows (Spark) | Dataflow Gen2, with mapping data flow transforms |
| On-premises and private sources | Self-hosted integration runtime, managed virtual network with managed private endpoints | On-premises data gateway, virtual network data gateway. Managed virtual network equivalent listed as to be determined |
| SSIS packages | Azure-SSIS integration runtime | Listed as to be determined |
| Extras | Mature CI/CD through ARM templates | Copy job, mirroring, Apache Airflow job, dbt job |
| Cost | Per activity run, data integration unit hours, data flow vCore hours | Fabric capacity |

Choose **Azure Data Factory** when pipelines run inside an Azure landing zone with managed private endpoints, when you run SSIS packages, or when the rest of the platform is not Fabric (for example Databricks plus Azure SQL). Choose **Data Factory in Fabric** for new work that lands in OneLake. Existing factories can be mounted in Fabric or upgraded with Microsoft's assessment and upgrade tooling. Do not migrate a working factory only for alignment.

## Azure HDInsight

Managed open-source clusters: Hadoop, Spark, HBase, Interactive Query and Kafka. Version 5.1 is current. HDInsight on AKS is retired. Use HDInsight only when you need a specific open-source component with cluster-level control, typically HBase or an existing Hadoop workload being rehosted. For new Spark work choose Fabric or Databricks. For Kafka, compare with Event Hubs' Kafka endpoint in [Messaging and eventing](#/messaging).

## Governance: Microsoft Purview and the OneLake catalog

Microsoft announced in November 2026 that Purview's data governance capabilities (Unified Catalog, Data Map and the classic experience) are being retired. New data governance accounts cannot be created and existing ones are in maintenance mode through November 12, 2027. Data governance is consolidating in Microsoft Fabric, where the OneLake catalog provides explore, govern and secure experiences, and OneLake security defines access once for tables, folders, rows and columns across engines.

What does not change: Microsoft Purview data security and compliance. Sensitivity labels from Information Protection, data loss prevention policies and audit continue and apply to Fabric items.

Consequences for a design review:

- A new design should not introduce a Purview Unified Catalog or Data Map dependency.
- Estates with data outside Fabric (Databricks, Azure SQL, other clouds) need a stated catalog and lineage plan. Unity Catalog covers the Databricks side. Bringing other sources into OneLake through shortcuts and mirroring makes them visible to the OneLake catalog.
- Existing Purview data governance users need a transition plan before November 2027. Read the retirement announcement linked from the Purview documentation for the timeline.

## Machine learning

Microsoft's guide splits it three ways: Azure Machine Learning for the custom model lifecycle (training, registry, managed endpoints, MLOps), Fabric Data Science for analytics-integrated machine learning next to BI data, and Azure Databricks for Spark-based and large distributed training on lakehouse data. Generative AI applications and agents belong to Microsoft Foundry. See [Microsoft AI platform landscape](#/ai-overview).

## Architecture patterns

### Medallion lakehouse

Data moves through three layers of increasing quality. Microsoft recommends it for Fabric, and Databricks describes it as a best practice, not a requirement.

```mermaid
flowchart LR
  src["Sources"] --> bronze["Bronze: raw, as landed"]
  bronze --> silver["Silver: validated, conformed"]
  silver --> gold["Gold: curated for consumption"]
  gold --> bi["BI, data science, applications"]
```

Review points: bronze keeps the raw history so layers can be rebuilt, each layer has an owner and a data contract, and gold is modeled for its consumers (star schemas for BI). In Fabric, Microsoft recommends a separate lakehouse per layer, each in its own workspace. Three layers are a convention, not a law: do not add a layer that changes nothing.

### Lambda or kappa

- **Lambda** runs two paths: a batch layer (cold path) for complete, accurate results and a speed layer (hot path) for low-latency approximations. The cost is two codebases that must agree.
- **Kappa** sends all data through one stream processing path and recomputes by replaying the stream. The cost is a retained, replayable log and a stream engine that can handle reprocessing volume.

Modern lakehouse engines narrow the gap: Structured Streaming and declarative pipelines run the same code in batch and streaming over Delta tables. Prefer one path unless you can name the result that needs the second.

### Data warehouse or lakehouse

A warehouse stores modeled, structured data behind a SQL engine with transactions. A lake stores files of any shape cheaply. A lakehouse puts table formats (Delta, Iceberg) on lake storage to get transactions and SQL over open files. On Azure the practical question is which engine writes the curated layer: T-SQL (Fabric Warehouse, Synapse dedicated SQL pool) or Spark (Fabric lakehouse, Databricks). Storage is the lake either way.

### Data mesh

An organizational model: domains own their data as products, a central team provides the platform and federated governance sets the rules. It is not a product. Fabric supports it with domains, workspaces and the OneLake catalog. Databricks supports it with Unity Catalog and sharing. Microsoft's older cloud-scale analytics guidance has been replaced by unified data platform adoption guidance centerd on Fabric. Adopt a mesh only when several domains have their own data engineering capacity. Otherwise the coordination overhead outweighs the benefit.

## Networking and security

| Platform | Inbound private access | Outbound to private sources | Data exfiltration control | Keys | Review note |
| --- | --- | --- | --- | --- | --- |
| Fabric | Private links at tenant level or workspace level. Option to block public internet access | Managed private endpoints for Spark, trusted workspace access to storage firewalls, on-premises and virtual network data gateways | Workspace outbound access protection | Customer-managed keys per workspace for supported items | Tenant-level private link changes access for every user. Check which items each control supports |
| Azure Databricks | Front-end Private Link, IP access lists | Virtual network injection with secure cluster connectivity for classic compute. Network connectivity configurations and private endpoints for serverless | Your virtual network egress controls for classic. Serverless egress control policies | Customer-managed keys for managed services, disks, workspace storage | Classic and serverless have different network paths. Review both |
| Azure Synapse | Private endpoints, private link hub for the studio | Managed workspace virtual network with managed private endpoints | Data exfiltration protection, chosen at workspace creation | Workspace customer-managed key | Managed virtual network and exfiltration protection are creation-time choices |
| Azure Data Explorer | Private endpoints | Managed private endpoints | Callout policies restrict outbound | Customer-managed keys | Virtual network injection is retired |
| Stream Analytics | Not applicable: jobs connect out | Virtual network integration, or managed private endpoints in dedicated clusters | Limited | Service-managed | Check each input and output's supported authentication |
| Azure Data Factory | Private link to the service | Managed virtual network with managed private endpoints, or self-hosted integration runtime | Managed virtual network limits outbound | Customer-managed key | Self-hosted runtimes are servers you patch |

In all of them, use Microsoft Entra identities, workspace or managed identities for access to storage, and keep storage account public access disabled. See [Private connectivity to PaaS](#/private-connectivity) and [Network security and inspection](#/network-security).

## Cost models

| Model | Platforms | You pay for | Fits | Risk |
| --- | --- | --- | --- | --- |
| Capacity | Fabric | A fixed pool of capacity units per second, whether used or not | Steady, mixed workloads. Predictable budgets. Many BI users | Paying for idle capacity, or throttling when one workload overruns |
| Consumption per compute time | Databricks (DBUs), Synapse Spark and dedicated pools, Data Explorer clusters, Stream Analytics streaming units | Compute while it runs | Variable engineering workloads. Clear cost attribution by job or team | Idle clusters, oversizing, no auto-termination |
| Per query or per run | Synapse serverless SQL (data processed), Data Factory (activity runs and integration unit hours), Fabric on-demand billing for Spark | Each unit of work | Sporadic and exploratory use | Unbounded cost from a bad query or loop. Needs limits |

Cost levers that reviewers should expect to see:

- **Fabric:** right-sized capacity with a reservation for the base load, separate capacities for workloads that must not interfere, pause schedules for non-production, surge protection, a decision on capacity overage, and monitoring with the capacity metrics app.
- **Databricks:** cluster policies, auto-termination, job compute instead of all-purpose compute for scheduled work, serverless for bursty SQL, tags for chargeback, budgets.
- **Data Explorer:** cache and retention policies, autoscale, and reserved instances for the markup.
- **Everywhere:** storage lifecycle on the lake. See [Storage](#/storage) and [Cost levers by service](#/cost-by-service).

## Fabric or Azure Databricks?

| Factor | Leans Fabric | Leans Databricks |
| --- | --- | --- |
| Primary users | Analysts, BI developers, SQL teams | Data engineers, data scientists |
| Main workload | BI, warehouse, reporting, mirroring of operational data | Large Spark pipelines, machine learning, streaming in code |
| Operating model | SaaS, one capacity, minimal platform team | PaaS, platform team that manages workspaces, networks and policies |
| Network model | Private links and managed networks you configure, not own | Compute in your virtual network if required |
| Multicloud | Microsoft only, reads other clouds through shortcuts | Same platform on other clouds |
| Cost control | Capacity sizing and scheduling | Per-job attribution and policies |
| Governance | OneLake catalog and OneLake security | Unity Catalog |

Microsoft publishes no direct comparison. Its batch processing guide lists both and distinguishes them as SaaS on capacity units against a managed service on DBUs and cluster hours with autoscaling. Field experience: the choice follows the team more than the features. Many organizations run both: Databricks for engineering and machine learning, Fabric and Power BI for serving, joined by Unity Catalog mirroring and Direct Lake. That works when ownership is explicit: one platform writes each table, one catalog is authoritative for each domain.

> [!TRADEOFF]
> Running both platforms buys best-of-breed engineering and BI. It costs two security models, two cost models and two sets of skills. If the team is under ten people, pick one.

## Fabric or Azure Synapse?

For new projects, Fabric. Microsoft's own documentation says so. For existing Synapse:

- **Stay** when the estate is stable, meets its service levels and depends on features Fabric handles differently (managed workspace virtual network with data exfiltration protection, dedicated pool workload management, SSIS).
- **Plan a move** when you need new capabilities (Direct Lake, mirroring, Real-Time Intelligence), when Spark runtime support forces an upgrade anyway, or when Power BI capacity already exists as F SKUs.
- **Move in pieces.** Serverless SQL views map to a lakehouse SQL analytics endpoint over shortcuts. Dedicated SQL pools migrate with the migration assistant. Spark and pipelines have their own tooling. Shortcuts let Fabric read the existing lake while Synapse still runs.

## Azure Data Explorer or Azure Stream Analytics?

They solve different halves of the problem. **Stream Analytics** is a processor: it filters, joins, aggregates over windows and routes events while they are in flight, and stores nothing. **Data Explorer** (or Eventhouse) is a store: it ingests events and answers ad hoc and dashboard queries over history within seconds of arrival.

- Need to act on each event or window as it happens, or route to several sinks: Stream Analytics.
- Need to investigate, chart and alert over recent and historical data: Data Explorer. Update policies and materialized views cover much of the transformation that would otherwise need a stream job.
- Need both: put Event Hubs in front and attach both as consumers. Do not push everything through Stream Analytics only to land it in Data Explorer unchanged.

## Common mistakes

- **Starting a new project on Synapse or HDInsight** out of familiarity.
- **A new dependency on Purview Unified Catalog or Data Map** after the retirement announcement.
- **One Fabric capacity for everything**, including production BI, ad hoc Spark and operational databases, with no surge protection.
- **Sizing a Fabric capacity on average use.** Smoothing hides peaks until throttling starts.
- **Assuming Fabric's DR setting gives a working platform in the paired region.** It replicates OneLake data.
- **Databricks workspaces with public access and no cluster policies**, or serverless compute enabled without reviewing its network path to data.
- **Relying on geo-redundant storage as the Databricks or lake DR plan** with no second workspace or tested rebuild.
- **Copying data between platforms** instead of using shortcuts, mirroring or open table formats, creating several versions of each table.
- **Two engines writing the same Delta table.**
- **Medallion layers by rote**: a silver layer that is a copy of bronze, or gold tables nobody reads.
- **Lambda architecture by default** when one streaming path with replay would do.
- **Stream Analytics used as a database**, or Data Explorer used for transactional updates.
- **Self-hosted integration runtimes on a single unpatched VM.**
- **No cost owner per workspace, capacity or job.**

> [!REVIEW]
> Questions to ask about an analytics design:
> - What is the primary workload, and why is this platform its best fit and not just the familiar one?
> - Which engine writes each layer, and which engines only read it?
> - Where is the data physically stored, in what format, and how many copies exist?
> - How do users and pipelines reach the platform privately, and how does the platform reach private sources? Is this different for serverless compute?
> - What prevents data exfiltration from notebooks and pipelines?
> - What is the RTO and RPO for the platform, not just the storage? What has to be redeployed in a second region and how long does that take?
> - Which features in the design are in preview?
> - How is cost governed: capacity size and overage settings, cluster policies, query limits, pause schedules? Who gets the bill?
> - What happens when one workload overruns: who gets throttled?
> - What is the catalog and lineage tool, given the Purview data governance retirement?
> - For streaming: what are the delivery guarantees end to end, and how is data replayed after a failure?
> - Does the design depend on Synapse, HDInsight or another service with no new investment, and is that a conscious decision?

## Sources

- [Analytics architecture design](https://learn.microsoft.com/en-us/azure/architecture/analytics/analytics-get-started)
- [Choose an analytical data store in Azure](https://learn.microsoft.com/en-us/azure/architecture/data-guide/technology-choices/analytical-data-stores)
- [Choose a batch processing technology in Azure](https://learn.microsoft.com/en-us/azure/architecture/data-guide/technology-choices/batch-processing)
- [Choose a stream processing technology in Azure](https://learn.microsoft.com/en-us/azure/architecture/data-guide/technology-choices/stream-processing)
- [Choose a data pipeline orchestration technology in Azure](https://learn.microsoft.com/en-us/azure/architecture/data-guide/technology-choices/pipeline-orchestration-data-movement)
- [Big data architectures](https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures)
- [What is Microsoft Fabric?](https://learn.microsoft.com/en-us/fabric/fundamentals/microsoft-fabric-overview)
- [OneLake overview](https://learn.microsoft.com/en-us/fabric/onelake/onelake-overview)
- [OneLake shortcuts](https://learn.microsoft.com/en-us/fabric/onelake/onelake-shortcuts)
- [Mirroring in Fabric](https://learn.microsoft.com/en-us/fabric/mirroring/overview)
- [Mirroring Azure Databricks Unity Catalog](https://learn.microsoft.com/en-us/fabric/mirroring/azure-databricks)
- [Microsoft Fabric concepts and licenses](https://learn.microsoft.com/en-us/fabric/enterprise/licenses)
- [The Fabric throttling policy](https://learn.microsoft.com/en-us/fabric/enterprise/throttling)
- [Capacity overage overview](https://learn.microsoft.com/en-us/fabric/enterprise/capacity-overage-overview)
- [Surge protection](https://learn.microsoft.com/en-us/fabric/enterprise/surge-protection)
- [OneLake consumption](https://learn.microsoft.com/en-us/fabric/onelake/onelake-consumption)
- [Decision guide: lakehouse or warehouse](https://learn.microsoft.com/en-us/fabric/fundamentals/decision-guide-lakehouse-warehouse)
- [Implement medallion lakehouse architecture in Fabric](https://learn.microsoft.com/en-us/fabric/onelake/onelake-medallion-lakehouse-architecture)
- [Fabric data agent concepts](https://learn.microsoft.com/en-us/fabric/data-science/concept-data-agent)
- [Security in Microsoft Fabric](https://learn.microsoft.com/en-us/fabric/security/security-overview)
- [Workspace outbound access protection](https://learn.microsoft.com/en-us/fabric/security/workspace-outbound-access-protection-overview)
- [Reliability in Microsoft Fabric](https://learn.microsoft.com/en-us/fabric/security/reliability-fabric)
- [Fabric domains](https://learn.microsoft.com/en-us/fabric/governance/domains)
- [Real-Time Intelligence compared with Azure solutions](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/real-time-intelligence-compare)
- [Eventhouse overview](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/eventhouse)
- [Fabric eventstreams overview](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/event-streams/overview)
- [Azure Databricks documentation](https://learn.microsoft.com/en-us/azure/databricks/)
- [Azure Databricks Standard tier end of life](https://learn.microsoft.com/en-us/azure/databricks/admin/account-settings/standard-tier)
- [SQL warehouse types](https://learn.microsoft.com/en-us/azure/databricks/compute/sql-warehouse/warehouse-types)
- [Azure Private Link concepts for Azure Databricks](https://learn.microsoft.com/en-us/azure/databricks/security/network/concepts/privatelink-concepts)
- [Disaster recovery for Azure Databricks](https://learn.microsoft.com/en-us/azure/databricks/admin/disaster-recovery)
- [Reliability in Azure Databricks](https://learn.microsoft.com/en-us/azure/reliability/reliability-databricks)
- [Medallion lakehouse architecture in Azure Databricks](https://learn.microsoft.com/en-us/azure/databricks/lakehouse/medallion)
- [Synapse runtime for Apache Spark lifecycle and supportability](https://learn.microsoft.com/en-us/azure/synapse-analytics/spark/apache-spark-version-support)
- [What is dedicated SQL pool in Azure Synapse Analytics?](https://learn.microsoft.com/en-us/azure/synapse-analytics/sql-data-warehouse/sql-data-warehouse-overview-what-is)
- [Migration Assistant for Fabric Data Warehouse](https://learn.microsoft.com/en-us/fabric/data-warehouse/migration-assistant)
- [Azure Data Explorer overview](https://learn.microsoft.com/en-us/azure/data-explorer/data-explorer-overview)
- [Reliability in Azure Data Explorer](https://learn.microsoft.com/en-us/azure/reliability/reliability-data-explorer)
- [Migrate Azure Data Explorer virtual network injection to private endpoints](https://learn.microsoft.com/en-us/azure/data-explorer/security-network-migrate-vnet-to-private-endpoint)
- [Introduction to Azure Stream Analytics](https://learn.microsoft.com/en-us/azure/stream-analytics/stream-analytics-introduction)
- [Choose a real-time analytics and streaming processing technology on Azure](https://learn.microsoft.com/en-us/azure/stream-analytics/streaming-technologies)
- [Introduction to Azure Data Factory](https://learn.microsoft.com/en-us/azure/data-factory/introduction)
- [Compare Data Factory in Fabric and Azure Data Factory](https://learn.microsoft.com/en-us/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory)
- [Azure HDInsight on AKS retirement](https://learn.microsoft.com/en-us/previous-versions/azure/hdinsight-aks/overview)
- [Azure HDInsight versions](https://learn.microsoft.com/en-us/azure/hdinsight/hdinsight-component-versioning)
- [Microsoft Purview Unified Catalog](https://learn.microsoft.com/en-us/purview/unified-catalog)
- [Use Microsoft Purview to govern Microsoft Fabric](https://learn.microsoft.com/en-us/fabric/governance/microsoft-purview-fabric)
- [AI and machine learning products at Microsoft](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/data-science-and-machine-learning)
