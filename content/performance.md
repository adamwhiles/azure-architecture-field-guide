# Performance efficiency

How to set performance targets, choose scaling and caching approaches, and judge whether a proposed design will meet its response time and throughput goals under load. Service depth is on the linked chapters. This page covers the decisions that cut across them.

## Decide in this order

1. **Set numeric targets per flow**, as percentiles, before choosing anything.
2. **Find the constraint.** Compute, data store, network path or a downstream limit. Scaling the wrong tier moves the bottleneck.
3. **Remove waste before adding capacity.** Chatty calls, missing indexes, synchronous I/O and missing caches cost more to scale around than to fix.
4. **Choose the scaling mechanism from the load shape**, the start-up time and whether instances hold state.
5. **Cache as close to the consumer as correctness allows**, with invalidation decided first.
6. **Test under production-like load and data, then keep testing** in the pipeline and in production.

## Well-Architected alignment

The Azure Well-Architected Framework (WAF) performance efficiency pillar defines performance efficiency as the ability of a workload to adapt to changing demand: scaling up to meet load without hurting user experience, and scaling down to conserve resources. It has four design principles.

| Principle | Microsoft's goal | What to look for in a design |
| --- | --- | --- |
| Negotiate realistic performance targets | The intended user experience is defined, with a strategy to benchmark and measure against business requirements | Numeric targets per critical flow, agreed with the business, with tolerance ranges |
| Design to meet capacity requirements | Provide enough supply to address anticipated demand | Demand patterns, rightsized resources, capacity planning, a proof of concept for risky choices |
| Achieve and sustain performance | Protect against degradation while the system is in use and as it evolves | Performance tests as release gates, monitoring of business transactions and technical metrics, alerts on regression |
| Optimize for long-term improvement | Improve efficiency within the defined targets to increase workload value | Time set aside for optimization, targets revisited from production data, platform and framework updates adopted |

