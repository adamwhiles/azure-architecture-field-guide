# Messaging and eventing

This page helps you choose between Azure Service Bus, Azure Event Grid, Azure Event Hubs and Azure Queue Storage, pick the right tier, and judge whether a proposed design handles ordering, duplicates, poison messages and regional failure. It also places the adjacent services (IoT, real-time web, push notifications, Kafka) so they are not used as general-purpose brokers.

## Classify the message before you pick the service

Microsoft's guidance starts from the intent of the message, not from features. Get this wrong and every later choice is a workaround.

| Message type | What it is | Producer expectation | Default service |
|---|---|---|---|
| Command | A request for a consumer to do something as part of a business transaction | Must be delivered at least once and processed once; often wants a result | Azure Service Bus |
| Discrete event | A lightweight notification that something happened | None. Zero, one or many subscribers may react | Azure Event Grid |
| Event stream | A time-ordered series of related events (telemetry, clickstream, logs, change feeds) | None. Consumers read at their own pace and may replay | Azure Event Hubs |

How to tell them apart in a review:

- If losing one message breaks a business transaction (an order, a payment, a provisioning step), it is a command. Treat it as high value.
- If the publisher does not care who listens, and each message stands alone, it is a discrete event.
- If value comes from many events read together (windows, aggregates, replays) or the volume is thousands per second, it is a stream.

Microsoft's comparison article draws the same line slightly differently: an *event* is a notification where the publisher has no expectation about handling, and a *message* is data with a contract between publisher and consumer. Both framings lead to the same service choices.

