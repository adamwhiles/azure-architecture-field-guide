# Cloud design patterns

Use this page to decide which cloud design pattern fits a problem, to check whether a design that claims a pattern really pays for it, and to find the Azure features that already implement it. It covers every pattern in the Azure Architecture Center catalog (44 at the time of writing).

## How to use patterns in a review

A pattern is a named trade-off, not a goal. Each one solves a specific problem and charges for it somewhere else: latency, cost, consistency, operational burden or complexity. Microsoft's guidance is to choose a pattern from the problem you need to solve, not from the technology you want to use, and to accept a pattern only when its trade-offs are ones the workload can live with.

In a review, apply three tests to every pattern a design names:

1. **Problem test.** Which measured constraint or failure mode does it address? "We use CQRS" is not a requirement. "Read queries need a shape and scale the write model cannot give" is.
2. **Price test.** What does the design give up, and has the team planned for it (eventual consistency, duplicate messages, an extra hop, a new single point of failure)?
3. **Platform test.** Does an Azure service already provide the behavior? Configure the platform feature before writing custom code. Azure SDK retries, Azure Service Bus sessions, Azure API Management policies and Azure Cosmos DB partitioning are patterns you get by configuration.

The patterns are technology-agnostic. The **On Azure** line in each entry names the services that implement or embody the pattern so you can check a design against real features.

> [!NOTE]
> The **Well-Architected pillars** line uses the mapping in the catalog table. Where the pattern's own page lists an extra pillar, the entry says so. A pattern that supports one pillar usually costs another, so read the pillar list as "where it helps", not "free benefits".

> [!CHANGED]
> The catalog changes. **Idempotent Consumer** is now a catalog pattern (its page is dated August 2026). **Messaging Bridge** and **Quarantine** are also later additions that older study material may not list. **Edge Workload Configuration** is no longer listed and its old URL redirects to External Configuration Store. The former per-category pattern pages now redirect to the Well-Architected Framework design-pattern pages for each pillar. Learn examples now use **Azure Managed Redis**: Azure Cache for Redis Enterprise tiers retire on 31 March 2027 and Basic, Standard and Premium tiers on 30 September 2028.

## Pattern picker by symptom

Start from what you see in the design or in production. Then read the candidate entries and check the **Avoid when** line before you recommend one.