The design review checklist has 12 recommendations, PE:01 to PE:12: targets, capacity planning, service selection, performance measurement, scaling and partitioning, testing, code and infrastructure, data usage, critical flows, operational tasks, live-issue response and continuous optimization. The list is at [Design review checklist for Performance Efficiency](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/checklist), and the pillar summary is on [Well-Architected Framework](#/waf-overview).

### Trade-offs with the other pillars

| Pillar | What performance work typically costs | Review signal |
| --- | --- | --- |
| Reliability | Autoscaling, caches, queues and partitioning add components that must themselves be reliable. Scaling at the last moment leaves no margin for a failed node. Higher density widens blast radius | Each added component has a failure mode and a fallback. Headroom covers the loss of an instance or zone |
| Security | Pressure to remove inspection, encryption or validation from the hot path. Caches and edge copies can serve content or access decisions after they were revoked | No control removed for speed without a risk decision. Cached security state has a short lifetime |
| Cost optimization | Over-provisioning to hide a problem, autoscale without an upper limit, premium SKUs used for one metric, test environments and telemetry | A maximum on every autoscale rule. Evidence for each premium tier |
| Operational excellence | More moving parts to observe and operate. Partitioning complicates backups and maintenance | Monitoring covers the new components. Runbooks updated |

Source: [Performance Efficiency tradeoffs](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/tradeoffs).

## Set performance targets

A design with no numeric target cannot be reviewed for performance. It can only be reviewed for plausibility.

### Percentiles, not averages

- State response time targets as percentiles per flow: the median for the typical experience, and the 95th or 99th percentile for the worst experience you accept.
- Averages hide the tail. A flow with a fast average can still have one request in twenty taking many times longer, and users remember those.
- Tail latency compounds. A page that makes many backend calls is likely to hit at least one slow call, so the tail of each dependency becomes the typical case for the page.
- Define the load at which the target holds. A latency target without a throughput and concurrency figure is incomplete.

### What a target looks like

| Element | Question it answers | Example form |
| --- | --- | --- |
| Flow | Which user or system journey? | "Submit order", not "the API" |
| Latency | How fast, at which percentile, measured where? | 95th percentile response time at the client |
| Throughput | How much work per unit time? | Requests, messages or transactions per second at peak |
| Concurrency | How many at once? | Simultaneous users, open connections, in-flight requests |
| Conditions | Under what data volume and load shape? | Peak hour, with production-sized data |
| Tolerance | What is ideal, acceptable and unacceptable? | A range, not a single number |

### Latency budgets per hop

Take the end-to-end target and divide it across the hops in the request path. The budget makes hidden hops visible and shows early when the sum cannot meet the target.

```mermaid
flowchart LR
  u["User"] --> e["Edge: Front Door"]
  e --> g["Gateway: API Management"]
  g --> a["Application"]
  a --> c["Cache"]
  a --> d["Database"]
  a --> x["External dependency"]
```

- Give every hop a budget, including network round trips, Transport Layer Security (TLS) handshakes, firewall inspection, gateway policy execution and serialization.
- Sequential calls add. Parallel calls take the slowest. A design review should ask which calls are sequential and why.
- A hop outside your control, such as a partner API or a model endpoint, needs a timeout shorter than its budget and a fallback.
- **Field experience:** the hops most often missing from a budget are the central firewall, cross-region calls to a shared service, and DNS or token acquisition on a cold connection.

### Capacity planning

- Start from business drivers: users, orders, documents, devices. Convert to requests, data growth and peak concurrency.
- Plan before predictable changes in demand: seasonal peaks, launches, campaigns, regulatory deadlines.
- Find the unit of scale by load testing one instance or one scale unit to its limit. Capacity is then a multiple of a measured number.
- Check quotas and regional capacity for the planned peak. A plan that needs more cores than the subscription quota, or a SKU that is constrained in the region, fails on the day.
- Revisit the plan when a release changes the cost per request.

## Scaling

### Vertical or horizontal

| | Scale up (vertical) | Scale out (horizontal) |
| --- | --- | --- |
| How | Larger SKU or tier | More instances |
| Best fit | Stateful components, databases on a single primary, quick relief | Stateless compute, partitioned data, anything that must survive instance loss |
| Avoid when | Load varies through the day, or the largest size is in sight | Instances hold session or local state that cannot move |
| Disruption | Usually a restart or a short connection drop | None if the application handles instances joining and leaving |
| Ceiling | The largest SKU | Platform instance limits, then the next bottleneck |
| Cost shape | Steps, often steeper near the top | Linear, and elastic with autoscale |

Scale out is the default for compute. Scale up is a legitimate first move for a database, and a stopgap everywhere else.

### Autoscale mechanisms by platform

| Platform | Mechanisms | Scale to zero | Know this |
| --- | --- | --- | --- |
| Virtual Machine Scale Sets | Azure Monitor autoscale on metrics or schedules. Predictive autoscale. Standby pools | No | Predictive autoscale needs at least seven days of history, supports average CPU percentage only, and scales out only. Standby pools need Flexible orchestration |
| App Service | Manual on Basic and up. Rule-based autoscale on Standard and up. Automatic scaling on Premium v2 to v4 | No | Automatic scaling adds prewarmed instances based on HTTP traffic, is not supported for deployment slot traffic, and disables session affinity |
| Azure Container Apps | Rules based on Kubernetes Event-driven Autoscaling (KEDA): HTTP, TCP and custom, where custom covers CPU, memory and event sources | Yes | Default range is zero to 10 replicas. CPU and memory rules cannot scale to zero. See [Containers](#/containers) |
| Azure Kubernetes Service (AKS) | Horizontal Pod Autoscaler, Vertical Pod Autoscaler, the KEDA add-on, cluster autoscaler, node auto-provisioning | Pods with KEDA. A plain Horizontal Pod Autoscaler cannot | Pods scale first and nodes follow, so node provisioning sets the real delay. Do not run cluster autoscaler and node auto-provisioning together long term. AKS Automatic enables these autoscalers for you |
| Azure Functions | Event-driven scaling per plan. Target-based scaling for queue and stream triggers | Flex Consumption and Consumption | Flex Consumption supports always-ready instances and scales most trigger types independently per function. Premium always keeps at least one instance. Dedicated scales like App Service |

Instance limits per plan and tier are published and change. Check [Azure Functions scale and hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale) and the service limits pages before assuming a maximum.

Rules for any autoscale configuration:

- **Scale on a signal that leads saturation.** Requests per instance, queue length or concurrency react sooner than average CPU.
- **Scale out fast, scale in slowly.** Keep a clear gap between the thresholds to avoid flapping.
- **Set a maximum.** Without one, a fault or abuse scales cost without limit.
- **Add schedules for known peaks** and keep reactive rules for the rest.
- **Test it.** An autoscale rule that has never fired under a load test is a hypothesis.

### Database scaling

| Option | What scales | Best fit | Avoid when |
| --- | --- | --- | --- |
| Azure SQL Database serverless | vCores within a configured range, with auto-pause when idle | Intermittent single databases | The first connection after a pause must be fast. Resume takes about a minute |
| Azure SQL Database Hyperscale | Compute independent of storage. High-availability replicas, named replicas and geo-replicas for reads | Large or growing databases, read scale-out. Microsoft positions it as the default tier for new workloads | You rely on Azure Hybrid Benefit for a new database |
| Elastic pools | A shared pool of resources across databases | Many databases with low average use and uncorrelated peaks | Databases peak together, or one needs guaranteed resources |
| Cosmos DB autoscale | Throughput between a tenth of the maximum and the maximum | Variable request rates on a well-partitioned container | The partition key is skewed. Throughput is split across partitions, so a hot partition throttles first |
| Read replicas | Read capacity | Read-heavy relational workloads | Readers need to see their own writes immediately |

- Scaling an Azure SQL database tier causes a short loss of connectivity at switchover. Clients need retry logic.
- Database choice and tier detail are on [Databases and data stores](#/data-stores).

### Scale-out limits and warm-up

Reactive scaling is only as fast as the slowest step between the decision and a ready instance.

- **Measure time to ready**, not time to boot: provisioning, image pull, application start, connection pools, cache warm-up, health probe success.
- **Know the ceilings:** per-plan instance limits, replicas per app, nodes per cluster, subscription core quota, subnet address space, and source network address translation ports for outbound calls.
- **Hold warm capacity where start-up is slow:** always-ready instances on Functions Flex Consumption, prewarmed instances on Functions Premium and App Service automatic scaling, minimum replicas on Container Apps, standby pools on scale sets, low-priority pause pods on AKS.
- **Warm before taking traffic:** health probes that reflect readiness, and deployment slot warm-up on App Service.
- **Scaled-out compute multiplies connections.** Check database connection limits and downstream rate limits against the maximum instance count.

### Statelessness prerequisites

Scale-out, scale-in, zone failover and rolling deployment all assume any instance can serve any request. Check for:

- Session state in process memory. Move it to a distributed cache or make the client carry it.
- Session affinity at the load balancer. It masks the problem and breaks on scale-in.
- Files written to local disk that later requests expect.
- In-memory caches that must be consistent between instances.
- Singleton background jobs or timers that would run once per instance after scale-out.
- Long-lived connections, such as WebSockets, that pin a client to an instance. They need a backplane or a managed service.
- No graceful shutdown: in-flight work is lost when an instance is removed.

### Scale units and deployment stamps

Every service has a limit beyond which you must redesign or deploy another copy. WAF calls the group of resources that scale together a scale unit, and PE:05 makes it the basis of the scaling strategy.

- Define the scale unit, load test it, and record its capacity in business terms, such as tenants or orders per hour.
- Scale all components of the unit together, in the measured ratio.
- When one deployment nears platform, subscription or regional limits, add stamps and route tenants or users to them. See the Deployment Stamps pattern on [Cloud design patterns](#/patterns).

### Back-pressure and queue-based load leveling

When the constraint is downstream, scaling the caller makes things worse.

- **Queue-Based Load Leveling:** put a queue between the producer and the constrained consumer so that a spike becomes a backlog drained at a sustainable rate.
- **Competing consumers:** scale consumers on queue length, with a maximum set by what the downstream store or API can take.
- **Throttling and rate limiting:** reject or defer excess load explicitly at the gateway, per consumer.
- **Bounded concurrency:** cap parallel calls to each dependency, and fail fast with a circuit breaker when it is unhealthy.
- The price is asynchrony. Callers need a status endpoint or a notification, and backlog age becomes a metric to alert on. See [Messaging and eventing](#/messaging).

{{tree:scaling-strategy}}

## Caching

### Cache layers

| Layer | Where | Best for | Staleness control | Main risk |
| --- | --- | --- | --- | --- |
| Client and browser | The user's device | Static assets, immutable responses | Cache-control headers, versioned file names | Cannot be purged |
| Edge | Azure Front Door points of presence | Static and public content for distributed users | Time to live, purge, rules | Stale or retracted content. Personal data cached by mistake |
| Gateway | API Management response cache | Identical read responses across callers | Duration per policy, vary-by settings | Wrong vary-by leaks one caller's data to another |
| Application output | In the web tier | Rendered pages and fragments | Duration, tags | Per-instance copies unless backed by a shared store |
| In-process memory | Inside each instance | Small reference data | Time to live | Instances disagree. Lost on restart |
| Distributed cache | Azure Managed Redis | Shared lookups, sessions, computed results on scaled-out tiers | Time to live, explicit eviction | A network hop. The application owns invalidation |
| Database level | Read replicas, materialized views, Cosmos DB integrated cache | Read offload, precomputed aggregates | Replication lag, refresh schedule | Views have no built-in expiry |
| Semantic cache | AI gateway with a vector store | Similar prompts to a model | Similarity threshold, time to live | A similar question is not the same question |

Facts worth knowing when reviewing:

- API Management's built-in cache is not available in the Consumption tier and is sized by tier elsewhere. An external Redis-compatible cache works on all tiers.
- Without a cache directive from the origin, Front Door chooses a cache duration of between one and three days. Set headers deliberately.
- The Cosmos DB integrated cache works through a dedicated gateway, for reads at session or eventual consistency, and cache hits cost zero request units.
- Semantic caching in API Management needs Azure Managed Redis with the RediSearch module and an embeddings deployment.

### Cache-aside, read-through and write-behind

| Pattern | How it works | Best fit | Cons and trade-offs |
| --- | --- | --- | --- |
| Cache-aside | The application checks the cache, loads from the store on a miss and writes the result to the cache. On update it evicts or refreshes the entry | The default with Azure Managed Redis. Any read-heavy data | Application code owns the logic. A window of staleness between store update and eviction. First request after a miss is slow |
| Read-through | The cache itself loads from the store on a miss | Platforms and libraries that provide a loader | Needs a cache or library that supports it. Same staleness questions |
| Write-through | Writes go to the cache and synchronously to the store | Data read immediately after writing | Every write pays both costs |
| Write-behind | Writes go to the cache and are persisted to the store later | Very high write rates where some loss is tolerable | Data loss if the cache fails before persisting. Ordering and conflict handling |

### Invalidation

Decide how each cached item stops being served before choosing where to cache it.

- **Time to live:** simplest. Staleness is bounded by the lifetime. Works when the business can name an acceptable age.
- **Explicit eviction on write:** fresher, but only reliable when every write goes through code that knows about the cache.
- **Event-driven:** the store publishes changes, for example a change feed, and a subscriber evicts. Decoupled, with a short lag.
- **Versioned keys:** change the key when the data changes. Old entries age out. Ideal for static assets.
- Protect against a stampede: many requests rebuilding the same expired entry at once. Use locking, early refresh or staggered lifetimes.
- Plan for an empty cache. After a restart or failover the store receives the full load. It must survive that, or the cache has become a hard dependency.

### What not to cache

- Data that must be current and cannot be invalidated reliably: balances, stock, anything used to authorize an action.
- Personal or tenant-specific responses at a shared layer, unless the key includes the user or tenant.
- Tokens and access decisions beyond the revocation delay the business accepts.
- Responses from operations with side effects.
- Rarely read data. A cache with a low hit ratio adds cost and a failure mode for no gain.
- The result of a slow query that should simply be fixed.

### Azure Managed Redis

Azure Managed Redis is the current Redis service. All tiers run the same software stack. The tier sets the hardware profile.

| Tier | Profile | Best fit | Avoid when |
| --- | --- | --- | --- |
| Memory Optimized | Highest memory per vCPU | Large datasets with modest throughput, development and test | Throughput is the constraint |
| Balanced | Middle ratio of memory to vCPU | Standard caching and session workloads. The default starting point | You have measured a need for one of the others |
| Compute Optimized | Most vCPU per GB | Maximum throughput and lowest latency | Ordinary caching, where it is overpriced per GB |
| Flash Optimized | Memory plus NVMe flash | Very large datasets with a hot subset | You need active geo-replication or the search module, or consistent memory-speed reads. Check preview status of sizes |

- **Reliability:** in regions with availability zones, nodes are spread across zones by default. High availability can be turned off to halve the cost, which suits development only.
- **Clustering policy** is chosen at creation: OSS (open-source Redis cluster protocol), Enterprise or non-clustered. It affects client compatibility, and the search module cannot be used with the OSS policy.
- **Client behavior matters more than tier.** Reuse one connection per process, keep values small, use asynchronous calls, and set timeouts and retry with back-off.

> [!CHANGED]
> Azure Cache for Redis is being retired. Basic, Standard and Premium retire on September 30, 2028. Enterprise and Enterprise Flash retire on March 31, 2027. New Enterprise caches have been blocked since April 1, 2026, and new customers cannot create Basic, Standard or Premium caches. New designs should use Azure Managed Redis, and a design that proposes Azure Cache for Redis needs a migration date. Source: [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/retirement-faq).

{{tree:caching-strategy}}

## Data performance

The data tier sets the performance ceiling of most workloads, and is where scaling is hardest.

- **Indexing.** Index for the queries that run, and remove indexes nothing uses, since each one slows writes. In Cosmos DB, tune the indexing policy and check the request charge of each query.
- **Partitioning and sharding.** Choose a partition key with high cardinality and even access. A Cosmos DB logical partition holds up to 20 GB, and a physical partition serves up to 10,000 request units per second, so one hot key caps the container. Relational sharding is a last resort after tuning, replicas and a larger tier.
- **Read replicas.** Offload read-only queries. Reads lag the primary, so keep read-after-write flows on the primary.
- **Command Query Responsibility Segregation (CQRS) and materialized views.** When reads need a different shape from writes, maintain a read model, and accept that it is eventually consistent. Do not adopt CQRS for a simple create, read, update, delete application.
- **Connection pooling.** Opening a connection per request exhausts the server's connection limit long before CPU. Use the driver's pool, one client per process, and a pooler such as PgBouncer for PostgreSQL. Count connections at maximum scale-out.
- **Chatty or chunky.** Many small queries per request pay latency each time. One query that returns far more than needed wastes I/O and memory. Fetch what the operation needs in as few round trips as possible, with paging.
- **Consistency level.** Stronger consistency costs latency, throughput and availability. In Cosmos DB, reads at strong or bounded staleness consistency cost about twice the request units of weaker levels. Session consistency is the usual default for user-facing applications. See the [data consistency pattern tree](#/tree/data-consistency-pattern).
- **The right store.** Logs, sessions, blobs and telemetry in the transactional database compete with business queries.

## Network performance

- **Region selection.** Put the workload near its users and its data. Microsoft publishes median round-trip latency between regions, which is the starting point for multi-region latency estimates.
- **Cross-region calls.** A synchronous call to another region pays that round trip on every request, plus inter-region data transfer. Keep the tiers of a request path in one region, and replicate data rather than calling across.
- **Inspection hairpins.** Routing a flow through a central firewall, a hub in another region or an on-premises proxy adds two network legs and appliance processing to every round trip. Firewalls also have throughput ceilings that fall when TLS inspection and intrusion prevention are on. Budget for the hop or take latency-sensitive flows off it, with the security owner's agreement. See [Network security and inspection](#/network-security).
- **Private endpoint or public path.** Field experience: between Azure services in the same region both paths stay on the Microsoft network, so a private endpoint mainly changes exposure and routing, not speed. It becomes the slower path when reaching it means crossing a hub firewall or another region. Place the endpoint in or near the caller's virtual network. See [Private connectivity to PaaS](#/private-connectivity).
- **Global acceleration.** Azure Front Door terminates client connections at an edge location near the user and carries traffic to the origin over Microsoft's network with warm connections, which shortens connection setup for distant users even on uncacheable content. See [Load balancing and application delivery](#/load-balancing).
- **Accelerated networking.** Uses single root I/O virtualization to bypass the host virtual switch, lowering latency and CPU use. Supported on most general purpose and compute optimized sizes with two or more vCPUs. Confirm it is on for network-heavy VMs and virtual appliances.
- **Proximity placement groups.** Place VMs physically close for the lowest latency between tiers. They are an extra placement constraint, so allocation failures are more likely, and they pull against spreading across zones.
- **ExpressRoute FastPath.** Sends data-plane traffic past the virtual network gateway to remove it as a bottleneck. It needs specific gateway SKUs, and support for peered networks, private endpoints and user-defined routes depends on the circuit type. See [Hybrid connectivity](#/hybrid-connectivity).
- **Outbound ports.** Source network address translation port exhaustion looks like intermittent connection failures under load. Use a NAT gateway and reuse connections.

## Compute performance

- **Choose the family for the constraint.** General purpose for balanced work, compute optimized for CPU-bound work, memory optimized for large in-memory data, storage optimized for local disk throughput, GPU sizes for accelerated work. Arm-based sizes can give a lower cost per unit of work where the software supports them. See [Compute services](#/compute).
- **A VM size caps more than CPU.** It limits disk input/output operations per second (IOPS), disk throughput and network bandwidth. A fast disk on a small VM is throttled to the VM's cap.
- **Disks.** Premium SSD v2 and Ultra Disk let you set capacity, IOPS and throughput separately and change them without downtime. Premium SSD ties performance to size, with bursting on smaller disks.
- **Burstable SKUs and credit exhaustion.** B-series VMs and burstable database tiers bank CPU credits while idle. When the credits are spent, the VM is throttled back to its base CPU performance until it accumulates more. Good for development and low-duty-cycle services. A trap for production with sustained load, because the slowdown arrives at the worst moment and looks like an application fault.
- **Cold starts.** A platform scaled to zero must start an instance for the first request.

| Platform | Cold start source | Mitigation |
| --- | --- | --- |
| Functions Flex Consumption | Scale from zero | Always-ready instances for the functions that need it |
| Functions Premium | None at minimum | One instance is always running. Prewarmed instances cover scale-out |
| Container Apps | Zero replicas, image pull, application start | Minimum replicas of one or more, small images, a registry near the environment, start-up probes that allow for real start time |
| App Service | Restart, deployment, scale-out | Deployment slot warm-up, health checks, automatic scaling with prewarmed instances |
| Azure SQL serverless | Auto-pause | Retry on first connection, or turn auto-pause off for user-facing databases |

## Asynchronous and background processing

- **Do not block request threads.** Synchronous I/O holds a thread for the whole wait and exhausts the pool under concurrency while CPU sits idle. Use asynchronous I/O end to end.
- **Take long work off the request path.** Accept the request, queue the work, return at once and report status separately. This is the Asynchronous Request-Reply pattern.
- **Run background work on its own compute.** Heavy jobs on the web tier slow user requests. Separate workers scale on queue length and fail without taking the front end down.
- **Design for at-least-once delivery.** Handlers must be idempotent.
- **Schedule operational tasks away from peaks.** Backups, reindexing, scans and deployments consume the same resources as users. PE:10 covers this.
- Hosting options for jobs are on [Compute services](#/compute) and [Containers](#/containers).

## Performance testing and continuous validation

| Test type | Question it answers |
| --- | --- |
| Load test | Does the system meet its targets at expected peak? |
| Stress test | Where and how does it break beyond peak? |
| Spike test | Does scaling react in time to a sudden jump? |
| Soak test | Does it degrade over hours: leaks, pool exhaustion, credit exhaustion? |
| Scale-unit test | What is the measured capacity of one unit? |

**Azure Load Testing** is the managed load generator. It runs Apache JMeter and Locust scripts and quick URL-based tests, defines pass and fail criteria, runs in continuous integration and delivery (CI/CD) pipelines, correlates client results with server-side metrics from Azure resources, and can test private endpoints by injecting test engines into a virtual network. It bills on virtual user hours.

> [!CHANGED]
> Azure Load Testing is now part of **Azure App Testing**, alongside Playwright Workspaces for functional browser tests. The documentation moved under App Testing, and the service gained AI-assisted test authoring through GitHub Copilot in Visual Studio Code. Microsoft Playwright Testing was retired on March 8, 2026 in favor of Playwright Workspaces. Source: [What is Azure App Testing?](https://learn.microsoft.com/en-us/azure/app-testing/overview-what-is-azure-app-testing).

Profiling and monitoring:

- **Instrument with OpenTelemetry.** Microsoft recommends the OpenTelemetry-based distros for Application Insights. End-to-end traces show time per hop, which is what a latency budget is checked against.
- **Profile, do not guess.** The .NET Profiler and Code Optimizations in Application Insights identify hot code paths from production traces. Live metrics shows the effect of a change in near real time.
- **Measure from outside.** Availability tests give response time from several locations. Standard tests are the current type. URL ping tests retire on September 30, 2028.
- **Mind the telemetry itself.** Sampling keeps cost and overhead down. Keep failures and slow requests.

Continuous validation:

- Make a performance test a release gate with thresholds from the targets.
- Test against production-sized data. Many problems appear only when tables are large.
- Track the 95th and 99th percentiles per flow in production and alert on regression, not only on outage.
- Re-run scale-unit tests when the architecture or a major dependency changes.
- Have a plan for live issues, which PE:11 requires: who is called, what can be scaled or shed, and how the cause is captured before it is cleared.

## Performance of AI workloads

Model calls behave differently from ordinary API calls. Latency is measured as time to first token, which is what a user perceives when streaming, and as generation speed in tokens per second, which sets the total time. Microsoft's guidance lists the main factors as the model, the number of prompt tokens, the number of tokens generated and the overall load on the deployment. Output length dominates total time, so cap generated tokens and ask for concise output. Streaming does not shorten the total but improves perceived responsiveness. Content filtering adds latency as well as safety. Standard deployments share capacity and have no latency commitment, so response times vary with load. Provisioned throughput gives allocated capacity with a defined latency target per model and is the option when consistent latency matters, with spillover to a standard deployment for bursts above the provisioned amount. Priority processing is a pay-as-you-go option with a latency target, selected per request. Throttling shows up as 429 responses against a tokens-per-minute quota, and the fix is rate shaping at a gateway, not more application instances. Retrieval, reranking and agent tool calls each add their own hop to the budget. See [Models, deployment types and capacity](#/ai-models) and [AI workload architecture](#/ai-architecture).

## Trade-offs with cost and reliability

> [!TRADEOFF]
> Performance is bought with money, complexity or both. State which, and how much.

| Decision | Performance gain | Cost effect | Reliability effect |
| --- | --- | --- | --- |
| Higher minimum instance count or warm capacity | No cold start, faster reaction | Idle capacity billed | Better: more headroom |
| Aggressive scale-in | None | Saves money | Worse: flapping, less margin for instance loss |
| Larger SKU "to be safe" | Hides the bottleneck | Permanent overspend | Neutral, and a single large instance is a single point of failure |
| Caching | Large on read paths | Usually saves by offloading the store | New dependency. Stale data. Cold-cache load after failover |
| Multi-region for latency | Lower latency for distant users | Roughly doubles fixed costs | Better if done as active-active. Adds consistency work |
| Queue-based load leveling | Protects the constrained tier | Small added cost | Better: absorbs spikes. Adds a stateful component |
| Premium disks, databases or networking | Real if that resource is the constraint | Higher rate | Often better service-level agreements |
| Provisioned throughput for models | Consistent latency | Billed whether used or not | Better predictability |

Cost detail is on [Cost optimization](#/cost-optimization). Reliability detail is on [Reliability fundamentals](#/reliability-fundamentals).

## Performance antipatterns

Microsoft's catalog names ten performance antipatterns: Busy Database, Busy Front End, Chatty I/O, Extraneous Fetching, Improper Instantiation, Monolithic Persistence, No Caching, Noisy Neighbor, Retry Storm and Synchronous I/O. Each is described with detection and fixes on [Antipatterns](#/antipatterns). Use them as a checklist when reading a design or a trace. Most production performance incidents are one of these ten.

## Common mistakes in proposed designs

- **"It will autoscale"** with no metric, thresholds, limits, start-up time or test.
- **No numeric targets**, or targets stated as averages.
- **Autoscale on average CPU only**, for a workload limited by memory, connections or a downstream quota.
- **No maximum instance count**, or a maximum the database cannot serve connections for.
- **Scaling the application tier when the database is the constraint.**
- **Session state in memory with affinity enabled**, described as stateless.
- **Scale to zero on a user-facing path** with no view on cold start.
- **Burstable SKUs for steady production load.**
- **A cache with no invalidation story**, or one the system cannot run without.
- **Per-user responses cached at a shared layer** without the user in the key.
- **Every flow through a central firewall**, with no latency budget for the hop.
- **Synchronous calls across regions** inside a request path.
- **A new HTTP, database or Redis client per request.**
- **Load test against an empty database**, or no load test at all.
- **Azure Cache for Redis, Front Door (classic) or another retiring service** in a new design.

> [!REVIEW]
> Questions to ask about any proposed design:
>
> - What are the response time targets per critical flow, at which percentile, at what load?
> - What is the latency budget per hop, and which hops are sequential?
> - Which component saturates first under load, and how do you know?
> - For each tier: does it scale up or out, on which signal, between which limits, and how long does a new instance take to be ready?
> - Which instances hold state, and what happens to it on scale-in or instance loss?
> - What stops a spike from overwhelming the database or a downstream API?
> - What is cached, at which layer, for how long, and what invalidates it? What happens when the cache is empty?
> - How many database connections exist at maximum scale-out, against what limit?
> - Does any request path cross a region, a central firewall or an on-premises hop? What does that add?
> - Which components use burstable or consumption tiers, and what is the behavior when credits run out or after idle?
> - What was load tested, with what data volume, and what was the result against the targets?
> - How will a performance regression be detected after release, and who responds?
> - For AI features: what are the time to first token and total response time targets, and what is the plan when the model endpoint throttles?

## Triage tree

Start from the symptom when a workload is already slow.

{{tree:performance-triage}}

Related: [Cloud design patterns](#/patterns), [Antipatterns](#/antipatterns), [all decision trees](#/trees).

## Sources

- [Performance Efficiency pillar overview](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/)
- [Performance Efficiency design principles](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/principles)
- [Design review checklist for Performance Efficiency](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/checklist)
- [Performance Efficiency tradeoffs](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/tradeoffs)
- [Architecture strategies for defining performance targets](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/performance-targets)
- [Architecture strategies for capacity planning](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/capacity-planning)
- [Architecture strategies for optimizing scaling and partitioning](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition)
- [Architecture strategies for performance testing](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/performance-test)
- [Architecture strategies for optimizing data performance](https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/optimize-data-performance)
- [Performance antipatterns for cloud applications](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/)
- [Autoscaling guidance](https://learn.microsoft.com/en-us/azure/architecture/best-practices/auto-scaling)
- [Overview of autoscale with Azure Virtual Machine Scale Sets](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-autoscale-overview)
- [Use predictive autoscale to scale out before load demands](https://learn.microsoft.com/en-us/azure/azure-monitor/autoscale/autoscale-predictive)
- [Standby pools for Virtual Machine Scale Sets](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/standby-pools-overview)
- [Automatic scaling in Azure App Service](https://learn.microsoft.com/en-us/azure/app-service/manage-automatic-scaling)
- [Set scaling rules in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/scale-app)
- [Reducing cold-start time on Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/cold-start)
- [Scaling options for applications in AKS](https://learn.microsoft.com/en-us/azure/aks/concepts-scale)
- [Node auto-provisioning in AKS](https://learn.microsoft.com/en-us/azure/aks/node-auto-provisioning)
- [Azure Functions scale and hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale)
- [Event-driven scaling in Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/event-driven-scaling)
- [Serverless compute tier for Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/serverless-tier-overview)
- [Hyperscale service tier](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tier-hyperscale)
- [Provisioned throughput with autoscale in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/provision-throughput-autoscale)
- [Partitioning and horizontal scaling in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/partitioning)
- [Consistency levels in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels)
- [Azure Cosmos DB integrated cache](https://learn.microsoft.com/en-us/azure/cosmos-db/integrated-cache)
- [Deployment Stamps pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/deployment-stamp)
- [Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling)
- [Asynchronous Request-Reply pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/asynchronous-request-reply)
- [Caching guidance](https://learn.microsoft.com/en-us/azure/architecture/best-practices/caching)
- [Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)
- [What is Azure Managed Redis?](https://learn.microsoft.com/en-us/azure/redis/overview)
- [Azure Managed Redis architecture](https://learn.microsoft.com/en-us/azure/redis/architecture)
- [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/retirement-faq)
- [Caching with Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [Traffic acceleration in Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-traffic-acceleration)
- [Add caching to improve performance in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-cache)
- [Enable semantic caching for LLM APIs in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/azure-openai-enable-semantic-caching)
- [Azure network round-trip latency statistics](https://learn.microsoft.com/en-us/azure/networking/azure-network-latency)
- [Accelerated Networking overview](https://learn.microsoft.com/en-us/azure/virtual-network/accelerated-networking-overview)
- [Proximity placement groups](https://learn.microsoft.com/en-us/azure/virtual-machines/co-location)
- [About ExpressRoute FastPath](https://learn.microsoft.com/en-us/azure/expressroute/about-fastpath)
- [Azure Firewall performance](https://learn.microsoft.com/en-us/azure/firewall/firewall-performance)
- [Virtual machine sizes overview](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/overview)
- [B-series CPU credit model](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/b-series-cpu-credit-model)
- [Virtual machine and disk performance](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-performance)
- [Azure managed disk types](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-types)
- [What is Azure App Testing?](https://learn.microsoft.com/en-us/azure/app-testing/overview-what-is-azure-app-testing)
- [What is Azure Load Testing?](https://learn.microsoft.com/en-us/azure/app-testing/load-testing/overview-what-is-azure-load-testing)
- [Application Insights overview](https://learn.microsoft.com/en-us/azure/azure-monitor/app/app-insights-overview)
- [Application Insights availability tests](https://learn.microsoft.com/en-us/azure/azure-monitor/app/availability)
- [Azure OpenAI in Microsoft Foundry Models performance and latency](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/latency)
- [Provisioned throughput for Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/provisioned-throughput)
