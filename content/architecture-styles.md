# Architecture styles and design principles

Use this page to decide which architecture style a workload should follow, to judge whether a proposed style fits the problem and the team, and to check a design against the Azure Architecture Center design principles. It also covers the monolith versus microservices question, multitenancy basics and mission-critical basics.

## How the Architecture Center frames application design

The Azure Architecture Center application architecture guide sets out an order of decisions. Follow the same order in a review, because a wrong decision early makes the later ones irrelevant.

```mermaid
flowchart LR
  s1["Step 1: organizational standards and landing zone"] --> s2["Step 2: Well-Architected priorities"]
  s2 --> s3["Step 3: architecture style and data store models"]
  s3 --> s4["Step 4: design patterns"]
  s4 --> s5["Step 5: technology choices"]
  s5 --> s6["Step 6: reference architectures"]
  s6 --> s7["Step 7: service guides"]
```

Points the guide makes that matter in reviews:

- You do not need a specific style, such as microservices, to build well on Azure. The guide says so directly.
- The organization's adoption strategy should not decide the architecture style, but it can constrain technology choices and security boundaries. See [Governance and landing zones](#/governance-landing-zones).
- Well-Architected Framework priorities should inform the style choice and narrow the technology choices. See [Well-Architected Framework](#/waf-overview).
- Decide data store models together with the style, because state management is where styles differ most.

## Architecture styles at a glance

A style is a family of architectures that share characteristics. The Architecture Center currently documents six. Each style is a set of constraints: follow the constraints and certain properties emerge, break them and you get the costs of the style without its benefits.

| Style | How dependencies are managed | Domain it suits | Team and operations maturity needed | Scale model | Typical Azure services |
| --- | --- | --- | --- | --- | --- |
| N-tier | Horizontal tiers, usually one subnet per tier | Traditional business domain, low update frequency | Low. Familiar to most teams | Scale each tier out behind a load balancer | Virtual machine scale sets, Load Balancer, Application Gateway, App Service, Container Apps, SQL Server or a managed database |
| Web-queue-worker | Web front end and background worker decoupled by a queue | Fairly simple domain with some long-running or resource-intensive work | Low to medium | Scale front end and worker independently | App Service, Functions, Container Apps, Queue Storage or Service Bus, Azure Managed Redis, Front Door, SQL Database, Cosmos DB |
| Microservices | Vertically decomposed services that call each other through APIs | Complicated domain, frequent change, many teams | High. Mature DevOps is a prerequisite | Scale each service independently | Azure Kubernetes Service (AKS), Container Apps, API Management, Service Bus, Event Hubs, a data store per service |
| Event-driven | Producers and consumers decoupled by event channels | Real-time processing, Internet of Things (IoT), many subsystems reacting to the same events | Medium to high. Asynchronous debugging skills needed | Scale consumers and partitions | Event Grid, Event Hubs, Service Bus, IoT Hub, Functions, Stream Analytics |
| Big data | Split a huge dataset into chunks and process in parallel | Batch and real-time analytics, machine learning on large data | Specialized data engineering skills | Scale-out processing over a data lake | Microsoft Fabric, Data Lake Storage, Event Hubs, Stream Analytics, Data Factory, Azure Machine Learning, Power BI |
| Big compute | Distribute tasks across hundreds or thousands of cores | Simulation, risk modeling, rendering, engineering analysis | Specialized high-performance computing (HPC) skills | Burst to many cores, then scale to zero | Azure Batch, HPC Pack on virtual machines, HPC virtual machine families with remote direct memory access networking |

> [!NOTE]
> Styles combine. A common shape is a web-queue-worker or microservices application that uses event-driven integration between parts and feeds a big data platform. Classify each bounded part of the system, not the whole estate, and ask whether the benefits outweigh the challenges for that part.

### N-tier

Logical layers (presentation, business logic, data access) deployed on physically separate tiers. A higher layer calls a lower layer, never the reverse. Layering can be closed (call only the next layer down) or open (call any lower layer).

- **Best fit:** Migrating an existing layered application with minimal change. Applications that span on-premises and cloud. Requirements that are still evolving. Teams new to cloud design.
- **Avoid when:** Features must ship independently and often. Different parts of the application have very different scale or availability needs. The middle tier would only pass create, read, update and delete calls through.
- **Pros:** Portable between cloud and on-premises. Short learning curve. Low re-architecture cost. Works with mixed Windows and Linux estates.
- **Cons and trade-offs:** The application deploys as a unit, so one change redeploys everything. A pass-through middle tier adds latency and no value. Strict tier-by-tier communication costs latency; relaxed communication increases coupling. Network security becomes hard to manage in large systems. Testing and monitoring span several tiers.
- **Typical Azure services:** On infrastructure: virtual machine scale sets per tier, load balancers between tiers, a subnet and network security group per tier, a web application firewall in front, Azure Bastion for administration, a replicated database tier. Microsoft's guidance is to use virtual machines only when migrating with minimal refactoring and otherwise to use managed services such as App Service or Container Apps, with managed caching, messaging and data services where possible.
- **Reliability:** Availability is the product of every tier in the request path, and the database tier is usually the limiting part. Each tier needs at least two instances across zones. Decouple tiers with asynchronous messaging where a tier can lag.
- **Cost model:** Mostly fixed. You pay for a minimum instance count per tier all day. Autoscaling helps on stateless tiers only. Rehosting cost is low; running cost is not optimized.
- **Operations:** If hosted on virtual machines, you own patching, images and scale set health. Releases are large and infrequent, so each one carries more risk.

### Web-queue-worker

A web front end handles requests. A worker handles long-running or resource-intensive work. They communicate through a message queue. Both are stateless; session state goes in a distributed cache. The worker is optional.

- **Best fit:** A relatively simple domain with some background processing. Teams that want managed platform services over infrastructure. Most line-of-business web applications and many first versions of products.
- **Avoid when:** The domain is complex enough that front end and worker will each grow into a large monolith. Many teams need to release independently.
- **Pros:** Easy to understand, deploy and manage. Clear separation of responsibilities. The queue decouples the front end from slow work. Front end and worker scale independently.
- **Cons and trade-offs:** Without discipline both components become monolithic. Shared schemas and code between front end and worker create hidden dependencies. A front end can fail after writing to the database and before sending the message, which leaves work undone; the Architecture Center points to the transactional outbox pattern for this.
- **Typical Azure services:** App Service for the front end, Functions for the worker, Queue Storage or Service Bus for the queue, Azure Managed Redis for session state, Front Door Standard or Premium for caching static content, SQL Database and Cosmos DB for data. AKS or Container Apps can host both parts.
- **Reliability:** The queue absorbs spikes and lets the worker fail and retry without user impact, provided messages are idempotent and there is a dead-letter path. The synchronous path still depends on the web tier and the database.
- **Cost model:** Low baseline. Platform as a service plans for the front end, consumption or shared plans for the worker. Put web and worker on separate plans if they must scale independently, and use separate plans for production and test.
- **Operations:** The lowest operational burden of the application styles. Deployment slots give simple swap-based releases. Watch queue length and message age as the main health signals for the worker.

See [Messaging and eventing](#/messaging) for the queue choice and [Compute services](#/compute) for hosting.

### Microservices

A collection of small, autonomous services. Each implements one business capability inside a bounded context, owns its data, is deployed independently and exposes a well-defined API. Supporting components include an orchestrator, an API gateway, message-oriented middleware and an observability stack.

- **Best fit:** A complicated domain that changes often. Several teams that need to release on their own schedules. Parts of the system with clearly different scale, technology or resilience needs. An organization that already runs automated pipelines, distributed tracing and on-call.
- **Avoid when:** The team is small or lacks distributed-systems experience. Domain boundaries are not yet understood. Transactions need strong consistency across what would become several services. There is no mature DevOps practice. See the next section.
- **Pros:** Independent deployment and rollback. Small, focused teams and code bases. Freedom to choose technology per service. Fault isolation if callers handle failure correctly. Independent scaling and higher density on an orchestrator. Schema changes affect one service.
- **Cons and trade-offs:** The system as a whole is more complex than the equivalent monolith. Service discovery, data consistency and interservice communication all become design problems. Testing across service dependencies is hard. Decentralization can lead to too many languages and frameworks. Chatty calls and long dependency chains add latency. Each service persists its own data, so consistency across services is eventual. Versioning must stay backward and forward compatible. Microsoft's guidance is to evaluate honestly whether the team has the skills.
- **Typical Azure services:** AKS or Container Apps for orchestration, API Management or an ingress gateway at the edge, Service Bus or Event Hubs for asynchronous messaging, a data store per service, Azure Monitor with OpenTelemetry for tracing. Dapr and service meshes handle cross-cutting concerns such as mutual TLS and retries.
- **Reliability:** Fault isolation is a benefit only if every caller implements timeouts, retries, circuit breakers and bulkheads. Otherwise a chain of synchronous calls is less available than a monolith, because the availability of the chain is the product of its links. Prefer asynchronous communication between services.
- **Cost model:** A higher fixed floor than other styles: cluster or environment baseline, gateway, messaging, per-service data stores and a large telemetry volume. Density on shared compute recovers some of it. Engineering time on platform and pipelines is a real cost.
- **Operations:** The heaviest burden. Many pipelines, many deployables, distributed tracing with correlation, contract testing, platform upgrades. Standardize logging, monitoring and deployment across services even if teams are autonomous.

Antipatterns the Architecture Center lists and that appear in proposals: service boundaries drawn without domain analysis, services sharing a database or common libraries, database entities published as events, services exposed directly to consumers without a gateway, domain logic in the gateway, configuration baked into services, and avoiding data duplication at all costs.

See [Containers: AKS, Container Apps and more](#/containers) and [Choose a container platform](#/tree/container-platform).

### Event-driven architecture

Event producers emit events, event channels carry them, and consumers react in near real time. Producers do not know which consumers exist. Two delivery models: publish-subscribe (events are pushed to subscribers and not replayable) and event streaming (events are written to an ordered, durable log that consumers read at their own position and can replay). Two topologies: broker (no central coordinator, highly decoupled) and mediator (an orchestrator controls the flow and holds state).

- **Best fit:** Several subsystems must process the same events. Real-time processing with minimal lag. Complex event processing such as pattern matching or windowed aggregation. High volume and velocity, as in IoT. Producers and consumers need independent scale and reliability goals.
- **Avoid when:** Simple request-response meets the latency and throughput needs. Business transactions need strong consistency across services. The team has not operated asynchronous distributed systems. The Architecture Center lists all three as reasons the style may not suit.
- **Pros:** Producers and consumers are decoupled. No point-to-point integrations; new consumers are added without changing producers. Highly scalable and elastic. Each subsystem has its own view of the event stream.
- **Cons and trade-offs:** Guaranteed delivery, ordering and exactly-once processing need explicit design. Data across services is eventually consistent. Error handling is asynchronous and needs dead-letter handling and compensating transactions. Tracing a business transaction across decoupled components is harder and must be designed in from the start with correlation identifiers. Event schemas evolve while producers and consumers deploy independently. Too many fine-grained events overwhelm the system; too few force consumers to inspect payloads. Events are visible to more components than a request is, so payload content is a security concern.
- **Typical Azure services:** Event Grid for publish-subscribe, Event Hubs (including the Kafka endpoint) for streaming, Service Bus where consumers need queue semantics, IoT Hub for device ingestion, Functions for simple event processing, Stream Analytics for complex event processing.
- **Reliability:** Good fault isolation: a failed consumer does not stop producers. Durability depends on the channel. A stream lets a consumer recover by replay; plain publish-subscribe does not. Consumers must be idempotent. The broker topology has no owner of a multistep transaction, so recovery of a half-finished process needs to be designed; the mediator topology gives control at the price of a component that can become a bottleneck.
- **Cost model:** Mostly consumption or throughput based, so cost follows event volume. Streaming platforms have a provisioned floor. Large payloads raise transport cost; keys-only payloads shift cost to lookups.
- **Operations:** Monitor lag, dead-letter depth and schema compatibility. Testing end-to-end behavior needs more deliberate strategies than synchronous systems.

See [Messaging and eventing](#/messaging) and [Choose a messaging service](#/tree/messaging-selection).

### Big data

Ingestion, storage, processing and analysis of data that is too large or complex for a traditional database. Components: data sources, a data lake, batch processing, real-time processing, an analytical data store, analysis and reporting, actions and alerting, and orchestration. The Architecture Center treats IoT as a specialized subset.

- **Best fit:** Acting on data as it is generated. Volumes too large for a traditional database. Transforming unstructured data for analysis. Machine learning on large datasets.
- **Avoid when:** The data fits comfortably in an operational database with a reporting replica. The need is application integration, not analytics.
- **Pros:** Parallelism gives performance at volume. Components scale out elastically. The same components serve IoT and business intelligence. Microsoft Fabric packages many of the components as software as a service; you can also assemble managed services.
- **Cons and trade-offs:** Specialized skills and frameworks. A central data lake concentrates sensitive data, so access control and early scrubbing of sensitive data are design tasks. Pipelines and schemas need governance.
- **Typical Azure services:** Microsoft Fabric (OneLake, pipelines, Real-Time Intelligence), Data Lake Storage, Event Hubs, IoT Hub, Stream Analytics, Data Factory, SQL Database, Cosmos DB, Azure Machine Learning, Power BI.
- **Reliability:** Batch paths tolerate failure through reruns and checkpoints, so the targets are freshness and completeness more than uptime. Streaming paths need durable ingestion. The lake is the system of record for analytics, so its redundancy and recovery matter most.
- **Cost model:** Dominated by compute time for processing and by storage volume and tiering. The guide's advice is to balance node count against job duration and to separate resources per workload so that one job does not starve another.
- **Operations:** Pipeline orchestration, data quality checks, partition and file format management, capacity monitoring.

See [Analytics platforms](#/analytics) and [Choose an analytics platform](#/tree/analytics-platform).

### Big compute

Large-scale workloads that need hundreds or thousands of cores. Work is split into discrete, finite tasks. Tasks are either independent (run in parallel with no interaction) or tightly coupled (exchange intermediate results and need low-latency networking).

- **Best fit:** Simulations, financial risk modeling, rendering, engineering stress analysis, drug design. Computations too large or slow for one machine, or small computations run thousands of times.
- **Avoid when:** The workload is interactive or always on. The work cannot be divided into tasks.
- **Pros:** High performance through parallel processing. Access to specialized hardware and high-speed networks. Capacity is provisioned for the job and released afterwards.
- **Cons and trade-offs:** Managing the virtual machine infrastructure. Provisioning thousands of cores in time. For tightly coupled tasks, more cores give diminishing returns, so the optimum needs experiments.
- **Typical Azure services:** Azure Batch as the managed option (pools, scheduling, autoscale). HPC Pack on virtual machines for existing clusters, either fully in Azure or bursting from on-premises over ExpressRoute or a virtual private network. HPC virtual machine families with InfiniBand for tightly coupled work.
- **Reliability:** The application does not need to run continuously, but the scheduler must handle node failures and task retries. Checkpoint long tasks. Regional capacity for specialized sizes is the practical risk, so plan quota and capacity ahead.
- **Cost model:** Bursty. Cost is cores multiplied by time, so scaling to zero between jobs and using discounted interruptible capacity for independent tasks are the main levers.
- **Operations:** Job scheduling, quota management, image and application packaging, data movement to and from storage.

The Well-Architected Framework HPC workload guide adds design strategies for this style. See [Well-Architected Framework](#/waf-overview).

## Monolith, modular monolith or microservices

The Architecture Center does not list "modular monolith" as a style. Its position is still clear from the pages around it: no specific style is required for cloud workloads, microservices need mature development and DevOps practices, overly granular services add complexity, and it is sometimes better to relax a constraint than to chase purity. Reliability item RE:01 in the Well-Architected Framework asks for the simplest design that meets requirements. The comparison below is field experience built on those statements.

| Option | What it is | Best fit | What you give up |
| --- | --- | --- | --- |
| Monolith | One deployable, one database, little internal structure | Small application, short life, one team | Maintainability as it grows. Becomes the "big ball of mud" the guide warns about |
| Modular monolith | One deployable with enforced internal module boundaries, each module owning its tables or schema, modules communicating through defined interfaces or in-process events | One to three teams, a domain that is still being learned, a need for transactional consistency, a platform as a service host | Independent deployment and independent scaling of modules. Requires discipline to keep boundaries |
| Microservices | Many deployables, a data store per service, network calls between them | Many autonomous teams, well-understood bounded contexts, divergent scale or release needs, platform engineering in place | Simplicity, strong consistency, low fixed cost, easy debugging |

When microservices are the wrong answer:

- **One team owns everything.** Independent deployment solves a coordination problem between teams. One team does not have that problem and pays the full cost anyway.
- **Boundaries are guesses.** Moving a boundary inside a modular monolith is a refactoring. Moving it between services is a migration with data.
- **The services share a database.** This is the distributed monolith: network latency and partial failure with none of the independence. The Architecture Center lists shared schemas as a cause of coupling.
- **Every request fans out synchronously across many services.** Availability and latency are now worse than in-process calls.
- **The stated reason is scale.** A stateless modular monolith on App Service or Container Apps scales out horizontally. Microservices are for scaling parts differently, and for scaling teams.
- **There is no pipeline, tracing or on-call maturity.** The style's own page says a mature DevOps culture is required.

A modular monolith on a platform as a service host, with a queue and a worker for slow work, is a legitimate target architecture, not a compromise. It is the web-queue-worker style with internal modularity. If one module later needs independent scale or release, extract that module using the strangler fig pattern. See [Cloud design patterns](#/patterns).

> [!TRADEOFF]
> Microservices trade simplicity, consistency and fixed cost for team autonomy and independent change. If the proposal cannot name the teams that need the autonomy, or the modules that need different scale, the trade is not buying anything.

{{tree:architecture-style}}

## Design principles for Azure applications

The Architecture Center publishes ten design principles, now grouped as core, operational and strategic. The table gives what each means in practice and what a violation looks like in a proposed design.

| Principle | Group | What it means in practice | What violating it looks like |
| --- | --- | --- | --- |
| Design for self-healing | Core | Retry transient faults, expose health endpoints, use circuit breakers and bulkheads, level load with queues, fail over, degrade gracefully, throttle abusive clients, test with fault injection | No timeout or retry policy stated. One slow dependency can exhaust threads for the whole application. No behavior defined for when a dependency is down |
| Make all things redundant | Core | Remove single points of failure with multiple instances, zones, replicas and, where justified, regions. Match redundancy to business requirements. Fail over automatically, fail back manually | A single instance of anything on a critical path. Multi-region compute with a single-region database. A failover design that was never tested |
| Minimize coordination | Core | Decouple components with asynchronous messaging, accept eventual consistency where the business allows, make operations idempotent, prefer optimistic concurrency | Distributed transactions across services. A shared lock or shared schema that every service touches. Synchronous chains for work that could be queued |
| Design to scale out | Core | Stateless instances, no session affinity, autoscale on live metrics, design for scale-in as well as scale-out, find the real bottleneck first | Sticky sessions or in-memory state. "Scale up the database" as the only plan. Scale rules without tested limits |
| Partition around limits | Core | Partition data, queues and compute to stay inside service and subscription limits, and choose partition keys that avoid hot spots | A design that reaches a documented service limit at projected load. A partition key with a few dominant values |
| Design for operations | Operational | Make everything observable, use distributed tracing with correlation, standardize logs and metrics, automate management tasks, treat configuration as code | No telemetry design. Each component logging in its own format. Manual deployment steps |
| Use managed services | Operational | Prefer platform as a service to infrastructure as a service to reduce operational work and gain built-in scaling | Virtual machines running software that exists as a managed service, with no stated reason such as a required feature or license |
| Use an identity service | Operational | Use a managed identity platform such as Microsoft Entra ID instead of building or operating your own. Treat stored credentials as a liability | A custom user table with password hashes. Shared service accounts and keys where managed identities are available |
| Design for evolution | Strategic | High cohesion and loose coupling, encapsulated domain knowledge, versioned open interfaces, contract tests, independent deployment where it is justified | Domain logic in a gateway. Clients enforcing business rules. An API change that requires every consumer to deploy at the same time |
| Build for the needs of the business | Strategic | Define recovery time and recovery point objectives, service-level objectives, functional and nonfunctional requirements, growth and cost model before choosing technology | A design with no stated targets. Reliability or scale far beyond, or below, what the business asked for |

> [!CHANGED]
> The list has changed since many architects learned it. "Use an identity service" is now one of the ten. The former principle about using the best data store for the job is no longer in the list, and its old address redirects to the Architecture Center databases section. The overview page also links failure mode analysis from the Well-Architected Framework alongside the strategic principles.

How to use the principles in a review: they are faster than the full Well-Architected checklists for a first pass. Read the design once per principle and write down the first violation you find. Then go to the pillar checklists for depth. See [Antipatterns](#/antipatterns) for the performance antipatterns that often accompany these violations.

## Technology choices

After the style and the patterns, the guide moves to technology choices and names compute, data stores, messaging and AI as the central ones for most cloud applications. Its technology choices overview then indexes comparison articles and decision trees by category. Use the pages and trees in this guide in the same order.

| Decision | What the Architecture Center asks you to settle | In this guide |
| --- | --- | --- |
| Compute | The hosting model for application code: control needed, scaling behavior, deployment model | [Compute services](#/compute), [Choose a compute service](#/tree/compute-selection) |
| Containers | Which container service fits the workload and the team | [Containers: AKS, Container Apps and more](#/containers), [Choose a container platform](#/tree/container-platform) |
| Data stores | Data model, access patterns, scale and consistency requirements, usually more than one store | [Databases and data stores](#/data-stores), [Choose a data store](#/tree/data-store-selection) |
| Storage | Access pattern, performance tier and data type for files, blobs and disks | [Storage](#/storage), [Choose a storage service](#/tree/storage-selection) |
| Messaging | Commands or events, ordering, delivery guarantees, throughput | [Messaging and eventing](#/messaging), [Choose a messaging service](#/tree/messaging-selection) |
| Integration and automation | Code-first or designer-first workflows, API mediation | [APIs, workflows and integration](#/integration), [Choose an integration service](#/tree/integration-service) |
| Networking and load balancing | Global or regional, HTTP or non-HTTP traffic distribution; connectivity between networks | [Load balancing and application delivery](#/load-balancing), [Choose a load balancer](#/tree/load-balancer-selection), [Network topology](#/network-topology) |
| Analytics | Analytical store, batch and stream processing technology | [Analytics platforms](#/analytics), [Choose an analytics platform](#/tree/analytics-platform) |
| AI and machine learning | Model, AI service, vector search, machine learning platform | [Microsoft AI platform landscape](#/ai-overview), [Models, deployment types and capacity](#/ai-models), [Choose an AI build approach](#/tree/ai-build-approach) |
| Identity | Which identity service and hybrid authentication method | [Identity with Microsoft Entra](#/identity) |
| Hybrid | Workload placement, connectivity and operations across datacenters, edge and cloud | [Hybrid connectivity](#/hybrid-connectivity) |

How the style narrows the choices:

- **N-tier** points to virtual machine scale sets or App Service, a relational database and layer 7 load balancing between tiers.
- **Web-queue-worker** points to a platform as a service web host, a queue and a serverless or container worker.
- **Microservices** points to an orchestrator, an API gateway, a broker and polyglot persistence.
- **Event-driven** makes the messaging choice the primary decision.
- **Big data and big compute** move the decision to the analytics platform or the batch scheduler.

> [!TIP]
> In a review, ask for the style first and the service list second. A service list with no stated style usually means the services were chosen by familiarity, and the constraints that make a style work have not been thought about.

## Multitenancy basics

The Architecture Center multitenant guide applies when one solution serves several customers or groups, called tenants. That includes business-to-business and business-to-consumer software as a service, and internal platforms shared by business units. A tenant here is your customer, not a Microsoft Entra tenant.

Start by defining what a tenant is, then choose a tenancy model. The guide describes four.

| Tenancy model | Shape | Strengths | Risks |
| --- | --- | --- | --- |
| Automated single-tenant deployments | A dedicated set of infrastructure per tenant, deployed by automation | Strong data isolation, no noisy neighbors, per-tenant rollout and configuration | Lowest cost efficiency, cost grows linearly with tenants, heavy maintenance without automation |
| Fully multitenant deployments | All tenants share every component | Lowest cost, one deployment to operate | Data separation is your code's job, noisy neighbors, a change affects everyone, shared resources reach scale limits |
| Vertically partitioned deployments | A mix: most tenants on shared deployments, some on dedicated ones, or tenants mapped to regional deployments | Cost benefits for most tenants, isolation or location for those that pay or need it | Code must support both modes, tenant-to-deployment mapping and migration must be managed |
| Horizontally partitioned deployments | Some layers shared, others per tenant, for example a shared application tier with a database per tenant | Mitigates noisy neighbors on the layer that carries the load | Still needs automated per-tenant deployment and management |

Isolation is a trade across security, cost, performance, reliability and responsiveness to individual tenant needs. Shared infrastructure is cheaper but any defect or overload affects every tenant. The guide also asks you to choose a hosting and management model (who owns and operates the resources) and to test the isolation model.

**Deployment stamps.** The deployment stamps pattern deploys several independent copies of the application and its data stores. Each copy, also called a scale unit or cell, serves a set of tenants. Use stamps to get past the scale limits of a single instance, to separate tenants, to place tenants in specific regions and to roll out updates in rings. Stamps implicitly shard data. They need infrastructure as code, a way to route each tenant to its stamp, a way to query across stamps, and capacity monitoring so that a new stamp exists before the current ones fill.

Stamps differ from geodes. A stamp serves a subset of tenants. In the geode pattern any instance can serve any user, which is harder to build.

For vendors, the Well-Architected Framework SaaS workload guide adds business model, billing and operations guidance on top of the multitenant guide.

## Mission-critical basics

A mission-critical workload is one where unavailability or underperformance has significant financial or human cost. Microsoft's mission-critical guidance now lives in the Well-Architected Framework workload section, with reference architectures in the Architecture Center.

The points an architect should carry into a review:

- **Design principles.** Active-active across availability zones and regions where possible. Blast radius reduction and fault isolation. Observed application health and self-healing. Avoidance of unnecessary complexity. Scale-out design with fully automated scale operations. Continuous validation and testing in the pipeline. Managed compute to reduce overhead. Loosely coupled components, automated build and release, and rehearsed recovery.
- **Architecture pattern.** Three resource scopes with different lifetimes. Global resources (traffic distribution, globally replicated state, global monitoring) live as long as the system and must not depend on a single region. Regional stamp resources hold the application, are stateless where possible, are independent of other stamps and are replaced, not repaired. Regional resources, such as regional monitoring, outlive stamps.
- **Scale units.** Stamp throughput is established by testing and limited by the least performant component. A stamp must have headroom for failover load from another stamp.
- **Baselines.** Microsoft publishes a baseline, a baseline with network controls, and a baseline inside Azure landing zones. The baselines use AKS; Container Apps can fit when direct Kubernetes API access is not needed.
- **Cost.** The guidance states that this level of reliability has significant cost trade-offs that are not justified for every workload. Requirements decide.

Do not apply this guidance by default. Classify the workload first with [Classify workload criticality](#/tree/workload-criticality), then see [Reliability fundamentals](#/reliability-fundamentals) and [Disaster recovery strategies](#/dr-strategies).

## Common mistakes

- Choosing microservices for a domain that one team owns and does not yet understand.
- Calling a design microservices when services share a database or deploy together.
- Adopting event-driven integration without idempotent consumers, dead-letter handling or correlation identifiers.
- Publishing database rows as events, which exposes internal structure and couples consumers to it.
- Keeping an N-tier design on virtual machines for a new build when managed platform services would do.
- A web-queue-worker design where the front end writes to the database and the queue without an outbox, so work is silently lost on failure.
- Proposing a big data platform for a reporting need that an operational database replica would meet.
- A multitenant design with no stated tenancy model, or a fully shared model for tenants with contractual isolation requirements.
- Mission-critical patterns applied to a workload with a recovery time objective measured in hours.
- Listing services before stating the style and the requirements.

> [!REVIEW]
> - Which architecture style is this, per bounded part of the system, and why that style?
> - Which constraints of the style does the design follow, and which does it relax on purpose?
> - How many teams will change this system, and do they need to release independently?
> - Where does state live, who owns each data store, and where is consistency eventual?
> - What happens to each critical flow when a dependency is slow or down?
> - Which calls are synchronous, and could any be queued?
> - Has the team operated this style in production before? Who is on call?
> - If multitenant: what is a tenant, which tenancy model is used, and how was isolation tested?
> - Which of the ten design principles does the design violate first?
> - What would this look like as a modular monolith with a queue and a worker, and what would be lost?

## Sources

- [Azure application architecture fundamentals](https://learn.microsoft.com/en-us/azure/architecture/guide/)
- [Architecture styles](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/)
- [N-tier architecture style](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/n-tier)
- [Web-queue-worker architecture style](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/web-queue-worker)
- [Microservices architecture style](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices)
- [Event-driven architecture style](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven)
- [Big data architecture style](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/big-data)
- [Big compute architecture style](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/big-compute)
- [Design principles for Azure applications](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/)
- [Design for self-healing](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/self-healing)
- [Make all things redundant](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/redundancy)
- [Minimize coordination](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/minimize-coordination)
- [Design to scale out](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/scale-out)
- [Partition around limits](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/partition)
- [Design for operations](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/design-for-operations)
- [Use managed services](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/managed-services)
- [Use an identity service](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/identity)
- [Design for evolution](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/design-for-evolution)
- [Build for the needs of business](https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/build-for-business)
- [Technology choices for Azure solutions](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/technology-choices-overview)
- [Choose a compute option for microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/design/compute-options)
- [Architecture for startups](https://learn.microsoft.com/en-us/azure/architecture/guide/startups/startup-architecture)
- [Architect multitenant solutions on Azure](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/overview)
- [Tenancy models for a multitenant solution](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/tenancy-models)
- [Deployment stamps pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/deployment-stamp)
- [SaaS and multitenant solution architecture](https://learn.microsoft.com/en-us/azure/architecture/guide/saas-multitenant-solution-architecture/)
- [Mission-critical workloads](https://learn.microsoft.com/en-us/azure/well-architected/mission-critical/mission-critical-overview)
- [Design principles of a mission-critical workload](https://learn.microsoft.com/en-us/azure/well-architected/mission-critical/mission-critical-design-principles)
- [Architecture pattern for mission-critical workloads on Azure](https://learn.microsoft.com/en-us/azure/well-architected/mission-critical/mission-critical-architecture-pattern)
- [Design review checklist for Reliability](https://learn.microsoft.com/en-us/azure/well-architected/reliability/checklist)