| Symptom in the design or in production | Candidate patterns |
| --- | --- |
| Calls to a dependency fail briefly and succeed when repeated | Retry, with Idempotent Consumer or idempotent operations |
| A dependency stays down or slow and callers pile up, exhausting threads or connections | Circuit Breaker, Bulkhead, Health Endpoint Monitoring |
| Retries make an outage worse | Circuit Breaker, Rate Limiting, Throttling (see [Antipatterns](#/antipatterns)) |
| Bursts of traffic overwhelm a back end or data store | Queue-Based Load Leveling, Competing Consumers, Throttling |
| A downstream service returns HTTP 429 during batch work | Rate Limiting, Queue-Based Load Leveling |
| One tenant or caller degrades everyone else | Bulkhead, Throttling, Deployment Stamps, Priority Queue |
| The API holds a request open for a long operation | Asynchronous Request-Reply, Queue-Based Load Leveling |
| Messages are processed twice | Idempotent Consumer |
| Related messages are processed out of order | Sequential Convoy |
| Messages are too large for the broker, or carry sensitive payloads | Claim Check |
| Urgent work waits behind bulk work | Priority Queue |
| A business operation spans services and fails halfway | Saga, Compensating Transaction, Scheduler Agent Supervisor |
| A service updates its database and publishes an event, and one of the two can fail | Transactional Outbox (outside the catalog), Idempotent Consumer |
| Reads and writes need different shapes or scale | CQRS (Command Query Responsibility Segregation), Materialized View, Index Table |
| The same data is fetched repeatedly | Cache-Aside, Static Content Hosting |
| A single database has hit storage or throughput limits | Sharding, Deployment Stamps |
| An audit trail or replay of every change is required | Event Sourcing |
| A legacy system must be replaced without a big-bang cutover | Strangler Fig, Anti-Corruption Layer, Gateway Routing |
| A legacy model or protocol leaks into new services | Anti-Corruption Layer, Messaging Bridge |
| Clients make many calls per screen, or web and mobile need different APIs | Gateway Aggregation, Backends for Frontends |
| Every service reimplements Transport Layer Security (TLS), authentication and throttling | Gateway Offloading, Sidecar, Ambassador |
| Back ends are exposed directly to the internet | Gatekeeper, Gateway Routing |
| The application proxies large uploads and downloads | Valet Key, Static Content Hosting |
| Each application keeps its own user store | Federated Identity |
| Third-party images or packages go straight into the pipeline | Quarantine |
| Users are global and latency or regional outage matters | Geode, Deployment Stamps |
| Configuration changes require a redeploy | External Configuration Store |
| The load balancer sends traffic to instances that cannot serve | Health Endpoint Monitoring |
| Many small, mostly idle compute units | Compute Resource Consolidation |
| Several instances must not run the same singleton task | Leader Election |

For a guided route through the reliability patterns, use the tree below. For migration and data consistency, see [Choose a modernization pattern](#/tree/modernization-pattern) and [Choose a data consistency pattern](#/tree/data-consistency-pattern).

{{tree:resilience-pattern}}

## Reliability and resilience

These patterns keep a workload serving when dependencies fail or load exceeds capacity. Pair this section with [Reliability fundamentals](#/reliability-fundamentals).

### Retry

- **Problem:** Remote calls fail from transient faults: brief network loss, a busy service, a timeout.
- **Solution:** Repeat the failed operation a limited number of times with an increasing delay, then treat it as a real failure.
- **Use when:** Faults are short lived and the operation is safe to repeat.
- **Avoid when:** The fault is likely to last, the error is a business or validation error, or retries would hide a scaling problem.
- **Trade-offs:** Adds latency on failure. Retries at several layers multiply. Without backoff, a limit and jitter, retries become a retry storm.
- **On Azure:** Azure SDK client libraries have built-in, configurable retry. Entity Framework Core connection resiliency, Polly and the .NET resilience libraries, Dapr resiliency policies, Azure Container Apps service discovery resiliency (preview).
- **Well-Architected pillars:** Reliability.
- **Pairs with:** Circuit Breaker, Idempotent Consumer, Rate Limiting.
- [Retry pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/retry)

### Circuit Breaker

- **Problem:** A dependency fails for an unknown time. Callers keep trying, hold threads and connections, and the failure cascades.
- **Solution:** A proxy counts recent failures. Past a threshold it opens and fails calls immediately. After a timeout it lets a few trial calls through (half-open) and closes if they succeed.
- **Use when:** You must stop cascading failure, protect against slow dependencies, or trigger graceful degradation such as cached or default responses.
- **Avoid when:** The resource is local and in memory, a retry policy alone is enough, the flow is message-driven with dead-letter handling, or platform health checks already manage recovery.
- **Trade-offs:** Thresholds need tuning per dependency. One breaker across independent shards blocks healthy ones. Callers must handle the open state.
- **On Azure:** API Management backend circuit breaker rules, Polly and .NET resilience libraries, Dapr, Container Apps service discovery resiliency (preview), service mesh on Azure Kubernetes Service (AKS). Microsoft's example pairs it with Azure Monitor alerts.
- **Well-Architected pillars:** Reliability, Performance Efficiency.
- **Pairs with:** Retry, Health Endpoint Monitoring, Bulkhead.
- [Circuit Breaker pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker)

### Bulkhead

- **Problem:** One failing dependency or one heavy consumer exhausts shared resources and takes everything else down.
- **Solution:** Partition instances, connection pools, queues or deployments into isolated pools, so a failure stays in its compartment. Microsoft also calls this a cell-based architecture.
- **Use when:** You need to isolate dependencies from each other, protect critical consumers from standard ones, or contain cascading failure.
- **Avoid when:** Less efficient resource use is unacceptable or the added complexity is not needed.
- **Trade-offs:** Spare capacity in every pool, more things to deploy and monitor, and a decision about granularity (per tenant, per tier, per dependency).
- **On Azure:** Separate pools via Polly; CPU and memory limits in AKS or Container Apps; separate queues with dedicated consumers; API Management rate limits; Cosmos DB request unit (RU) isolation; separate model deployments or Microsoft Foundry resources per workload or tenant.
- **Well-Architected pillars:** Reliability, Security, Performance Efficiency.
- **Pairs with:** Circuit Breaker, Retry, Throttling, Deployment Stamps.
- [Bulkhead pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead)

### Throttling

- **Problem:** Demand exceeds capacity, or one tenant monopolizes resources, and the service misses its service-level objectives (SLOs).
- **Solution:** The service meters use and limits it past a threshold: per-principal rate limits, degrading non-essential features, deferring low-priority work, or load leveling.
- **Use when:** You must keep within SLOs, stop a noisy tenant, absorb bursts, or cap the resources a system needs.
- **Avoid when:** Microsoft lists no exclusions, but warns against using caching as a substitute. Field experience: throttling buys time during a burst and does not replace capacity when demand is sustained.
- **Trade-offs:** Legitimate requests get rejected. Callers must handle HTTP 429 or 503 and back off. Distributed counters trade accuracy against speed.
- **On Azure:** API Management rate-limit and quota policies, including token-based limits for language model APIs; application middleware. Azure DDoS Protection and web application firewall rate rules are edge controls that complement it, not replace it.
- **Well-Architected pillars:** Reliability, Security, Cost Optimization, Performance Efficiency.
- **Pairs with:** Priority Queue, Queue-Based Load Leveling, Bulkhead, Rate Limiting.
- [Throttling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/throttling)

### Rate Limiting

- **Problem:** Your application calls a throttled service at volume. Rejected requests and retries waste traffic and reduce throughput.
- **Solution:** The client controls its own send rate to stay inside the service's limits, usually by buffering work in a durable queue and releasing it at a governed rate. Throttling protects the service. Rate limiting is the caller's side.
- **Use when:** Large, repetitive automated work such as batch processing hits throttling limits.
- **Avoid when:** The operation needs an immediate, low-latency synchronous result, or the bottleneck is concurrency or resource contention, not request rate.
- **Trade-offs:** Work is deferred. Several processes sharing one limit must coordinate. You still need retry handling.
- **On Azure:** Buffer in Service Bus, Azure Queue Storage or Azure Event Hubs. Microsoft's example shares Cosmos DB throughput between processors with Azure Storage blob leases.
- **Well-Architected pillars:** Reliability.
- **Pairs with:** Retry, Queue-Based Load Leveling, Throttling.
- [Rate Limiting pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/rate-limiting-pattern)

### Compensating Transaction

- **Problem:** A multistep, eventually consistent operation fails partway. Completed steps cannot be rolled back like a database transaction.
- **Solution:** Record how to undo each step. On failure, run application-specific undo actions that account for concurrent changes.
- **Use when:** An operation spans services or stores and undoing needs business rules, such as canceling a reservation or a partial refund.
- **Avoid when:** Most failures are transient and retry is enough, or the system cannot tolerate temporary inconsistency.
- **Trade-offs:** Compensation is itself eventually consistent and can fail, so steps must be idempotent and progress durable. Some steps are irreversible: place them after all critical validations.
- **On Azure:** Azure Durable Functions or Azure Logic Apps as the workflow. Microsoft's example uses an orchestrator on Container Apps, Service Bus with dead-letter queues, and Cosmos DB for compensation records.
- **Well-Architected pillars:** Reliability.
- **Pairs with:** Saga, Retry, Scheduler Agent Supervisor, Idempotent Consumer.
- [Compensating Transaction pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction)

### Scheduler Agent Supervisor

- **Problem:** A workflow of remote steps must complete as a whole or be undone, despite transient faults, long outages and process crashes.
- **Solution:** A Scheduler orchestrates steps and records state with a complete-by time. Agents call the remote services. A Supervisor periodically finds steps that timed out or failed and drives recovery or compensation.
- **Use when:** Background jobs orchestrate multistep work across remote services, such as order processing or resource provisioning.
- **Avoid when:** The task does not call remote services or resources.
- **Trade-offs:** Hard to implement and test. Needs a durable state store, idempotent steps, workflow versioning and control of retry amplification across layers.
- **On Azure:** Durable Functions (code-first) or Logic Apps (visual, connector-based) as the Scheduler, Service Bus queues for Agent messaging, Cosmos DB or Azure SQL Database as the state store.
- **Well-Architected pillars:** Reliability, Performance Efficiency.
- **Pairs with:** Compensating Transaction, Saga, Retry, Leader Election.
- [Scheduler Agent Supervisor pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/scheduler-agent-supervisor)

### Leader Election

- **Problem:** Identical instances need one coordinator, and two must never act as leader at once.
- **Solution:** Instances compete for an expiring lease or use an established coordination service. The holder leads, the others watch and take over when the lease lapses.
- **Use when:** Tasks need careful coordination and there is no natural leader.
- **Avoid when:** A single restartable process can lead, or optimistic or pessimistic locking on the shared resource is enough.
- **Trade-offs:** Dependency on the coordination store, a failover delay, and the need to stop leader work as soon as ownership cannot be confirmed.
- **On Azure:** Azure Blob Storage leases as a distributed mutex (Microsoft's sample), Kubernetes Lease objects on AKS. Related lease-based coordination is already built into the Event Hubs event processor and the Cosmos DB change feed processor, so do not rebuild it for those cases.
- **Well-Architected pillars:** Reliability.
- **Pairs with:** Scheduler Agent Supervisor, Health Endpoint Monitoring.
- [Leader Election pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/leader-election)

## Messaging and asynchronous processing

These patterns decouple producers from consumers. Choose the broker on [Messaging and eventing](#/messaging) or with [Choose a messaging service](#/tree/messaging-selection).

### Queue-Based Load Leveling

- **Problem:** Intermittent heavy load makes a service fail or time out.
- **Solution:** Put a durable queue between the task and the service. The service drains it at its own pace.
- **Use when:** Spikes can overwhelm a downstream service, or you want intake decoupled from processing rate.
- **Avoid when:** The caller needs a low-latency synchronous response, or volume is low and stable.
- **Trade-offs:** Results are asynchronous. If the average arrival rate exceeds the processing rate the queue grows without bound. Autoscaling consumers without a cap moves the overload downstream. Delivery is at least once and order is not preserved.
- **On Azure:** Service Bus queues or Queue Storage, with Azure Functions or Container Apps consumers that scale on queue length.
- **Well-Architected pillars:** Reliability, Cost Optimization, Performance Efficiency.
- **Pairs with:** Competing Consumers, Asynchronous Request-Reply, Throttling, Idempotent Consumer.
- [Queue-Based Load Leveling pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/queue-based-load-leveling)

### Competing Consumers

- **Problem:** A single consumer cannot keep up with a variable message volume and is a single point of failure.
- **Solution:** Several consumers read the same queue. Each message goes to one of them, and a failed consumer's message returns to the queue.
- **Use when:** Work divides into independent tasks that can run asynchronously and in parallel, with variable volume.
- **Avoid when:** Tasks depend on each other, must run synchronously, or must run in a specific sequence.
- **Trade-offs:** No ordering guarantee, duplicate delivery, poison messages need a dead-letter path, and results need a reply channel.
- **On Azure:** Service Bus queues in PeekLock mode with Functions triggers, automatic scale on queue depth, and dead-lettering after the maximum delivery count.
- **Well-Architected pillars:** Reliability, Cost Optimization, Performance Efficiency.
- **Pairs with:** Queue-Based Load Leveling, Idempotent Consumer, Sequential Convoy, Priority Queue.
- [Competing Consumers pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/competing-consumers)

### Publisher-Subscriber

- **Problem:** A sender that notifies each consumer directly must know them all and handle each failure.
- **Solution:** Publish to a broker. Each subscriber gets its own copy through a subscription, with optional filtering.
- **Use when:** Many independently developed consumers need the same information, no real-time response is required, and eventual consistency is acceptable.
- **Avoid when:** There are only a few consumers with very different needs, near real-time interaction is required, strict ordering matters, or the operation needs one atomic transaction.
- **Trade-offs:** One-way communication, duplicates, schema evolution across independent deployments, harder end-to-end tracing, and backlog when subscribers lag.
- **On Azure:** Service Bus topics and subscriptions for transactions, ordering, sessions or dead-letter queues. Azure Event Grid for push-delivered event notifications. Event Hubs for high-throughput streams.
- **Well-Architected pillars:** Reliability, Security, Cost Optimization, Operational Excellence, Performance Efficiency.
- **Pairs with:** Choreography, Claim Check, Idempotent Consumer, Priority Queue.
- [Publisher-Subscriber pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/publisher-subscriber)

### Priority Queue

- **Problem:** First-in, first-out (FIFO) processing makes urgent or premium work wait behind bulk work.
- **Solution:** The producer assigns a priority. Use separate queues or subscriptions per priority, with larger or dedicated consumer pools for the higher ones.
- **Use when:** Different classes of work have different latency or service-level targets, or bursts must not delay critical operations.
- **Avoid when:** All work has similar importance, or strong ordering dependencies cross priority levels.
- **Trade-offs:** Low-priority work can starve. More queues and consumer pools to run and pay for.
- **On Azure:** Service Bus has no single built-in priority queue. Microsoft's sample uses a topic with one subscription per priority and Functions consumers with different maximum instance counts.
- **Well-Architected pillars:** Reliability, Performance Efficiency.
- **Pairs with:** Competing Consumers, Throttling, Queue-Based Load Leveling.
- [Priority Queue pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/priority-queue)

### Sequential Convoy

- **Problem:** Competing consumers break ordering, but related messages must be processed in order.
- **Solution:** Tag each message with a category key. The broker delivers each group in order to one consumer at a time, while different groups run in parallel.
- **Use when:** Order matters within a group (per order, per device, per account) and groups are independent units of scale.
- **Avoid when:** Throughput must be extremely high, or ordering is not required. In that case Competing Consumers is simpler.
- **Trade-offs:** A poison message blocks its whole group. Throughput per group is sequential. Producers must set the key correctly.
- **On Azure:** Service Bus message sessions (SessionId), consumed by the Functions Service Bus trigger with sessions enabled or the Logic Apps Service Bus peek-lock connector.
- **Well-Architected pillars:** Reliability.
- **Pairs with:** Competing Consumers, Queue-Based Load Leveling, Idempotent Consumer.
- [Sequential Convoy pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/sequential-convoy)

### Claim Check

- **Problem:** Large payloads exceed broker limits, slow the broker, push you into a higher tier, or expose sensitive data to the messaging path.
- **Solution:** Store the payload in an external store and send only a reference. The receiver uses the reference to fetch the payload.
- **Use when:** Payloads regularly exceed the size limit, consume disproportionate broker resources, contain sensitive data, or cross many routing hops.
- **Avoid when:** Latency matters more than size, or a transport or tier already supports the payload. Service Bus Premium supports large messages of up to 100 MB.
- **Trade-offs:** Two systems with no shared transaction, so payloads can be orphaned. Someone must own payload deletion. An extra retrieval hop.
- **On Azure:** Blob Storage for the payload, with Event Grid, Service Bus, Queue Storage or Event Hubs carrying the reference. Do not embed access tokens in the claim check.
- **Well-Architected pillars:** Reliability, Security, Cost Optimization, Performance Efficiency.
- **Pairs with:** Valet Key, Idempotent Consumer, Publisher-Subscriber.
- [Claim Check pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/claim-check)

### Asynchronous Request-Reply

- **Problem:** Back-end work takes seconds or minutes, but an HTTP client needs a clear, timely response and cannot receive callbacks.
- **Solution:** Validate, return HTTP 202 with a status URL and a Retry-After hint, process in the background, and let the client poll. On completion the status endpoint redirects to the result.
- **Use when:** Clients are browsers or HTTP-only callers, or callbacks are blocked by firewalls.
- **Avoid when:** You can use a notification service such as Event Grid, results must stream (use Server-Sent Events), or WebSockets, Azure SignalR Service or webhooks are available.
- **Trade-offs:** Polling load, status storage that needs a retention policy, and inconsistent semantics between implementations. Require an idempotency key on the initial request.
- **On Azure:** Functions with Service Bus and Blob Storage in Microsoft's sample. Logic Apps supports the pattern natively. Azure Resource Manager uses a variant.
- **Well-Architected pillars:** Performance Efficiency.
- **Pairs with:** Queue-Based Load Leveling, Valet Key, Idempotent Consumer.
- [Asynchronous Request-Reply pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/asynchronous-request-reply)

### Idempotent Consumer

- **Problem:** Brokers deliver at least once, so the same message can arrive twice and create duplicate records or double charges.
- **Solution:** Derive a stable key for each message, record processed keys in a durable store, and skip or absorb repeats. Prefer naturally idempotent operations such as upserts.
- **Use when:** The broker is at-least-once (most are), reprocessing gives wrong results, or several consumers share a channel.
- **Avoid when:** Operations are already idempotent, or an occasional duplicate costs less than a deduplication store.
- **Trade-offs:** A deduplication store with its own lifecycle, and an atomic "process and record" step. It does not give ordering and does not protect downstream calls unless you pass the key on.
- **On Azure:** Service Bus MessageId with PeekLock, and a Cosmos DB or SQL uniqueness constraint as the marker. Service Bus duplicate detection filters at the transport and is not a substitute.
- **Well-Architected pillars:** Reliability.
- **Pairs with:** Retry, Competing Consumers, Saga, Transactional Outbox.
- [Idempotent Consumer pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/idempotent-consumer)

### Pipes and Filters

- **Problem:** One module does a whole processing sequence, so steps are coupled, hard to reuse and impossible to scale separately.
- **Solution:** Split the work into single-purpose, stateless filters joined by pipes. Filters can share a process or be deployed separately.
- **Use when:** Steps have clear contracts, need independent scaling or different hosts, or must be reordered and reused.
- **Avoid when:** The interaction is synchronous request-response, the steps need one atomic transaction, or passing context between steps costs too much.
- **Trade-offs:** More moving parts, out-of-order and repeated messages, back pressure, and payload size limits on the pipes.
- **On Azure:** Service Bus or Queue Storage queues as pipes, Functions as filters.
- **Well-Architected pillars:** Reliability.
- **Pairs with:** Competing Consumers, Claim Check, Idempotent Consumer, Compute Resource Consolidation.
- [Pipes and Filters pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters)

### Choreography

- **Problem:** A central orchestrator becomes a bottleneck, a single point of failure and a change hotspot.
- **Solution:** Each service reacts to events on a broker and publishes its own outcome. No component owns the whole workflow.
- **Use when:** Steps are independent, components change often, workflows are simple and serverless, or the communication crosses bounded contexts.
- **Avoid when:** The workflow is complex, needs central business logic to consolidate results, or point-to-point calls are unavoidable.
- **Trade-offs:** No single view of an in-flight operation, harder failure handling and sequencing, schema evolution across consumers, and risk of event storms. Needs distributed tracing, idempotent consumers and an outbox.
- **On Azure:** Service Bus topics, subscriptions and sessions with dead-letter queues, Event Grid for state-change notifications, Container Apps or Functions as event-driven hosts.
- **Well-Architected pillars:** Operational Excellence, Performance Efficiency.
- **Pairs with:** Publisher-Subscriber, Saga, Compensating Transaction, Idempotent Consumer.
- [Choreography pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/choreography)

### Messaging Bridge

- **Problem:** Systems on different messaging infrastructures need to exchange messages, and rewriting either one is not justified.
- **Solution:** A bridge connects to both infrastructures and relays messages unchanged. Neither system knows about the other or the bridge.
- **Use when:** You integrate or extend legacy applications, connect on-premises systems to cloud components, or migrate from one broker to another in steps.
- **Avoid when:** A system depends on a feature only one broker has, the integration is synchronous, or volume makes messaging too expensive.
- **Trade-offs:** Another component to scale and keep available. Distributed transactions do not cross the bridge. In-flight messages need care during migration.
- **On Azure:** A bridge process between the legacy broker and Service Bus. Microsoft's example relays between Microsoft Message Queuing (MSMQ) and Service Bus.
- **Well-Architected pillars:** Cost Optimization, Operational Excellence.
- **Pairs with:** Strangler Fig, Anti-Corruption Layer, Retry.
- [Messaging Bridge pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/messaging-bridge)

## Data management and consistency

Choose stores on [Databases and data stores](#/data-stores). For a guided route, use the tree below.

{{tree:data-consistency-pattern}}

### Saga

- **Problem:** A business transaction spans services that each own their data, so one ACID (atomicity, consistency, isolation, durability) transaction is not available.
- **Solution:** Run a sequence of local transactions, each triggering the next by event or message. On failure, run compensating transactions. Coordinate by choreography (events, no controller) or orchestration (a central controller).
- **Use when:** You need consistency across services without tight coupling, with the ability to compensate.
- **Avoid when:** Transactions are tightly coupled, compensation would have to reach back into earlier participants, or there are cyclic dependencies.
- **Trade-offs:** No isolation between sagas (lost updates, dirty reads), hard debugging, and compensation that can fail. Choreography suits few services but is hard to follow as steps grow. Orchestration suits complex flows but adds coordination logic and a point of failure.
- **On Azure:** The Learn page names no service. Common choices are Durable Functions or Logic Apps for orchestration and Service Bus or Event Grid for choreography.
- **Well-Architected pillars:** Reliability.
- **Pairs with:** Compensating Transaction, Choreography, Idempotent Consumer, Transactional Outbox.
- [Saga pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga)

### CQRS

- **Problem:** One data model serves both reads and writes and can be optimized for neither.
- **Solution:** Separate commands (task-based writes with validation) from queries (read models shaped for the consumer). The read side can be a separate store.
- **Use when:** Many users change the same data, user interfaces are task-based, reads far outnumber writes, or separate teams own each side.
- **Avoid when:** The domain or business rules are simple, or a create, read, update, delete (CRUD) interface and data access are enough.
- **Trade-offs:** More complexity, messaging failures and duplicates if you process commands asynchronously, and stale reads when the stores are separate.
- **On Azure:** The Learn page is service-neutral. Typical builds use the Cosmos DB change feed or SQL change tracking to project into a read store such as Foundry IQ (Azure AI Search), a SQL replica or Azure Managed Redis.
- **Well-Architected pillars:** Performance Efficiency.
- **Pairs with:** Event Sourcing, Materialized View.
- [CQRS pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs)

### Event Sourcing

- **Problem:** Storing only current state loses history and intent, and concurrent updates conflict.
- **Solution:** Append every change as an immutable event to a store that is the system of record. Derive current state and read models by replaying or projecting events.
- **Use when:** You must capture intent, keep a full audit trail, replay or rebuild state, or avoid update conflicts.
- **Avoid when:** The system is plain CRUD with no need for audit or replay, it is a prototype or short-lived, views must be consistent in real time, or the data is mostly static reference data. Microsoft flags this as a complex pattern with significant trade-offs.
- **Trade-offs:** Eventual consistency for projections, event versioning for the life of the system, snapshots for long streams, and conflict between immutability and personal-data deletion rules.
- **On Azure:** The page is service-neutral: a purpose-built event store or a general database. A common build is Cosmos DB with a stream key and the change feed for projections (field experience).
- **Well-Architected pillars:** Reliability, Performance Efficiency.
- **Pairs with:** CQRS, Materialized View, Idempotent Consumer.
- [Event Sourcing pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing)

### Materialized View

- **Problem:** Data is stored in a shape that suits writes and makes the required queries slow or complex.
- **Solution:** Precompute and store a read-optimized projection, refreshed on change or on a schedule. The view is disposable and can be rebuilt from the source.
- **Use when:** Queries need joins or aggregates the store handles badly, or you want to combine data across stores or services.
- **Avoid when:** Source data is simple to query, changes very fast, or readers need strong consistency.
- **Trade-offs:** Staleness, refresh compute cost, lost refresh signals, and source access control and retention rules that must be reapplied to every view.
- **On Azure:** Cosmos DB change feed with Functions to maintain projections, indexed views in SQL, materialized views in PostgreSQL. Microsoft's example uses Azure Table Storage.
- **Well-Architected pillars:** Performance Efficiency.
- **Pairs with:** CQRS, Event Sourcing, Index Table.
- [Materialized View pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/materialized-view)

### Index Table

- **Problem:** The store has no suitable secondary index, so queries on anything but the primary or partition key scan everything.
- **Solution:** Maintain separate lookup tables keyed by the fields you query, either full copies or key references.
- **Use when:** You often query by a non-key field and native indexes cannot serve it.
- **Avoid when:** Data changes faster than the index can refresh, the key has few distinct values, or values are heavily skewed.
- **Trade-offs:** Extra storage and write throughput, a double lookup for reference-style indexes, and consistency you must maintain yourself.
- **On Azure:** Table Storage is the usual case because its only index is the PartitionKey and RowKey pair. Cosmos DB for NoSQL indexes properties automatically, so there an index-style container mainly avoids cross-partition queries and can be maintained from the change feed.
- **Well-Architected pillars:** Reliability, Performance Efficiency.
- **Pairs with:** Materialized View, Sharding.
- [Index Table pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/index-table)

### Sharding

- **Problem:** One database instance hits storage, compute or throughput limits, or data must be physically separated by geography or tenant.
- **Solution:** Split data into horizontal partitions with the same schema, routed by a shard key using a lookup, range or hash strategy.
- **Use when:** Volume or write throughput exceeds a single instance, or regulation or tenancy demands physical separation.
- **Avoid when:** Scaling up or read replicas solve it, or the workload needs frequent cross-shard transactions and joins.
- **Trade-offs:** Rebalancing, a shard key that is hard to change, cross-shard queries, and backup, monitoring and schema change multiplied per shard.
- **On Azure:** Cosmos DB manages partitioning for you. Azure SQL Database elastic database tools provide shard maps and data-dependent routing. Elastic clusters in Azure Database for PostgreSQL provide managed Citus sharding.
- **Well-Architected pillars:** Reliability, Cost Optimization. The pattern page also lists Performance Efficiency.
- **Pairs with:** Index Table, Materialized View, Deployment Stamps.
- [Sharding pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/sharding)

### Cache-Aside

- **Problem:** Repeated reads of the same data load the data store and slow responses.
- **Solution:** Read from the cache first. On a miss, load from the store and add the item to the cache. On update, write to the store, then invalidate the cache entry.
- **Use when:** The cache has no native read-through or write-through, and demand is unpredictable.
- **Avoid when:** Data is sensitive and the cache is shared, the data set is static and can be preloaded, most requests miss, or you would cache web-farm session state with client affinity.
- **Trade-offs:** No consistency guarantee, stale reads after writes, expiry tuning, and a rush on the store when the cache is cold or unavailable.
- **On Azure:** Azure Managed Redis. Semantic caching for language model responses is a variant: use it only where equivalent questions share an answer and no private data is cached.
- **Well-Architected pillars:** Reliability, Performance Efficiency.
- **Pairs with:** Circuit Breaker, Materialized View, Static Content Hosting.
- [Cache-Aside pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)

See also [Choose a caching strategy](#/tree/caching-strategy).

## Design, decomposition and migration

Use these with [Architecture styles and design principles](#/architecture-styles).

{{tree:modernization-pattern}}

### Strangler Fig

- **Problem:** A large legacy system is too risky to replace in one cutover.
- **Solution:** Put a facade in front. Move functionality to new services piece by piece and change the facade's routing as each piece is ready, until the legacy system can be retired.
- **Use when:** Migration will take a long time and the old system can keep running meanwhile.
- **Avoid when:** Requests cannot be intercepted, you cannot change the legacy system or any of its integration points, the system is small, or you must decommission quickly.
- **Trade-offs:** Two systems to run, shared data stores during the transition, and a facade that can become a bottleneck or single point of failure.
- **On Azure:** The page is service-neutral. The facade is usually API Management, Azure Application Gateway or Azure Front Door routing rules.
- **Well-Architected pillars:** Reliability, Cost Optimization, Operational Excellence.
- **Pairs with:** Anti-Corruption Layer, Gateway Routing, Messaging Bridge.
- [Strangler Fig pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/strangler-fig)

### Anti-Corruption Layer

- **Problem:** New services must talk to a legacy or external system whose data model, APIs or protocols would distort the new design.
- **Solution:** Place a translation layer between the two. Each side keeps its own model.
- **Use when:** A staged migration needs both systems to interoperate, or two subsystems with different semantics must communicate.
- **Avoid when:** There are no significant semantic differences. Keep business rules and orchestration out of the layer.
- **Trade-offs:** Added latency, another service to scale and monitor, and a decision on whether the layer is permanent.
- **On Azure:** Microsoft's example uses API Management for exposure and protocol concerns, Functions for domain mapping, and Application Insights for tracing. Service Bus, Event Grid or Event Hubs for an asynchronous variant.
- **Well-Architected pillars:** Operational Excellence.
- **Pairs with:** Strangler Fig, Messaging Bridge, Gateway Routing.
- [Anti-Corruption Layer pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer)

### Backends for Frontends

- **Problem:** One general-purpose back end serves web, mobile and other clients with competing needs, and becomes a bottleneck for every front-end team.
- **Solution:** Give each front end its own thin back-end service (BFF) that shapes responses for that client and is owned by that team.
- **Use when:** Client needs differ materially, or the shared back end costs too much coordination.
- **Avoid when:** Clients make the same or similar requests, or there is only one client. GraphQL with client-specific resolvers, or an API gateway alone, may be enough.
- **Trade-offs:** More services to run and secure, duplicated code, and an extra hop.
- **On Azure:** Microsoft's example uses API Management in front for token validation, logging and caching, with one Functions app per client type and Microsoft Entra ID issuing client-specific audience claims.
- **Well-Architected pillars:** Reliability, Security, Performance Efficiency.
- **Pairs with:** Gateway Aggregation, Gateway Offloading, Gateway Routing.
- [Backends for Frontends pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends)

### Sidecar

- **Problem:** Cross-cutting features (logging, configuration, proxying) built into each application are language-specific and share the application's fate.
- **Solution:** Run them in a separate process or container beside each application instance, sharing its lifecycle.
- **Use when:** Applications use several languages, another team owns the component, or it must sit on the same host with its own resource limits.
- **Avoid when:** Inter-process overhead matters, the application is small, the component must scale independently, or the platform or a sidecar-less service mesh already provides the capability.
- **Trade-offs:** Per-instance resource cost, lifecycle coupling and added latency.
- **On Azure:** Sidecar containers in AKS pods, in Container Apps and in App Service on Linux. Dapr, and the sidecar proxies of a service mesh such as Istio.
- **Well-Architected pillars:** Security, Operational Excellence. The pattern page also lists Performance Efficiency.
- **Pairs with:** Ambassador, Gateway Offloading.
- [Sidecar pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/sidecar)

### Ambassador

- **Problem:** Legacy or multi-language applications need consistent outbound connectivity features (retry, circuit breaking, TLS, tracing) and cannot easily be changed.
- **Solution:** Run an out-of-process proxy next to the client that makes network calls on its behalf.
- **Use when:** Several languages need the same client connectivity features, a specialist team owns them, or the application is hard to modify.
- **Avoid when:** Latency is critical, one language is used (ship a library), or the platform offers a service mesh that covers mutual TLS and traffic policy.
- **Trade-offs:** A little latency per call. Generic retries in the proxy are unsafe unless operations are idempotent.
- **On Azure:** A sidecar container in AKS or Container Apps, or a local process or Windows service on virtual machines. Prefer a service mesh or Dapr where available.
- **Well-Architected pillars:** Reliability, Security.
- **Pairs with:** Sidecar, Circuit Breaker, Retry.
- [Ambassador pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/ambassador)

## Edge, gateway and routing

Service choice is on [Load balancing and application delivery](#/load-balancing) and [APIs, workflows and integration](#/integration). Microsoft notes that the three gateway patterns are often layered behind one endpoint.

### Gateway Routing

- **Problem:** Clients must know many service endpoints, instances or versions, and break when they change.
- **Solution:** One endpoint routes layer 7 requests to the right service, instance or version.
- **Use when:** Clients consume several services, regions or versions, or you want routing-based deployment strategies.
- **Avoid when:** The application is simple with one or two services.
- **Trade-offs:** The gateway is a possible single point of failure and bottleneck, and it is the public endpoint, so restrict direct access to back ends.
- **On Azure:** Application Gateway for regional layer 7 routing, Azure Front Door for global routing. API Management for API-level routing.
- **Well-Architected pillars:** Reliability, Operational Excellence, Performance Efficiency.
- **Pairs with:** Gateway Aggregation, Gateway Offloading, Strangler Fig, Health Endpoint Monitoring.
- [Gateway Routing pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-routing)

### Gateway Aggregation

- **Problem:** A client makes many calls to different services for one task, which is slow on high-latency networks.
- **Solution:** The gateway fans out to the back ends and returns one combined response.
- **Use when:** A client needs several back-end services per operation, especially over mobile networks.
- **Avoid when:** You only want fewer calls to a single service (add a batch operation), or the client is close to the back ends.
- **Trade-offs:** The gateway can couple services and become a bottleneck or single point of failure. It needs timeouts, partial-response handling and tracing. Consider an aggregation service behind the gateway.
- **On Azure:** API Management with the send-request policy for lightweight composition, as in Microsoft's example with back ends on Container Apps.
- **Well-Architected pillars:** Reliability, Security, Operational Excellence, Performance Efficiency.
- **Pairs with:** Backends for Frontends, Gateway Routing, Gateway Offloading, Circuit Breaker.
- [Gateway Aggregation pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-aggregation)

### Gateway Offloading

- **Problem:** Every service repeats the same cross-cutting work: TLS certificates, authentication, monitoring, protocol translation, throttling.
- **Solution:** Move those concerns to a gateway proxy managed by a specialized team.
- **Use when:** Several services share a concern such as TLS, or you want network-boundary concerns owned centrally.
- **Avoid when:** The gateway would hold service-specific logic, the workload is latency-sensitive and the concern is light, or the gateway team's release cycle would block service teams.
- **Trade-offs:** A high-value target and a concentration of operational risk. Never put business logic in it. Prevent bypass, re-establish TLS to the back end, and decide how identity is propagated.
- **On Azure:** Application Gateway (WAF_v2) for regional web traffic, Application Gateway for Containers for AKS ingress, Front Door for global traffic, API Management for API concerns, with certificates in Azure Key Vault.
- **Well-Architected pillars:** Reliability, Security, Cost Optimization, Operational Excellence, Performance Efficiency.
- **Pairs with:** Gateway Routing, Gateway Aggregation, Gatekeeper, Sidecar.
- [Gateway Offloading pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-offloading)

### Static Content Hosting

- **Problem:** Application servers spend compute serving files that need no processing.
- **Solution:** Serve static content directly from a storage service, usually behind a content delivery network.
- **Use when:** Sites are wholly or partly static, you distribute prebuilt artifacts, or you want content cached close to users.
- **Avoid when:** Content must be processed or personalized per request, or the volume is very small.
- **Trade-offs:** Separate deployment and versioning of assets, cache-control headers to manage, and access control for content that is not public.
- **On Azure:** Blob Storage static website hosting (the $web container) with Front Door Standard or Premium for custom domains over HTTPS. Shared access signatures (SAS) for non-public content.
- **Well-Architected pillars:** Cost Optimization. The pattern page also lists Performance Efficiency.
- **Pairs with:** Valet Key, Cache-Aside.
- [Static Content Hosting pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/static-content-hosting)

## Security

See [Security architecture](#/security) and [Identity with Microsoft Entra](#/identity) for the service decisions.

### Federated Identity

- **Problem:** Each application manages its own users and credentials, which is poor for users and a security liability.
- **Solution:** Delegate authentication to a trusted external identity provider (IdP) that issues tokens with claims. The application authorizes from the claims.
- **Use when:** You need enterprise single sign-on, partner or multitenant access, or workload identities calling your APIs.
- **Avoid when:** All users authenticate with one IdP and never need another, or the application uses custom user stores and cannot handle claims-based authentication without an expensive retrofit.
- **Trade-offs:** Authentication becomes a dependency that can be a single point of failure. Social providers supply limited claims. Home-realm discovery is needed when there are several IdPs.
- **On Azure:** Microsoft Entra ID for workforce and workload identity, Microsoft Entra External ID for customers and partners.
- **Well-Architected pillars:** Reliability, Security, Performance Efficiency.
- **Pairs with:** Gatekeeper, Gateway Offloading, Valet Key.
- [Federated Identity pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/federated-identity)

### Gatekeeper

- **Problem:** A public endpoint that also processes requests and reaches storage exposes everything behind it if compromised.
- **Solution:** A dedicated, limited-privilege facade validates and sanitizes requests and forwards only approved ones to private back ends.
- **Use when:** You handle sensitive data, need strong protection from malicious traffic, or want validation separated from business processing.
- **Avoid when:** Built-in platform controls on the back end already meet the requirement, or the extra hop breaks strict latency targets.
- **Trade-offs:** Added latency and a possible single point of failure. The gatekeeper must hold no secrets or business logic, and back ends must accept traffic only from it.
- **On Azure:** Application Gateway with Azure Web Application Firewall as the outer gatekeeper and API Management as the inner one, with private back ends on Azure App Service, AKS or Container Apps and managed identities between tiers.
- **Well-Architected pillars:** Security, Performance Efficiency.
- **Pairs with:** Valet Key, Gateway Offloading, Federated Identity.
- [Gatekeeper pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/gatekeeper)

### Valet Key

- **Problem:** The application proxies every upload and download, spending compute and bandwidth on data transfer.
- **Solution:** Issue the client a short-lived, narrowly scoped token for direct access to one resource.
- **Use when:** Clients move large or frequent files, compute is constrained, or data is in another region.
- **Avoid when:** The client can already authenticate to the store (for example with Azure role-based access control), the application must validate or transform the data in transit, or you must audit or count every transfer.
- **Trade-offs:** A leaked token works until it expires. Uploaded content needs validation afterwards. Token issuing is a privileged operation that must be protected.
- **On Azure:** Shared access signatures on Azure Storage (prefer user delegation SAS issued with a managed identity) and on Service Bus queues and topics.
- **Well-Architected pillars:** Security, Cost Optimization, Performance Efficiency.
- **Pairs with:** Gatekeeper, Static Content Hosting, Claim Check, Asynchronous Request-Reply.
- [Valet Key pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/valet-key)

### Quarantine

- **Problem:** Third-party images, packages and infrastructure modules enter the supply chain unverified.
- **Solution:** Hold each external artifact in a segmented store, run agreed validation, and mark it trusted before any pipeline may consume it.
- **Use when:** You consume artifacts built outside the team and have agreed validation rules for each type.
- **Avoid when:** The artifact comes from the team or a trusted partner, or the process costs more than the risk.
- **Trade-offs:** A process to build, automate and maintain, and slower intake. Passing quarantine is a point-in-time check, not continuing assurance.
- **On Azure:** Azure Container Registry as the trusted store, Azure Policy for Kubernetes to restrict pulls to it, Microsoft Defender for Containers for vulnerability assessment, Azure Monitor alerts on unexpected imports.
- **Well-Architected pillars:** Security, Operational Excellence.
- **Pairs with:** Gatekeeper, External Configuration Store.
- [Quarantine pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/quarantine)

## Scale units and geo-distribution

These patterns shape the whole deployment topology. Read them with [Disaster recovery strategies](#/dr-strategies).

### Deployment Stamps

- **Problem:** A single deployment hits scale limits, cannot isolate tenants, or puts every customer in one blast radius.
- **Solution:** Deploy several independent copies (stamps, scale units or cells) of the application and its data, each serving a subset of tenants, with routing to the right stamp.
- **Use when:** Components have natural scale limits, some tenants need isolation or a different version, or tenants must be pinned to regions.
- **Avoid when:** The solution is simple, a single instance can scale, only some components need scale (shard the data instead), or all data must be replicated everywhere (use Geode).
- **Trade-offs:** Infrastructure cost multiplies. Needs full deployment automation, tenant routing, cross-stamp reporting and drift control. Stamps are not redundant across regions by themselves. Microsoft advises at least two stamps.
- **On Azure:** Bicep for repeatable stamps, Front Door and API Management for routing with a tenant map in Cosmos DB, Azure Policy for governance.
- **Well-Architected pillars:** Operational Excellence, Performance Efficiency. The pattern page also lists Reliability.
- **Pairs with:** Bulkhead, Sharding, Geode, Gateway Routing.
- [Deployment Stamps pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/deployment-stamp)

### Geode

- **Problem:** Globally distributed users suffer latency, and a single region is a single point of failure.
- **Solution:** Deploy identical back-end nodes in many regions over a geo-replicated data store. Any node can serve any request (active-active), with global routing by proximity and health.
- **Use when:** Users are spread widely and the workload must keep serving through a regional outage.
- **Avoid when:** Data or users must stay in specific deployments (use Deployment Stamps with data-aware routing), one region meets requirements, or session state binds requests to a region.
- **Trade-offs:** Eventual consistency and write conflicts between regions, replicated data cost, and shared global dependencies that become the remaining single points of failure.
- **On Azure:** Front Door for global routing, Cosmos DB for NoSQL with multi-region writes, consumption-based compute such as Functions in each region.
- **Well-Architected pillars:** Reliability, Performance Efficiency.
- **Pairs with:** Deployment Stamps, Health Endpoint Monitoring, Gateway Routing.
- [Geode pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/geodes)

## Deployment and operations

See [Operational excellence](#/operations) and [Cost optimization](#/cost-optimization).

### External Configuration Store

- **Problem:** Configuration shipped inside the deployment package needs a redeploy to change and drifts between instances.
- **Solution:** Keep configuration in a central external store with a typed, access-controlled interface, cached locally by applications.
- **Use when:** Several applications or instances share settings, or you need runtime changes and feature flags.
- **Avoid when:** Configuration is simple, local to one application and changes only with releases.
- **Trade-offs:** A new runtime dependency, so cache values to ride out outages. Configuration changes are deployments and need the same safe rollout. Keep secrets in a secret store, not with routine settings.
- **On Azure:** Azure App Configuration (key-values, feature flags, snapshots) with Key Vault references for secrets, accessed with managed identities.
- **Well-Architected pillars:** Operational Excellence.
- **Pairs with:** Health Endpoint Monitoring, Quarantine, Sidecar.
- [External Configuration Store pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/external-configuration-store)

### Health Endpoint Monitoring

- **Problem:** External tools and load balancers cannot tell whether an instance and its dependencies can really serve requests.
- **Solution:** Expose health endpoints that run functional checks. Probes and monitors call them and act on the result. Separate liveness (process responds) from readiness (dependencies available).
- **Use when:** You need to verify availability and correct operation, or feed routing and self-healing decisions.
- **Avoid when:** A meaningful check would be so heavy that it degrades the application, or you only need to know a process is running.
- **Trade-offs:** Deep probes on a flaky dependency can pull every instance out of rotation at once. Probes cost compute. Endpoints must be secured.
- **On Azure:** App Service health check, Container Apps and AKS probes, Application Gateway, Front Door and Azure Traffic Manager probes, Application Insights availability tests.
- **Well-Architected pillars:** Reliability, Operational Excellence, Performance Efficiency.
- **Pairs with:** Circuit Breaker, Gateway Routing, Geode.
- [Health Endpoint Monitoring pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/health-endpoint-monitoring)

### Compute Resource Consolidation

- **Problem:** Many small, separately hosted tasks each pay for idle capacity and add management overhead.
- **Solution:** Group tasks with similar scaling, lifetime and processing profiles into shared compute units.
- **Use when:** Tasks are often idle or not cost-effective to host alone.
- **Avoid when:** Tasks are critical and fault-tolerant, handle highly sensitive data needing their own security context, or need an isolated environment.
- **Trade-offs:** Shared fate, contention, a shared security context and coupled releases. It is the opposite trade to Bulkhead, so decide which matters more per task.
- **On Azure:** Several apps on one App Service plan, apps in a shared Container Apps environment, workloads sharing AKS node pools, shared Virtual Machine Scale Sets, or consumption-based serverless plans.
- **Well-Architected pillars:** Cost Optimization, Operational Excellence, Performance Efficiency.
- **Pairs with:** Pipes and Filters, Bulkhead (as its counterweight).
- [Compute Resource Consolidation pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/compute-resource-consolidation)

## Useful patterns outside the catalog

These are widely used and referenced by catalog pages, but are not catalog entries.

### Transactional Outbox

- **Problem:** A service saves state and then publishes an event. If either step fails alone, other services never hear about a change or hear about one that did not happen (the dual-write problem).
- **Solution:** Write the business data and the event to the same database in one transaction. A separate relay reads the outbox and publishes to the broker, at least once.
- **Use when:** Other services depend on your events being reliable. Catalog pages for Choreography, Compensating Transaction and Scheduler Agent Supervisor point to it.
- **Avoid when:** Losing an occasional notification is acceptable, or the consumer can reconcile by other means.
- **Trade-offs:** A relay to run, publication lag, and duplicates on the consumer side.
- **On Azure:** Cosmos DB transactional batch plus change feed plus Service Bus (Microsoft's reference implementation), or an outbox table in a relational database written in the same transaction.
- **Pairs with:** Idempotent Consumer, Saga, Publisher-Subscriber.
- [Transactional Outbox pattern with Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/architecture/databases/guide/transactional-out-box-cosmos)

```mermaid
flowchart LR
  svc["Service"] --> tx["One transaction: business data and outbox record"]
  tx --> relay["Relay (change feed or poller)"]
  relay --> bus["Message broker"]
  bus --> c1["Idempotent consumer"]
  bus --> c2["Idempotent consumer"]
```

### AI agent orchestration patterns

The catalog points to a separate guide for coordinating multiple AI agents: sequential, concurrent, group chat, handoff and magentic orchestration. Microsoft's first advice there is to start with the lowest level of complexity that works. See [Agents and orchestration](#/ai-agents).

- [AI agent orchestration patterns](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/ai-agent-design-patterns)

### Write-through caching

Cache-Aside leaves a short stale window after each write. Where read-after-write freshness matters on read-heavy paths, the Cache-Aside page points to write-through caching, which updates the store and the cache in the same write operation.

- [Cache-Aside pattern, staleness after writes](https://learn.microsoft.com/en-us/azure/architecture/patterns/cache-aside)

## Patterns that travel together

Patterns are composable, and some leave a gap that another fills. These are the combinations you will see most, with the point at which each becomes over-engineering.

| Combination | What each part contributes | It is over-engineering when |
| --- | --- | --- |
| Retry + Circuit Breaker + Bulkhead | Retry absorbs transient faults. The breaker stops retrying when the fault persists. The bulkhead stops one dependency's failure from exhausting shared resources. | The SDK's built-in retry already covers the dependency, calls are few, or the flow is asynchronous with a dead-letter queue. Do not stack retries at SDK, application, mesh and gateway layers. |
| Queue-Based Load Leveling + Competing Consumers (+ Priority Queue or Sequential Convoy) | The queue buffers bursts. Consumers scale processing. Priorities or sessions add service classes or ordering. | Load is low and steady, or the caller needs the answer in the same request. |
| Transactional Outbox + Competing Consumers + Idempotent Consumer | The outbox guarantees the event is published. Consumers scale out. Idempotency makes at-least-once delivery safe. | A missed or duplicated notification has no business effect, or a single database transaction could do the whole job. |
| Saga + Compensating Transaction (+ Scheduler Agent Supervisor) | The saga sequences local transactions. Compensation undoes completed steps. The supervisor recovers stuck steps. | The data could live in one transactional boundary. Splitting a service and then rebuilding its transactions as a saga is a self-inflicted cost. |
| Strangler Fig + Anti-Corruption Layer + Gateway Routing | The gateway is the facade that shifts routes. The translation layer protects the new model. Strangler Fig is the migration plan. | The system is small enough to replace in one release, or a rehost meets the goal. |
| Gateway Routing + Gateway Aggregation + Gateway Offloading (+ Backends for Frontends) | One endpoint routes, composes and handles cross-cutting concerns. BFFs tailor responses per client. | One client type and a handful of services. A gateway that accumulates business logic becomes a new monolith. |
| CQRS + Event Sourcing + Materialized View | Events are the write model. Views are the read model. CQRS is the separation between them. | The domain is CRUD, nobody needs history or replay, and the team has not run an event-sourced system before. CQRS with a simple read projection is often enough. |
| Deployment Stamps + Geode + Sharding | Stamps isolate and scale tenants. Geodes give active-active global reach. Sharding scales the data tier. | A single zone-redundant regional deployment meets the scale and recovery targets. Pick the one that matches the constraint: tenant isolation (stamps), global latency (geode) or data size (sharding). |
| Gatekeeper + Valet Key + Federated Identity | The gatekeeper filters requests. Valet keys move bulk data off the request path. The IdP owns authentication. | Internal-only workloads where platform controls and role-based access already cover the risk. |
| Claim Check + Publisher-Subscriber + Valet Key | Events stay small. Subscribers fetch large payloads directly and only when needed. | Payloads fit comfortably inside the broker's limits. |

> [!TRADEOFF]
> Every combination multiplies the operational surface: more components, more failure modes and more telemetry to correlate. Field experience: a design that names five or more patterns for a workload with modest scale and a single team usually has not tested each pattern against a real constraint.

## Review questions

> [!REVIEW]
> When a design claims to use a pattern, ask:
>
> - Which specific requirement, constraint or failure mode does this pattern address? What would break without it?
> - Which Azure feature implements it, and is that feature configured, or is the team writing custom code for something the platform provides?
> - What is the stated trade-off, and where in the design is it handled? For example: where are duplicates absorbed, how stale can the read model be, who deletes claim-check payloads?
> - For Retry: which errors are retried, how many times, with what backoff, and at how many layers? What happens after the last attempt?
> - For Circuit Breaker: what does the caller return when the circuit is open, and who is alerted?
> - For queues: what is the maximum backlog and age before the business is harmed, where do poison messages go, and who processes the dead-letter queue?
> - For Saga and Compensating Transaction: which steps cannot be undone, where is saga state stored, and what happens when compensation fails?
> - For CQRS, Event Sourcing and Materialized View: what is the acceptable staleness, how is a view rebuilt, and how are personal data deletion requests handled?
> - For gateways: is the gateway zone redundant or multi-region, can back ends be reached without it, and what logic lives in it?
> - For Deployment Stamps and Geode: how is a tenant or request routed, what is shared between stamps or regions, and has regional failover been tested under load?
> - For Valet Key: what is the token lifetime and scope, and how is a leaked token revoked?
> - Has the failure behavior been tested, for example with fault injection in Azure Chaos Studio, or only described?
> - Which simpler option was considered and why was it rejected?

Related pages: [Antipatterns](#/antipatterns), [Well-Architected Framework](#/waf-overview), [How to review an architecture](#/review-method), [all decision trees](#/trees).

## Sources

- [Cloud design patterns](https://learn.microsoft.com/en-us/azure/architecture/patterns/)
- [Architecture design patterns that support reliability](https://learn.microsoft.com/en-us/azure/well-architected/reliability/design-patterns)
- [Transient fault handling](https://learn.microsoft.com/en-us/azure/architecture/best-practices/transient-faults)
- [Transactional Outbox pattern with Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/architecture/databases/guide/transactional-out-box-cosmos)
- [AI agent orchestration patterns](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/ai-agent-design-patterns)
- [Data considerations for microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations)
- [Azure API Management backends, including circuit breaker rules](https://learn.microsoft.com/en-us/azure/api-management/backends)
- [AI gateway capabilities in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities)
- [Service discovery resiliency (preview) in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/service-discovery-resiliency)
- [Service Bus message sessions](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-sessions)
- [Service Bus dead-letter queues](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [Change feed in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed)
- [Elastic clusters in Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/elastic-clusters/concepts-elastic-clusters)
- [Retirement of Azure Cache for Redis: frequently asked questions](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/retirement-faq)
- [Antipatterns for cloud applications](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/)
