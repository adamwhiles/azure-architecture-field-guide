# Antipatterns

Use this page to recognize designs that work in a demo and fail under load, during an outage or in an audit, and to decide what to ask for instead. Part 1 covers every entry in Microsoft's performance antipatterns catalog. Part 2 is a set of architecture review antipatterns from field experience.

## How to use this page

A pattern is a practice to apply. An antipattern is a practice to avoid. Microsoft's point about antipatterns is that they usually start as reasonable designs: they pass testing, work at low scale, and degrade as load grows or as features are added. An application moved from on-premises often brings them along, because the latency, cost and failure assumptions were different there.

Two consequences for a reviewer:

- **A design document rarely shows a performance antipattern directly.** You find it by asking how a request flows, how many calls it makes, and what the telemetry shows. Ask for load test results and production traces, not assurances.
- **Performance testing will not catch everything.** Microsoft's position is that performance testing is essential for a baseline, but real user behavior is hard to simulate, so teams must be able to observe and correct problems in production. Check that the instrumentation exists before go-live.

For the fixes, see [Cloud design patterns](#/patterns). For diagnosis of a live problem, see [Performance efficiency](#/performance) and [Triage a performance problem](#/tree/performance-triage).

## Part 1: Microsoft performance antipatterns catalog

The catalog lists ten antipatterns. Eight are code-level and data-access problems, and two (Noisy Neighbor and Retry Storm) are system-level behaviors.

### At a glance

| Antipattern | Microsoft's one-line description | First thing to look for | Primary fix |
| --- | --- | --- | --- |
| Busy Database | Offloading too much processing to a data store | Database compute is high while data traffic is low | Move processing to the application tier |
| Busy Front End | Moving resource-intensive tasks onto background threads | Web tier latency spikes when heavy tasks run | Queue the work to a separate back end |
| Chatty I/O | Continually sending many small network requests | Many small calls per operation in a trace | Batch into fewer, larger requests |
| Extraneous Fetching | Retrieving more data than is needed | Data read from the store far exceeds the response size | Project, filter, aggregate and page in the store |
| Improper Instantiation | Repeatedly creating and destroying objects designed to be shared | Socket or connection exhaustion under load | Share a singleton or a pool |
| Monolithic Persistence | Using the same data store for data with very different usage patterns | One store is the contention point for unrelated operations | Separate data by use and pick a store for each |
| No Caching | Failing to cache data | The same query repeats at high volume | Cache-Aside and HTTP caching |
| Noisy Neighbor | A single tenant uses a disproportionate amount of the resources | Requests fail at random while the tenant's own usage is low | Resource governance per tenant |
| Retry Storm | Retrying failed requests to a server too often | A recovering service is hit by bursts of repeated requests | Bounded retries with backoff, plus Circuit Breaker |
| Synchronous I/O | Blocking the calling thread while I/O completes | Requests queue while threads wait | Asynchronous I/O end to end |

### Busy Database

- **What it looks like:** Stored procedures and triggers that format output, build XML or JSON, or run business logic. The database is treated as a compute tier.
- **Symptoms and telemetry:** A disproportionate decline in throughput and response time for operations that use the database. Monitoring shows significant database processing with little data traffic. On a metered service the consumption charge rises with it.
- **Why it happens:** Processing close to the data is often efficient, so the habit is overextended. Databases are shared and scale up only so far, and scaling out is not trivial.
- **Fix:** Move processing into application tiers that scale out. Keep work the engine is optimized for, such as set-based aggregation. Do not move logic if it would pull far more data over the network.
- **Patterns and services:** Scale-out compute such as Azure App Service or Azure Container Apps for the moved logic. CQRS (Command Query Responsibility Segregation) and Materialized View for heavy read shaping.
- [Busy Database antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/busy-database/)

### Busy Front End

- **What it looks like:** The web tier starts background threads or tasks for CPU-heavy or long-running work in the same process that serves requests. Often a monolith with business logic in the presentation tier.
- **Symptoms and telemetry:** High latency while heavy tasks run. HTTP 500 or 503 responses. Dependent services start to throttle (HTTP 429). The HTTP queue length grows and front-end CPU spikes line up with specific operations.
- **Why it happens:** Offloading to a thread keeps one request responsive, and nobody notices that background work still competes for the same CPU, memory and I/O.
- **Fix:** Put the work on a queue and process it in a separate back end that scales on queue length. Microsoft is explicit that this should not be solved by scaling the front end further.
- **Patterns and services:** Queue-Based Load Leveling, Competing Consumers, Asynchronous Request-Reply, Throttling, Priority Queue. Azure Service Bus with Azure Functions or Container Apps workers. The Web-Queue-Worker architecture style.
- [Busy Front End antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/busy-front-end/)

### Chatty I/O

- **What it looks like:** One query per row (the N+1 problem, often hidden by an object-relational mapper), an API with one operation per property, or a file written in many tiny appends.
- **Symptoms and telemetry:** High latency and low throughput. Traces show a large number of small requests from one operation to the same database, service or file.
- **Why it happens:** Object-oriented habits treat remote resources like local objects. Each call looks cheap in isolation.
- **Fix:** Fetch related data in a single query, design coarser API operations, and buffer file writes. Balance against Extraneous Fetching: fewer calls must not become "fetch everything".
- **Patterns and services:** Gateway Aggregation and Backends for Frontends for chatty clients, Cache-Aside for repeated reads, batch operations in the API.
- [Chatty I/O antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/chatty-io/)

### Extraneous Fetching

- **What it looks like:** Select every column and row, then filter, sort or aggregate in application memory. Unbounded list queries with no paging. Often an overcorrection for Chatty I/O.
- **Symptoms and telemetry:** High latency, low throughput and contention on the data store. HTTP 500 or 503 under load. The volume of data read from the store is far larger than the responses sent to clients. Telemetry can look like Monolithic Persistence.
- **Why it happens:** Fetching whatever might be needed feels safe, and some query code silently evaluates on the client instead of in the database.
- **Fix:** Select only the columns needed, filter and aggregate in the data store, and page unbounded queries with a server-side limit.
- **Patterns and services:** Materialized View, Index Table, CQRS. Horizontal partitioning where different operations use different attributes.
- [Extraneous Fetching antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/extraneous-fetching/)

### Improper Instantiation

- **What it looks like:** A new HTTP client, Service Bus client, Azure Cosmos DB client or Redis connection created for every request and then disposed.
- **Symptoms and telemetry:** Throughput drops or errors rise under load, with exceptions that indicate exhaustion of sockets, database connections or file handles. Memory use and garbage collection increase.
- **Why it happens:** A common belief that connections should be acquired late and released early. These client classes are brokers built to be created once and shared.
- **Fix:** Use a shared singleton or a pool for thread-safe client objects. In .NET, Microsoft recommends IHttpClientFactory for HTTP clients. Do not set per-request properties on a shared instance.
- **Patterns and services:** Azure SDK clients for Service Bus, Cosmos DB and Azure Managed Redis are designed for reuse across the application's lifetime.
- [Improper Instantiation antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/improper-instantiation/)

### Monolithic Persistence

- **What it looks like:** One database holds business records, logs, telemetry, session state, cached data, documents and queued work.
- **Symptoms and telemetry:** The system slows sharply and eventually fails as it runs out of resources such as database connections. Slow periods correlate with one store being used by unrelated operations.
- **Why it happens:** One store is simpler to design and matches the team's skills. It was the norm on-premises.
- **Fix:** Separate data by how it is used and choose a store that fits each data set. Microsoft's example moves logging out of the business database. If limits remain after that, scale up, then consider partitioning.
- **Patterns and services:** Azure Cosmos DB for documents, Azure Managed Redis for transient cached data, a log store for logs. See [Databases and data stores](#/data-stores). Sharding only after separation.
- [Monolithic Persistence antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/monolithic-persistence/)

### No Caching

- **What it looks like:** Every request reads the same reference or slowly changing data from the origin store. No cache tier, and no HTTP cache headers or ETags on APIs.
- **Symptoms and telemetry:** Response times and data store contention rise with concurrent users. Data-access statistics show the same requests repeated at high volume. Costs rise on stores that charge per operation.
- **Why it happens:** No cache is simpler and fine at low load. Teams worry about stale data, or the application came from an environment where latency was not an issue.
- **Fix:** Cache-Aside for read-heavy data, plus Cache-Control and ETag headers for client-side caching. If the cache is unavailable, fall back to the origin, and protect the origin from the resulting surge.
- **Patterns and services:** Cache-Aside, Circuit Breaker, Static Content Hosting. Azure Managed Redis. See [Choose a caching strategy](#/tree/caching-strategy).
- [No Caching antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/no-caching/)

### Noisy Neighbor

- **What it looks like:** A multitenant service where tenants share compute, database throughput or queues with no per-tenant limits. Also your own workload on a shared service tier.
- **Symptoms and telemetry:** As a client: requests fail or slow down at random while your own usage is unchanged. As a provider: spikes in resource use, and failures for a tenant that is not itself consuming much. You need consumption tracked per tenant to see it, for example Cosmos DB request units logged with a tenant identifier.
- **Why it happens:** Pooling resources is the point of multitenancy, and it carries this risk. Tenants rarely intend it.
- **Fix:** As a provider: monitor per tenant, apply quotas and throttling, rebalance tenants across instances, run non-urgent work off-peak, offer reserved capacity, and add shards or stamps. As a client: handle throttling properly, buy reserved or dedicated capacity, or move to a tier with stronger isolation.
- **Patterns and services:** Throttling, Rate Limiting, Bulkhead, Deployment Stamps, Sharding, Priority Queue. Microsoft's examples of stronger isolation include the Service Bus Premium tier.
- [Noisy Neighbor antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/noisy-neighbor/noisy-neighbor)

### Retry Storm

- **What it looks like:** Retry loops with no limit, no delay or a fixed short delay. Retries stacked at several layers of a call chain.
- **Symptoms and telemetry:** Client side: very long response times and telemetry full of repeated attempts. Service side: many requests from the same client in a short period, a service that struggles to recover after a failure, or cascading failures straight after a fix. Microsoft also calls this a thundering herd.
- **Why it happens:** "Retry on failure" is good advice applied without bounds. A request usually stays valid only for a limited time, so retrying forever is pointless as well as harmful.
- **Fix:** Limit attempts and total duration, back off with increasing delays, honor the Retry-After header, use the official SDKs and their retry policies, and add a circuit breaker. Do not retry client errors such as HTTP 400. Services should protect themselves by throttling at a gateway.
- **Patterns and services:** Retry, Circuit Breaker, Bulkhead, Throttling, Rate Limiting. Polly, Dapr or a service mesh for outbound policy. Azure Front Door, Azure Application Gateway or Azure API Management as the protective gateway.
- [Retry Storm antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/retry-storm/)

### Synchronous I/O

- **What it looks like:** Blocking calls for database, HTTP, queue or file operations, or asynchronous calls that are then blocked on. One blocking call can block a whole call chain.
- **Symptoms and telemetry:** The application seems unresponsive at intervals and fails with timeouts or HTTP 500. On the server, requests wait for a free thread, so request queues grow and HTTP 503 appears.
- **Why it happens:** Synchronous code is the intuitive form, and some libraries only offer synchronous methods.
- **Fix:** Use asynchronous I/O from the entry point down. Expect the bottleneck to move: unblocked threads send more concurrent load to shared dependencies.
- **Patterns and services:** Azure SDK asynchronous methods. Asynchronous Request-Reply and Queue-Based Load Leveling when the operation itself is long.
- [Synchronous I/O antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/synchronous-io/)

> [!TIP]
> Several of these come in pairs. Fixing Chatty I/O carelessly creates Extraneous Fetching. Moving logic out of a Busy Database carelessly creates Extraneous Fetching too. Adding retries without bounds to fix transient faults creates a Retry Storm. Ask what the fix does to the neighboring antipattern.

## Part 2: General architecture review antipatterns

> [!NOTE]
> This part is field experience, not a Microsoft catalog. The names are common industry usage. Where Microsoft guidance exists for the correction, it is linked or named. Use it as a checklist of things to look for in diagrams and design documents.

### Structure and coupling

#### Distributed monolith

- **How to spot it:** Many services on the diagram, but they deploy together, share a release train or share libraries that carry domain logic. One feature needs changes in several services.
- **Risk:** The operational cost of microservices with none of the independence. Every deployment is a coordinated one.
- **Correction:** Redraw boundaries around business capabilities and data ownership. If that is not feasible, merge back into a modular monolith and split later along proven seams. See [Architecture styles and design principles](#/architecture-styles).

#### Shared database across services

- **How to spot it:** Several services drawn with arrows to the same database or schema. "Integration" by reading another team's tables.
- **Risk:** Hidden coupling through the schema, contention, no independent scaling or release, and a shared blast radius. It is the Monolithic Persistence antipattern at organization scale.
- **Correction:** One owner per data set. Others read through an API, events or a replicated read model (Materialized View). Use [Choose a data consistency pattern](#/tree/data-consistency-pattern) for the cross-service cases.

#### Synchronous call chains

- **How to spot it:** A request passes through four or five services in sequence, each waiting on the next. No queues or events in the request path.
- **Risk:** Latencies add up and availability multiplies down, so the chain is less available than its weakest member. One slow service exhausts threads upstream.
- **Correction:** Shorten the chain, make non-critical steps asynchronous, and add timeouts, Circuit Breaker and Bulkhead at each hop. Check the composite availability against the target on [Reliability fundamentals](#/reliability-fundamentals).

#### Premature microservices

- **How to spot it:** A new product, a small team and an unsettled domain, with a dozen services, a service mesh and an event backbone in the first design.
- **Risk:** Boundaries drawn before the domain is understood are wrong and expensive to move. Delivery slows under platform work.
- **Correction:** Start with a modular monolith or a few coarse services. Extract a service when there is a measured reason: independent scale, release cadence or team ownership.

#### Over-engineering for scale that will never arrive

- **How to spot it:** Multi-region active-active, sharding, CQRS and event sourcing for a workload with modest, well-known demand. No stated load figures or growth assumptions.
- **Risk:** Cost and complexity bought with no requirement behind them, and more ways to fail. Microsoft's reliability guidance favors simplicity for the same reason.
- **Correction:** Ask for the demand numbers and the business case. Design for known load plus a stated growth margin, and record the trigger that would justify the next step.

### Reliability and disaster recovery

#### Single-region design with a multi-region recovery claim

- **How to spot it:** A recovery time objective (RTO) of minutes or hours for regional loss, while every resource on the diagram is in one region, or the second region holds only backups with no compute, network, DNS or identity plan.
- **Risk:** The stated RTO is unachievable. Capacity in the paired region is not guaranteed at the moment everyone else fails over.
- **Correction:** Either fund a real secondary (warm standby or active-active with data replication and tested failover) or restate the RTO honestly. See [Disaster recovery strategies](#/dr-strategies) and [Choose a disaster recovery strategy](#/tree/dr-strategy).

#### Disaster recovery that has never been tested

- **How to spot it:** A disaster recovery (DR) section with no test date, no runbook owner and no measured recovery time. Backups exist but nobody has restored one.
- **Risk:** Untested recovery fails on missing dependencies: secrets, DNS, firewall rules, quotas, license keys, data that turns out to be inconsistent.
- **Correction:** Schedule failover and restore drills, measure actual RTO and recovery point objective (RPO), and fix what breaks. The Well-Architected Framework asks for regular DR drills and fault injection testing.

#### Retry storms without backoff

- **How to spot it:** Custom retry loops, retries at client, gateway and service layers at once, and no mention of backoff, limits or circuit breaking.
- **Risk:** A brief fault becomes a prolonged outage. See Retry Storm in Part 1.
- **Correction:** One retry owner per call path, exponential backoff with a cap, a retry budget and a circuit breaker. Use [Choose a resilience pattern](#/tree/resilience-pattern).

#### Ignoring service limits and quotas

- **How to spot it:** No mention of subscription quotas, per-resource limits, throttling thresholds or model capacity. Scale assumptions that exceed a documented limit of the chosen tier.
- **Risk:** The design fails at a ceiling during peak or during failover, when a quota increase cannot be obtained in time.
- **Correction:** List the limits that matter for each component, compare them with peak and failover load, request quota in every region you plan to use, and alert before the limit. Limits are a common reason to adopt Deployment Stamps.

### Security and networking

#### Secrets in configuration

- **How to spot it:** Connection strings, keys or passwords in application settings, pipeline variables, container images or source control. Shared access keys where identity-based access is available.
- **Risk:** Credential leakage, no rotation, and no audit trail of who used what.
- **Correction:** Use managed identities wherever the target service supports Microsoft Entra authentication. Keep the remaining secrets in Azure Key Vault and reference them from configuration. See [Data protection and key management](#/data-protection).

#### Treating the cloud network like a data center

- **How to spot it:** Security argued only from the perimeter: "it is on the private network, so it is safe". Flat virtual networks, broad allow rules, every flow forced through one central appliance, and platform services reached over their public endpoints from "trusted" address ranges.
- **Risk:** Lateral movement after a single compromise, a throughput bottleneck and single point of failure at the appliance, and a false sense of safety for identity-based attacks.
- **Correction:** Apply Zero Trust: verify identity explicitly, grant least privilege and assume breach. Segment by workload, use private endpoints for platform services, and inspect only where it adds value. See [Network security and inspection](#/network-security).

### Ownership and operations

#### No ownership for shared platform components

- **How to spot it:** A shared gateway, cluster, message bus or landing zone component with no named owning team, no service-level objective and no change process. Each workload assumes someone else monitors it.
- **Risk:** The shared component becomes everyone's single point of failure and nobody's priority. Changes by one team break others.
- **Correction:** Name an owner, publish objectives and limits, define how tenants are onboarded and throttled, and treat the component as a product. See [Governance and landing zones](#/governance-landing-zones).

### AI workloads

#### No evaluation

- **How to spot it:** A generative AI design with no test data set, no quality or safety metrics and no evaluation step in the release pipeline. Model or prompt changes go straight to production.
- **Risk:** Quality regressions and harmful output are found by users. Model version retirements force changes with no way to compare before and after.
- **Correction:** Build an evaluation set from real tasks, run automated evaluations as a release gate and continuously in production, and re-run them on every model, prompt or retrieval change. Microsoft Foundry provides evaluation and observability tooling. See [AI workload architecture](#/ai-architecture).

#### Unbounded token spend

- **How to spot it:** No per-application or per-user token limits, no budget alerts, no cap on output length or agent iterations, and one shared model deployment for all consumers.
- **Risk:** Runaway cost, and one consumer exhausting the tokens-per-minute quota for everyone (a Noisy Neighbor on the model deployment).
- **Correction:** Put a gateway in front of model endpoints and apply token limits and quotas per consumer, for example with the API Management AI gateway token limit policy. Separate deployments by workload (Bulkhead), set iteration limits, and monitor token metrics. See [Models, deployment types and capacity](#/ai-models).

#### RAG without access trimming

- **How to spot it:** Retrieval-augmented generation (RAG) where the index is built from sources with mixed permissions, and queries run with a single service identity and no per-user filter.
- **Risk:** The assistant reveals content the user could not open in the source system. This is a data breach, not a quality issue.
- **Correction:** Carry permissions into the index and filter at query time with the user's identity, using security filters or the document-level access control features of Foundry IQ (Azure AI Search). Check which of those features are generally available for your source type. Otherwise split indexes by audience. See [RAG and knowledge retrieval](#/ai-rag).

#### Agent with excessive permissions

- **How to spot it:** An agent that acts with a broad service identity, has write access to systems it only needs to read, can call any tool, and has no approval step for irreversible actions.
- **Risk:** Prompt injection or a reasoning error turns into real changes: data deleted, messages sent, money moved.
- **Correction:** Give each agent its own identity with least privilege, prefer acting on behalf of the user where possible, allow-list tools, require human approval for high-impact actions, and log every tool call. See [Agents and orchestration](#/ai-agents).

## Antipatterns mapped to Well-Architected pillars

The mapping shows the pillars each antipattern damages most. The Part 1 rows are an interpretation for review use: Microsoft's catalog frames those ten as performance and scalability problems and does not publish a pillar mapping for them.

| Antipattern | Reliability | Security | Cost Optimization | Operational Excellence | Performance Efficiency |
| --- | --- | --- | --- | --- | --- |
| Busy Database | | | Yes | | Yes |
| Busy Front End | Yes | | | | Yes |
| Chatty I/O | | | Yes | | Yes |
| Extraneous Fetching | | | Yes | | Yes |
| Improper Instantiation | Yes | | | | Yes |
| Monolithic Persistence | Yes | | | | Yes |
| No Caching | | | Yes | | Yes |
| Noisy Neighbor | Yes | Yes | | | Yes |
| Retry Storm | Yes | | | | Yes |
| Synchronous I/O | Yes | | | | Yes |
| Distributed monolith | Yes | | | Yes | |
| Shared database across services | Yes | Yes | | Yes | Yes |
| Synchronous call chains | Yes | | | | Yes |
| Premature microservices | | | Yes | Yes | |
| Over-engineering for scale | | | Yes | Yes | |
| Single region with multi-region claim | Yes | | | | |
| Untested disaster recovery | Yes | | | Yes | |
| Retry storms without backoff | Yes | | | | Yes |
| Ignoring limits and quotas | Yes | | | | Yes |
| Secrets in configuration | | Yes | | Yes | |
| Cloud network as a data center | Yes | Yes | Yes | | Yes |
| No owner for shared components | Yes | | | Yes | |
| AI: no evaluation | Yes | Yes | | Yes | |
| AI: unbounded token spend | Yes | | Yes | | Yes |
| AI: RAG without access trimming | | Yes | | | |
| AI: agent with excessive permissions | | Yes | | Yes | |

## Review questions

> [!REVIEW]
> - Show a trace of the three most important requests. How many downstream calls does each make, and how much data does each fetch?
> - What did the last load test show, at what load, and what was the first component to saturate?
> - Which client objects are created per request? Which calls block a thread?
> - What is cached, where, and for how long? What happens when the cache is unavailable?
> - Who retries, how many times, with what backoff, and what stops the retries?
> - For each data store: who owns it, who else reads or writes it, and what else is stored in it?
> - Which services must be deployed together? If the answer is "most of them", why are they separate?
> - What are the stated RTO and RPO, when was failover last tested, and what was the measured result?
> - Which quotas and limits does peak load approach, including after failover to the secondary region?
> - Where are secrets stored, and which connections still use keys instead of identities?
> - Who owns each shared component, and what are its objectives and limits?
> - For AI features: what is the evaluation set, what limits token use per consumer, how are source permissions enforced at retrieval, and what can the agent change without approval?

Related pages: [Cloud design patterns](#/patterns), [Well-Architected Framework](#/waf-overview), [How to review an architecture](#/review-method), [Checklists and templates](#/checklists).

## Sources

- [Performance testing and antipatterns for cloud applications](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/)
- [Busy Database antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/busy-database/)
- [Busy Front End antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/busy-front-end/)
- [Chatty I/O antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/chatty-io/)
- [Extraneous Fetching antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/extraneous-fetching/)
- [Improper Instantiation antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/improper-instantiation/)
- [Monolithic Persistence antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/monolithic-persistence/)
- [No Caching antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/no-caching/)
- [Noisy Neighbor antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/noisy-neighbor/noisy-neighbor)
- [Retry Storm antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/retry-storm/)
- [Synchronous I/O antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/synchronous-io/)
- [Cloud design patterns](https://learn.microsoft.com/en-us/azure/architecture/patterns/)
- [Transient fault handling](https://learn.microsoft.com/en-us/azure/architecture/best-practices/transient-faults)
- [Azure subscription and service limits, quotas, and constraints](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Architecture strategies for designing a reliability testing strategy](https://learn.microsoft.com/en-us/azure/well-architected/reliability/reliability-test)
- [Architecture strategies for designing a disaster recovery strategy](https://learn.microsoft.com/en-us/azure/well-architected/reliability/disaster-recovery)
- [Architecture strategies for simplicity and efficiency](https://learn.microsoft.com/en-us/azure/well-architected/reliability/simplify)
- [Data considerations for microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations)
- [Managed identities for Azure resources](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview)
- [Zero Trust security in Azure](https://learn.microsoft.com/en-us/azure/security/fundamentals/zero-trust)
- [Architectural considerations for a multitenant solution](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/overview)
- [AI workloads on Azure (Well-Architected Framework)](https://learn.microsoft.com/en-us/azure/well-architected/ai/)
- [Observability in generative AI (Microsoft Foundry)](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability)
- [AI gateway capabilities in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities)
- [Document-level access control in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)
- [What are agent identities? (Microsoft Entra Agent ID)](https://learn.microsoft.com/en-us/entra/agent-id/what-are-agent-identities)