> [!NOTE]
> All four core services give at-least-once delivery. None gives end-to-end exactly-once processing. Consumers must be idempotent regardless of the service chosen. See the [Cloud design patterns](#/patterns) page for the Idempotent Consumer, Competing Consumers, Claim Check and Queue-Based Load Leveling patterns.

## At a glance

| Service | Built for | Consumption model | Ordering | Largest message | Retention | Protocols | Pricing model |
|---|---|---|---|---|---|---|---|
| Azure Service Bus | Commands and high-value business messages; queues and publish-subscribe topics | Pull with peek-lock; SDK processors make it feel like push | First in, first out (FIFO) within a session | 256 KB on Basic and Standard; up to 100 MB on Premium over AMQP | Until consumed or time to live (TTL) expires | AMQP 1.0, HTTP, Java Message Service (JMS) | Per operation (Basic, Standard); per messaging unit hour (Premium) |
| Azure Event Grid | Discrete event routing; reacting to Azure resource changes; MQTT broker | HTTP push to handlers; HTTP pull and MQTT on namespaces | Not guaranteed | 1 MB | Push retries for up to 24 hours (Basic); up to 7 days on namespace topics | HTTP, MQTT v3.1.1 and v5 | Per operation (Basic); throughput units plus operations (Standard namespaces) |
| Azure Event Hubs | High-volume streams with replay and many independent readers | Pull from a partitioned log; the client owns its offset | Within a partition | 1 MB (256 KB Basic, 20 MB Dedicated) | 1 day (Basic), 7 days (Standard), 90 days (Premium, Dedicated) | AMQP, Apache Kafka, HTTP | Throughput units, processing units or capacity units |
| Azure Queue Storage | Simple, cheap work queues with very large backlogs | Pull with a visibility timeout | Not guaranteed | 64 KiB | 7 days by default; can be set to never expire | HTTP/REST | Per transaction plus stored data |

## Core services

### Azure Service Bus

An enterprise message broker with queues (one logical consumer) and topics with subscriptions (publish-subscribe with filters).

- **Best fit:** Commands, workflows between services, order and payment processing, anything that needs sessions, transactions, duplicate detection, scheduled delivery or a dead-letter queue (DLQ). Hybrid scenarios where on-premises and cloud systems exchange messages over outbound AMQP.
- **Avoid when:** You are ingesting telemetry or need replay (use Event Hubs). You only want to react to Azure resource events (use Event Grid). You need a backlog larger than the entity limits or only need a trivial queue at the lowest cost (use Queue Storage).
- **Pros:** Peek-lock settlement, sessions for ordered processing and session state, transactions across entities in a namespace, duplicate detection, scheduled and deferred messages, autoforwarding, built-in DLQ per queue and subscription, SQL and correlation filters on subscriptions, Microsoft Entra ID authorization.
- **Cons and trade-offs:** Entity size is capped (see the table below), so it is a broker, not a store. Private networking and large messages require Premium, which is priced per messaging unit whether busy or idle. Standard runs on shared capacity with variable latency and throttling.
- **Gotchas:**
  - Basic supports queues only. The per-feature pages state that Basic does not support topics, sessions, transactions, duplicate detection or autoforwarding.
  - The message lock defaults to 1 minute and has a maximum of 5 minutes. Longer work must renew the lock or the message is redelivered.
  - Maximum delivery count defaults to 10. After that the message moves to the DLQ. There is no automatic cleanup of the DLQ, so an unmonitored DLQ eventually fills the entity.
  - Duplicate detection has a default window of 10 minutes and a maximum of 7 days, and only works when producers set a stable message ID.
  - A transaction can contain at most 100 messages.
  - Premium large messages (above 1 MB) need AMQP, cannot be batched and are not yet supported with Geo-Replication. Prefer the Claim Check pattern.
  - Partitioning differs by tier: per entity on Basic and Standard (16 partitions), per namespace at creation on Premium (1, 2 or 4 partitions, not changeable later).
- **Cost model:** Basic and Standard are pay as you go, driven by the number of operations. Premium bills per messaging unit (1, 2, 4, 8 or 16) per hour, based on the highest count in each hour. Geo-Replication adds messaging units for each replica plus a per-GB replication charge.
- **Reliability:** All tiers are zone redundant automatically in regions with availability zones, at no extra cost. Cross-region protection is Premium only: Geo-Replication (metadata and data) or Geo-Disaster Recovery (metadata only).

| Capability | Basic | Standard | Premium |
|---|---|---|---|
| Queues | Yes | Yes | Yes |
| Topics, sessions, transactions, duplicate detection, autoforwarding | No | Yes | Yes |
| Capacity model | Shared | Shared, throttled by credits | Dedicated messaging units |
| Maximum message size | 256 KB | 256 KB | 1 MB default per entity, configurable up to 100 MB over AMQP |
| Queue or topic size | 1 to 5 GB (80 GB if partitioned) | 1 to 5 GB (80 GB if partitioned) | 80 GB |
| Private endpoints and service endpoints | No | No | Yes |
| Customer-managed keys | No | No | Yes |
| JMS | Check the documentation | JMS 1.1 subset (queues) | JMS 1.1 and 2.0 |
| Geo-Replication and Geo-Disaster Recovery | No | No | Yes |

> [!CHANGED]
> The legacy Service Bus libraries (`WindowsAzure.ServiceBus`, `Microsoft.Azure.ServiceBus`, `com.microsoft.azure.servicebus`) and the SBMP protocol were retired on 30 September 2026. Any design or estate still on them needs the current `Azure.Messaging.ServiceBus` libraries and AMQP. Zone redundancy is now automatic on every tier, so the old "Premium for zones" rule no longer applies.

### Azure Event Grid

A publish-subscribe event router. It now has two tiers with different resource models, and proposals often mix them up.

| | Event Grid Basic | Event Grid Standard (namespaces) |
|---|---|---|
| Resources | System topics, custom topics, domains, partner topics | Namespace topics, MQTT broker |
| Delivery | Push only | HTTP pull, push, MQTT |
| Push handlers | Webhooks, Azure Functions, Event Hubs, Service Bus queues and topics, Relay hybrid connections, Storage queues, namespace topics | Webhooks and Event Hubs only |
| Throughput | Up to 5 MB/s per topic | Scales with throughput units (TUs), up to 40 TUs per namespace |
| Retention | Push retry for up to 24 hours | Up to 7 days on namespace topics |
| Event schema | CloudEvents 1.0 or the Event Grid schema | CloudEvents 1.0 |
| Events from Azure services and partners | Yes | No. System, partner and domain features are Basic only |

- **Best fit:** Reacting to Azure resource events (blob created, resource changed, Key Vault secret near expiry), fan-out of discrete application events to many handlers, serverless triggers, and MQTT publish-subscribe for devices and vehicles through the namespace broker. Pull delivery when consumers cannot expose an endpoint or must stay private.
- **Avoid when:** The message is a command. You need ordering, transactions or duplicate detection. Subscribers can be offline longer than the retry window. You need replay of history.
- **Pros:** No capacity to manage on Basic. Native integration with Azure services as sources and handlers. Per-subscription filtering. CloudEvents support. Managed identity for delivery to Event Hubs, Service Bus and Storage.
- **Cons and trade-offs:** Push delivery is best effort over a retry schedule. An event that exhausts retries is dropped unless dead-lettering is configured. Order is not guaranteed.
- **Gotchas:**
  - Basic push retries on a backoff schedule (10 seconds, 30 seconds, 1 minute, 5 minutes and so on) with defaults of 30 attempts and a 1,440-minute event TTL. Some errors (for example HTTP 400 and 413) are not retried.
  - Dead-lettering is off by default. The destination is a Blob Storage container. If that location is unavailable for four hours the event is dropped.
  - Namespace push has its own schedule and a default maximum delivery count of 10.
  - Push delivery cannot target a private endpoint on either tier. Microsoft's documented route for private consumers is managed-identity delivery to Event Hubs, Service Bus or Storage with trusted Microsoft services allowed, or pull delivery over Private Link.
  - Private endpoints protect publishing to custom topics, domains and namespaces. System topics do not support private endpoints.
  - The MQTT broker supports quality of service (QoS) 0 and 1. QoS 2 is not supported.
  - Event Grid on Kubernetes with Azure Arc is still in public preview with no service level agreement (SLA).
- **Cost model:** Basic is pay per operation (publishes, delivery attempts, advanced filter matches), metered in 64 KB units. Standard charges per throughput unit hour plus per operation for events and MQTT.
- **Reliability:** Zone redundant automatically, though Microsoft notes some data loss is possible during a zone failure. Cross-region recovery is metadata only and Microsoft-initiated for custom topics and domains, and is not supported for namespaces. Event data is never replicated to another region.

> [!TIP]
> Prefer the CloudEvents 1.0 schema for anything new. Microsoft states CloudEvents is the recommended format and the proprietary Event Grid schema will receive no major improvements. Namespace topics accept CloudEvents only.

### Azure Event Hubs

A partitioned, append-only log for high-volume ingestion. Consumers track their own position, so many independent readers can process the same stream and replay it.

- **Best fit:** Telemetry, clickstream, application logs, change data capture feeds, and any workload where Kafka clients already exist. Feeding Azure Stream Analytics, Apache Spark, Azure Data Explorer or Microsoft Fabric Real-Time Intelligence.
- **Avoid when:** Each message needs individual settlement, a DLQ, per-message TTL, or competing consumers that scale beyond the partition count. Those are queue semantics: use Service Bus.
- **Pros:** Very high ingress. Replay by offset or time. Consumer groups give each downstream system its own view. Kafka protocol endpoint needs no cluster management. Capture writes the stream to Blob Storage or Azure Data Lake Storage. Schema registry is built in.
- **Cons and trade-offs:** There is no per-message acknowledgment or dead-lettering. A consumer that cannot process an event must decide to skip, park or stop. Parallelism within a consumer group is bounded by the partition count. Ordering exists only inside a partition, so the partition key is a design decision.
- **Gotchas:**
  - Partition count cannot be decreased, and on Basic and Standard it cannot be changed after creation. Dynamic partition scale-out is Premium and Dedicated only.
  - Auto-inflate is Standard only and scales throughput units up, never down.
  - The Kafka endpoint is not available on Basic. Kafka Streams and Kafka transactions are in public preview on Premium and Dedicated. Compression is Premium and Dedicated only. Log compaction is not supported on Basic.
  - Checkpoints are stored by the consumer (Azure Blob Storage is the documented checkpoint store). Checkpoint frequency sets how many events are reprocessed after a restart.
  - Capture is priced separately on Standard and included on Premium and Dedicated.
- **Cost model:** Standard bills per throughput unit hour plus ingress events. Premium bills per processing unit hour. Dedicated bills per capacity unit hour with a four-hour minimum. Geo-replication requires a second namespace or cluster of the same tier.
- **Reliability:** Zone redundant automatically on all tiers (Dedicated needs at least three capacity units for zones). Geo-replication of data is Premium and Dedicated only. Geo-disaster recovery on Standard and above replicates metadata only.

| Limit or feature | Basic | Standard | Premium | Dedicated |
|---|---|---|---|---|
| Maximum event size | 256 KB | 1 MB | 1 MB | 20 MB |
| Maximum retention | 1 day | 7 days | 90 days | 90 days |
| Partitions per event hub | 32 | 32 | 100 | 1,024 |
| Consumer groups per event hub | 1 | 20 | 100 | 1,000 |
| Capacity unit | Throughput unit (TU), up to 40 | TU, up to 40 | Processing unit (PU), up to 16 | Capacity unit (CU), self-serve 1 to 10 |
| Kafka endpoint | No | Yes | Yes | Yes |
| Capture | No | Extra charge | Included | Included |
| Schema registry | No | Yes | Yes | Yes |
| Private Link and IP firewall | No | Yes | Yes | Yes |
| Customer-managed keys | No | No | Yes | Yes |
| Geo-replication (data) | No | No | Yes | Yes |

One throughput unit allows ingress of 1 MB per second or 1,000 events per second, and egress of 2 MB per second or 4,096 events per second.

### Azure Queue Storage

A simple queue inside a storage account.

- **Best fit:** Background work items where order does not matter, backlogs that can grow very large, and designs that already depend on a storage account and want the fewest moving parts. Common behind Azure Functions and as a buffer in front of batch processing.
- **Avoid when:** You need ordering, publish-subscribe, transactions, duplicate detection, an automatic DLQ, long polling over AMQP, or messages above 64 KiB.
- **Pros:** Very low cost. Capacity bounded by the storage account rather than a small entity quota. Messages can be set never to expire. Simple REST interface. Redundancy options come from the storage account.
- **Cons and trade-offs:** Consumers poll. There is no dead-lettering: the consumer must check the dequeue count and move poison messages to a queue it manages. No ordering guarantee, no sessions, no atomic multi-message operations.
- **Gotchas:** A message is 64 KiB at most (48 KB if Base64 encoded). The visibility timeout defaults to 30 seconds and can be up to 7 days. One call returns up to 32 messages. The scalability target is around 2,000 one-kibibyte messages per second per queue, so very hot queues need sharding.
- **Cost model:** Per storage transaction plus stored data. Empty polls are billable transactions, so use backoff.
- **Reliability:** Follows the storage account redundancy setting (locally redundant, zone redundant or geo-redundant). See [Storage](#/storage).

## Adjacent services

These solve neighboring problems. A paragraph each is enough to place them and to stop them being proposed as a general broker.

### Azure IoT Hub and Azure IoT Operations

Azure IoT Hub is the cloud gateway for device fleets: per-device identity, device-to-cloud telemetry, cloud-to-device commands, device twins and provisioning through the Device Provisioning Service. Tiers are Free, Basic (B1 to B3) and Standard (S1 to S3). Basic is one-way: it lacks cloud-to-device messaging, device and module twins, direct methods, jobs and IoT Edge. Telemetry lands on a built-in Event Hubs-compatible endpoint and can be routed to Event Hubs, Service Bus, Storage or Azure Cosmos DB. IoT Hub is not a full MQTT broker: Microsoft's guidance is to use the Event Grid MQTT broker when devices need custom topics, MQTT v5 or device-to-device messaging (an IoT Hub MQTT v5 connection profile exists in preview). IoT Hub is a single-region service with asynchronous replication to its paired region. The reliability guide gives a customer-initiated failover time of about 10 minutes to 2 hours and a Microsoft-initiated one of about 2 to 26 hours, and states that unread device-to-cloud messages are lost on failover. Azure IoT Operations is the edge counterpart: a data plane on Azure Arc-enabled Kubernetes with a local MQTT broker, connectors (including OPC UA) and data flows to Event Hubs, Event Grid and Microsoft Fabric. Microsoft positions IoT Operations for edge-based solutions and IoT Hub for cloud-based ones.

### Azure Web PubSub and Azure SignalR Service

Both hold persistent client connections so your application servers do not have to. Choose Azure SignalR Service if the application already uses the SignalR library. Choose Azure Web PubSub for native WebSocket, Socket.IO or a generic publish-subscribe model across languages. Microsoft states Web PubSub is not a replacement for SignalR Service. Both have Free, Standard and Premium tiers. Zone redundancy, autoscale and geo-replication (up to eight replicas) require Premium. Neither is a durable broker: a client that is disconnected misses messages unless the application replays them. Web PubSub MQTT support was documented as preview with significant gaps, so use Event Grid for a real MQTT broker.

### Azure Notification Hubs

A push notification engine that sends to mobile platforms through Apple Push Notification service (APNs), Firebase Cloud Messaging (FCM) and Windows Notification Service (WNS). It handles device registration, tags and templates. It is one-way and best effort because delivery depends on the platform services. Google ended the legacy FCM HTTP interface on 20 June 2024, so designs must use FCM v1. Cross-region recovery replicates metadata only, not device registrations, so mobile clients should re-register on start.

### Azure Relay

Azure Relay exposes a service that runs behind a firewall without opening inbound ports. Hybrid Connections uses WebSockets and HTTP and works from any platform. WCF Relay is the legacy offering for .NET Framework. Relay is for synchronous request-response across a network boundary. It does not store messages, so it is not a substitute for a queue. For most new designs, private connectivity (see [Hybrid connectivity](#/hybrid-connectivity)) or a Service Bus queue is a better starting point.

### Kafka options on Azure

- **Event Hubs Kafka endpoint:** Kafka producers and consumers (protocol version 1.0 and later) connect by configuration change. No brokers to run. Best when you need the Kafka wire protocol, not the whole Kafka platform.
- **Apache Kafka and Apache Flink on Confluent Cloud:** an Azure Native Integrations service. You provision it from the Azure portal, sign in with Microsoft Entra ID and pay through the Azure bill. Best when you need full Kafka semantics and the Confluent ecosystem as a managed service. The data plane is operated by Confluent, so check residency, private networking and support boundaries.
- **Kafka on Azure Kubernetes Service (AKS) with Strimzi:** Microsoft publishes guidance, and recommends it only when you need full control or features missing from managed services. Open-source software is outside the AKS SLA and support.
- **Kafka on Azure HDInsight:** still available (HDInsight 5.1). HDInsight 4.0 and 5.0 were retired on 31 March 2025, and HDInsight on AKS was retired on 31 January 2025. Treat it as an option for existing estates, not a default for new ones (field experience).

## Delivery guarantees, ordering and failure handling

These five questions decide whether a messaging design survives production. Ask them of every proposal.

**Duplicates.** Every service here can deliver a message more than once: a lock expires, a consumer crashes after doing the work but before settling, a checkpoint lags, a push delivery times out after the handler succeeded. Service Bus duplicate detection removes duplicate *sends* inside its window. It does not prevent redelivery. Make handlers idempotent with a natural key or a processed-message table.

**Ordering.** Only two mechanisms exist. Service Bus sessions give FIFO per session ID with one consumer holding the session lock. Event Hubs gives order per partition, so events that must stay in order need the same partition key. Event Grid and Queue Storage give no ordering. Global ordering across all messages is a design smell: ask what the real ordering scope is (per customer, per order, per device).

**Poison messages.** A message that always fails must leave the main flow.

| Service | Built-in handling | What the team must add |
|---|---|---|
| Service Bus | Moves to the DLQ after the maximum delivery count, on TTL expiry if enabled, or on explicit dead-letter | DLQ monitoring, alerting and a resubmit or discard process |
| Event Grid | Optional dead-letter to Blob Storage after retries | Enable it, monitor the container, build replay |
| Event Hubs | None | Catch, write the event to a parking store, then checkpoint past it |
| Queue Storage | Dequeue count only | Move to an application-managed poison queue (the Azure Functions trigger does this for you) |

**Back-pressure.** A queue hides overload until it is full. Decide what happens when consumers fall behind: scale consumers on queue length or consumer lag, throttle producers, or shed load. Service Bus rejects sends when an entity reaches its size limit. Standard tier throttles on shared capacity. Event Hubs throttles when throughput units are exceeded, and data older than retention is gone even if nobody read it. Size the backlog you can absorb as (outage duration you must ride through) multiplied by (ingress rate), and compare it to entity size or retention.

**Competing consumers.** Queues and subscriptions scale out by adding consumers. Sessions restrict a session to one consumer at a time. Event Hubs allows one active reader per partition per consumer group, so the partition count is the ceiling on parallelism. See [Cloud design patterns](#/patterns).

> [!WARNING]
> "Exactly once" in a proposal usually means at-least-once delivery plus an idempotent consumer. If the design relies on the broker alone for exactly-once processing, it is wrong. Microsoft's own comparison describes Service Bus as at least once, with ordered and deduplicated behavior available through sessions and duplicate detection.

## Head-to-head

### Service Bus queues or Storage queues?

| Question | Storage queues | Service Bus queues |
|---|---|---|
| Ordering | No | FIFO with sessions |
| Delivery | At least once | At least once (peek-lock) or at most once (receive and delete) |
| Dead-lettering | Application-managed | Automatic |
| Duplicate detection, transactions, batched send | No | Yes |
| Maximum message size | 64 KB | 256 KB, or up to 100 MB on Premium |
| Maximum queue size | Bounded by the storage account | 1 GB to 80 GB |
| Receive model | Polling | Long polling over AMQP |
| Publish-subscribe | No | Topics and subscriptions |

Choose Storage queues when the backlog can exceed 80 GB, the requirements are basic and cost matters most. Choose Service Bus when any of ordering, transactions, duplicate detection, automatic dead-lettering or publish-subscribe is needed, or when consumers benefit from long polling. Field experience: teams that start on Storage queues and later need a DLQ or ordering end up rebuilding broker features in application code. If the message is a business command, start on Service Bus Standard.

### Event Grid or Service Bus topics?

Both do publish-subscribe with filters. The difference is who is responsible for delivery.

- Event Grid pushes to handlers and gives up after its retry window. Subscribers need to be available. It is the only choice for events raised by Azure services.
- Service Bus topics hold each subscriber's copy durably until that subscriber pulls and settles it. Subscribers can be offline, get sessions and a DLQ, and can take part in transactions.

Choose Event Grid when events are notifications, subscribers are serverless or webhook based, and an occasional lost event is recoverable. Choose Service Bus topics when each subscriber must process every message, or when subscribers sit behind private endpoints.

> [!TRADEOFF]
> Event Grid namespace topics with pull delivery narrow the gap: queue-like semantics, up to 7 days of retention and Private Link. They still lack sessions, transactions and duplicate detection. Microsoft's guidance is to use Service Bus when those are required.

### Event Hubs or Event Grid?

Event Grid routes individual events to handlers and forgets them. Event Hubs stores a stream that consumers read and re-read. Choose Event Grid for "tell these systems that X happened". Choose Event Hubs for "keep everything that happened so several systems can process it, at volume, possibly again". They combine well: Event Grid can deliver to an event hub, and Event Hubs raises Event Grid events (for example when a Capture file is written).

### Event Hubs or Apache Kafka?

| Need | Event Hubs Kafka endpoint | Managed or self-run Kafka |
|---|---|---|
| Kafka producer and consumer clients | Yes | Yes |
| No brokers, patching or rebalancing to manage | Yes | Confluent Cloud: yes. AKS or HDInsight: no |
| Kafka Streams, Kafka transactions | Public preview, Premium and Dedicated only | Yes |
| Log compaction | Standard and above | Yes |
| Retention beyond 90 days, tiered storage, ksqlDB, broker-side plugins | No | Yes |
| Azure-native identity, private endpoints, Azure Monitor | Yes | Varies |

Choose Event Hubs when applications only need to produce and consume with Kafka clients. Choose Confluent Cloud or Kafka on AKS when the workload depends on the wider Kafka platform or exact broker behavior. In a review, ask which Kafka APIs the application really uses: most use produce and consume only.

## Combining services

Using more than one is normal. The services are designed to chain.

```mermaid
flowchart LR
  src["Azure service or application"] --> eg["Event Grid topic"]
  eg --> fn["Azure Functions (notifications)"]
  eg --> sbq["Service Bus queue (work to do)"]
  eg --> eh["Event Hubs (analytics stream)"]
  sbq --> worker["Worker with DLQ and retries"]
  eh --> analytics["Stream processing"]
```

- **Event Grid to Service Bus:** route selected events into a queue or topic when the reaction must be reliable. Event Grid does the fan-out and filtering, Service Bus adds durability, a DLQ and private consumption. This is also the documented way to deliver events to consumers in a virtual network.
- **Event Grid to Event Hubs:** collect events as a stream for analytics or audit.
- **Service Bus to Event Grid:** Service Bus can raise an event when messages are waiting and no receiver is active, so a function or logic app wakes up to drain an idle queue instead of polling. Note this integration does not follow a Geo-Replication promotion.
- **Event Hubs plus Service Bus:** a stream processor reads the stream and emits commands to a queue for the small subset of events that need a guaranteed business action.

A common shape for a transactional system: Service Bus for commands, Event Grid for cross-domain notifications, Event Hubs for telemetry. Microsoft's enterprise integration reference architecture uses Service Bus and Event Grid together in this way. See [APIs, workflows and integration](#/integration).

## Reliability and disaster recovery behavior

| Service | Zone failure | Region failure | What you lose |
|---|---|---|---|
| Service Bus | Automatic zone redundancy on all tiers, synchronous | Premium Geo-Replication: metadata and data, one secondary region, synchronous or asynchronous, customer-initiated promotion. Premium Geo-Disaster Recovery: metadata only behind an alias. Standard: application-level only | With Geo-Disaster Recovery, all messages in the failed region until it returns. With asynchronous Geo-Replication, up to the configured lag |
| Event Grid | Automatic. Some data loss possible | Metadata-only recovery to the paired region for custom topics and domains, Microsoft-initiated. Not supported for namespaces | In-flight events. Publishers need a second topic in another region and client-side failover to stay available |
| Event Hubs | Automatic on all tiers (Dedicated needs three or more capacity units) | Geo-replication on Premium and Dedicated: metadata, data and consumer offsets, customer-initiated promotion. Geo-disaster recovery on Standard and above: metadata only | With geo-disaster recovery, all unread events in the failed region |
| Queue Storage | Zone-redundant storage if selected | Geo-redundant storage with account failover | Recent writes not yet replicated (asynchronous) |
| IoT Hub | Automatic in supported regions | Asynchronous replication to the paired region; manual or Microsoft-initiated failover | Unread device-to-cloud messages |

Points that change a design:

- Service Bus Geo-Replication and Geo-Disaster Recovery cannot be combined on one namespace. Microsoft recommends Geo-Replication for most scenarios.
- Synchronous replication gives a recovery point objective (RPO) of zero but ties write availability and latency to both regions. Asynchronous replication throttles the primary when lag exceeds the configured maximum.
- Promotion is never automatic. Someone, or some automation, must decide. Build and rehearse that runbook.
- A forced promotion can lose or duplicate messages. Idempotent consumers are part of the disaster recovery (DR) design.
- Metadata-only pairing means a consumer in the secondary region starts with empty queues. That is acceptable for some workloads (events that producers can resend) and not for others (orders).

For side-by-side comparison with other services see the [Service resiliency matrix](#/service-resiliency-matrix) and [Disaster recovery strategies](#/dr-strategies).

## Private networking by tier

| Service | Tier needed for private endpoints | Notes |
|---|---|---|
| Service Bus | Premium | Service endpoints are also Premium only. Standard supports IP filtering without the trusted services option |
| Event Hubs | Standard, Premium or Dedicated | Basic has no network isolation features |
| Event Grid | Any, for publishing to custom topics, domains and namespaces | Not for system topics. Push delivery cannot reach private endpoints: deliver to Service Bus, Event Hubs or Storage with managed identity, or use pull delivery |
| Queue Storage | Any | Private endpoint on the storage account queue endpoint |
| IoT Hub | Supported | Covers device ingress and the built-in Event Hubs-compatible endpoint. Egress to your resources uses managed identity with trusted Microsoft services |
| Web PubSub and SignalR Service | Supported | Check shared private endpoints for upstream calls |

The usual cost surprise is Service Bus: a landing zone policy that denies public network access forces Premium for every namespace, including small ones. Raise it early. See [Private connectivity to PaaS](#/private-connectivity).

## Cost models

- **Service Bus Basic and Standard:** pay per operation. Cheap at low volume. Polling, lock renewal and filter evaluation all count as work.
- **Service Bus Premium:** fixed hourly charge per messaging unit. Start with one or two units and scale on CPU and memory metrics. Autoscale by messaging unit is possible but billed by the peak in each hour.
- **Event Grid Basic:** per operation in 64 KB units, including failed delivery attempts. A misbehaving handler multiplies cost through retries.
- **Event Grid Standard:** throughput units per hour plus operations.
- **Event Hubs:** capacity (TU, PU or CU) per hour. Standard adds a per-event ingress charge and a separate Capture charge. The cost driver is peak ingress, not average. Batching events reduces both unit pressure and per-event charges.
- **Queue Storage:** per transaction and per GB stored. The cheapest option when requirements are basic.

Relative position for a small workload, lowest first: Queue Storage, Service Bus Basic or Standard, Event Grid Basic, Event Hubs Standard, Service Bus Premium, Event Hubs Premium, Event Hubs Dedicated. See [Cost levers by service](#/cost-by-service).

## Common mistakes in proposed designs

- **Event Hubs used as a work queue.** No per-message settlement, no DLQ, parallelism capped by partitions. One bad event blocks a partition.
- **Service Bus used for telemetry.** Entity size limits and per-operation cost make it the wrong store for high-volume streams.
- **Event Grid used for commands.** A dropped event after the retry window is a lost business transaction.
- **No dead-letter plan.** The DLQ exists but nobody monitors, alerts on or drains it. Or Event Grid dead-lettering was never enabled.
- **Non-idempotent consumers** with comments such as "the broker guarantees exactly once".
- **Global ordering assumed.** A single session or single partition used to force order, removing all parallelism.
- **Partition count chosen by default** on Event Hubs Standard, then found to be too low and not changeable.
- **Lock duration ignored.** Handlers that take longer than the lock without renewal cause duplicate processing under load.
- **Large payloads in messages.** Use the Claim Check pattern instead of Premium large messages unless migrating a legacy system.
- **Geo-Disaster Recovery assumed to copy messages.** It copies metadata only on Service Bus and Event Hubs.
- **Private push from Event Grid assumed.** Push delivery cannot reach a private endpoint.
- **Basic tier in production.** Service Bus Basic has no topics, sessions or duplicate detection. Event Hubs Basic has one consumer group, no Kafka endpoint and no network isolation.
- **Shared access keys everywhere.** Use Microsoft Entra ID and managed identities, and disable local authentication where the service supports it. See [Identity with Microsoft Entra](#/identity).

> [!REVIEW]
> Questions to ask about any messaging design:
>
> - Is each message a command, a discrete event or part of a stream? Does the chosen service match?
> - What happens if a message is delivered twice? Show the idempotency key.
> - What is the ordering scope, and which mechanism (session ID or partition key) enforces it?
> - Where do poison messages go, who is alerted, and how are they resubmitted?
> - What is the largest message? Is the Claim Check pattern used for anything near the limit?
> - What backlog builds during a consumer outage of the agreed duration, and does it fit the entity size or retention?
> - How do consumers scale, and what caps that (sessions, partitions, downstream limits)?
> - Which tier is used, and which requirement justifies it (private endpoints, message size, retention, geo-replication)?
> - What is the RPO for in-flight messages on region loss? Is it metadata-only pairing or data replication? Who triggers promotion?
> - Can producers keep working when the broker is unavailable (outbox, local buffer, retry)?
> - Is authentication through Microsoft Entra ID with least-privilege data-plane roles?
> - Is there an alert on queue depth, DLQ depth, consumer lag and throttled requests?

## Decision tree

{{tree:messaging-selection}}

For where messaging fits into workflow and API design, see [APIs, workflows and integration](#/integration). For event-driven and microservices styles, see [Architecture styles and design principles](#/architecture-styles).

## Sources

- [Asynchronous messaging options](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/messaging)
- [Compare Azure messaging services](https://learn.microsoft.com/en-us/azure/service-bus-messaging/compare-messaging-services)
- [Service Bus Premium messaging](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-premium-messaging)
- [Service Bus quotas](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-quotas)
- [Service Bus dead-letter queues](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-dead-letter-queues)
- [Service Bus message transfers, locks and settlement](https://learn.microsoft.com/en-us/azure/service-bus-messaging/message-transfers-locks-settlement)
- [Service Bus duplicate detection](https://learn.microsoft.com/en-us/azure/service-bus-messaging/duplicate-detection)
- [Service Bus Geo-Replication](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-geo-replication)
- [Service Bus Geo-Disaster Recovery](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-geo-dr)
- [Reliability in Azure Service Bus](https://learn.microsoft.com/en-us/azure/reliability/reliability-service-bus)
- [Storage queues and Service Bus queues compared](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-azure-and-service-bus-queues-compared-contrasted)
- [Choose the right Event Grid tier](https://learn.microsoft.com/en-us/azure/event-grid/choose-right-tier)
- [Event Grid message delivery and retry](https://learn.microsoft.com/en-us/azure/event-grid/delivery-and-retry)
- [Event Grid event handlers](https://learn.microsoft.com/en-us/azure/event-grid/event-handlers)
- [Deliver events to private endpoints](https://learn.microsoft.com/en-us/azure/event-grid/consume-private-endpoints)
- [Event Grid quotas and limits](https://learn.microsoft.com/en-us/azure/event-grid/quotas-limits)
- [Event Grid MQTT broker overview](https://learn.microsoft.com/en-us/azure/event-grid/mqtt-overview)
- [Reliability in Azure Event Grid](https://learn.microsoft.com/en-us/azure/reliability/reliability-event-grid)
- [Compare Event Hubs tiers](https://learn.microsoft.com/en-us/azure/event-hubs/compare-tiers)
- [Event Hubs quotas and limits](https://learn.microsoft.com/en-us/azure/event-hubs/event-hubs-quotas)
- [Event Hubs for Apache Kafka](https://learn.microsoft.com/en-us/azure/event-hubs/azure-event-hubs-apache-kafka-overview)
- [Event Hubs geo-replication](https://learn.microsoft.com/en-us/azure/event-hubs/geo-replication)
- [Reliability in Azure Event Hubs](https://learn.microsoft.com/en-us/azure/reliability/reliability-event-hubs)
- [Introduction to Azure Queue Storage](https://learn.microsoft.com/en-us/azure/storage/queues/storage-queues-introduction)
- [Queue Storage scalability targets](https://learn.microsoft.com/en-us/azure/storage/queues/scalability-targets)
- [Choose an IoT Hub tier](https://learn.microsoft.com/en-us/azure/iot-hub/iot-hub-scaling)
- [Reliability in Azure IoT Hub](https://learn.microsoft.com/en-us/azure/reliability/reliability-iot-hub)
- [Communicate with IoT Hub using MQTT](https://learn.microsoft.com/en-us/azure/iot-hub/iot-mqtt-connect-to-iot-hub)
- [What is Azure IoT Operations?](https://learn.microsoft.com/en-us/azure/iot-operations/overview-iot-operations)
- [Azure Web PubSub overview](https://learn.microsoft.com/en-us/azure/azure-web-pubsub/overview)
- [Azure Web PubSub FAQ](https://learn.microsoft.com/en-us/azure/azure-web-pubsub/resource-faq)
- [Reliability in Azure SignalR Service](https://learn.microsoft.com/en-us/azure/reliability/reliability-signalr)
- [Notification Hubs migration to FCM v1](https://learn.microsoft.com/en-us/azure/notification-hubs/notification-hubs-gcm-to-fcm)
- [What is Azure Relay?](https://learn.microsoft.com/en-us/azure/azure-relay/relay-what-is-it)
- [Apache Kafka migration to Azure](https://learn.microsoft.com/en-us/azure/architecture/guide/hadoop/apache-kafka-migration)
- [Apache Kafka and Apache Flink on Confluent Cloud](https://learn.microsoft.com/en-us/azure/partner-solutions/apache-kafka-confluent-cloud/overview)
- [Kafka on Azure Kubernetes Service overview](https://learn.microsoft.com/en-us/azure/aks/kafka-overview)
