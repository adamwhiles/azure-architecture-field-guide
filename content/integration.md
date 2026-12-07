# APIs, workflows and integration

This page helps you choose between Azure API Management tiers and network models, between Azure Logic Apps, Azure Functions, Durable Functions, Azure Data Factory and Power Automate, and helps you judge whether a proposed integration design is using the right tool for each job.

## Which integration service

Integration proposals usually mix four different jobs. Separate them first, then pick one service per job.

| Job | Default service | Use something else when |
|---|---|---|
| Publish, secure, throttle and govern APIs | Azure API Management | One or two internal APIs with no consumers to onboard: platform ingress is enough |
| Orchestrate a multistep process across systems with connectors | Azure Logic Apps | Developers want code-first orchestration: Durable Functions. Business users own it: Power Automate |
| Run a small piece of code in response to a trigger | Azure Functions | The logic is long-running and stateful: Durable Functions |
| Move and transform bulk data on a schedule | Azure Data Factory or Data Factory in Microsoft Fabric | Record-at-a-time messages between applications: Logic Apps or messaging |
| Notify other systems that something happened | Azure Event Grid | The receiver must not miss it: Azure Service Bus. See [Messaging and eventing](#/messaging) |
| Exchange business documents with partners (B2B, EDI) | Logic Apps with an integration account | Existing BizTalk Server estate: plan migration to Logic Apps |

| Service | Who builds it | Unit of work | State | Connectors | Private networking | Pricing model |
|---|---|---|---|---|---|---|
| API Management | API platform team | HTTP request | Stateless (policies, cache, counters) | Not applicable | Tier dependent, see below | Per call (Consumption) or per unit hour |
| Logic Apps Consumption | Integrators | Workflow run | Stateful | 1,400+ managed connectors | No virtual network integration | Per execution |
| Logic Apps Standard | Integrators and developers | Workflow run | Stateful or stateless | Built-in (in process) and managed | Virtual network integration and private endpoints | Hosting plan |
| Azure Functions | Developers | Function invocation | Stateless | Triggers and bindings (about a dozen types) | Flex Consumption, Premium, Dedicated | Per execution or per instance |
| Durable Functions | Developers | Orchestration instance | Stateful, code-first | Via activity functions | As Functions | As Functions plus the state store |
| Data Factory | Data engineers | Pipeline run | Stateless activities | Data store connectors | Managed virtual network, self-hosted integration runtime | Per activity run and compute time |
| Power Automate | Business users | Flow run | Stateful | Same connector ecosystem as Logic Apps | Power Platform controls | Per-user license |

{{tree:integration-service}}

## Azure API Management

Azure API Management (APIM) is a gateway, a management plane and a developer portal. In a review, most of the risk sits in three choices: the tier, the network model and what sits in front of it.

- **Best fit:** Many APIs or many consumers. A need for consistent authentication, quotas, transformation, versioning and analytics. A facade over legacy or mixed backends. An AI gateway in front of model deployments.
- **Avoid when:** There is one API, one consumer and no policy need. The requirement is only Transport Layer Security (TLS) termination, routing or a web application firewall (WAF).
- **Pros:** Policy engine with layered scopes, subscription keys and products, built-in and external cache, developer portal, revisions and versions, backend pools with circuit breakers, Microsoft Entra ID token validation, workspaces for federated teams.
- **Cons and trade-offs:** Another hop and another critical dependency. Classic tiers take a long time to deploy and scale. Policies become business logic if nobody stops it. Cost per unit is significant on Premium tiers.
- **Gotchas:** Tier changes between classic and v2 are not in place. Rate-limit counters are per region and per gateway type. The managed gateway does not include a WAF.
- **Cost model:** Consumption bills per call. All other tiers bill per unit hour. The v2 tiers include a request allowance and then charge per request. Workspace gateways and Premium self-hosted gateways are billed separately.
- **Reliability:** Zone redundancy and multi-region are Premium features, with differences between classic and v2 (see below). The Developer tier has no service level agreement (SLA).

### Tiers

There are two generations. Microsoft states there are no changes to the classic tiers, and all three v2 tiers are generally available (Premium v2 reached general availability in November 2025). The v2 tiers are for new instances: there is no in-place upgrade or automated migration from classic.

| Tier | Intended use | SLA | Maximum scale units | Built-in cache |
|---|---|---|---|---|
| Consumption | Serverless, sporadic traffic, scale to zero | Yes | Automatic | None (external cache only) |
| Developer | Non-production evaluation of Premium classic features | No | 1 | 10 MB |
| Basic | Entry-level production (classic) | Yes | 2 | 50 MB |
| Standard | Medium-volume production (classic) | Yes | 4 | 1 GB |
| Premium | Enterprise, multi-region, full virtual network injection (classic) | Yes | 12 per region | 5 GB |
| Basic v2 | Development and small production | Yes | 10 | 250 MB |
| Standard v2 | Production with private backends | Yes | 10 | 1 GB |
| Premium v2 | Enterprise with isolation and zones | Yes | 30 | 5 GB |

Read the current percentages on the SLA page. They depend on tier and on deploying units across zones or regions.

### Capabilities by tier

| Capability | Consumption | Developer | Basic | Standard | Premium | Basic v2 | Standard v2 | Premium v2 |
|---|---|---|---|---|---|---|---|---|
| Virtual network injection | No | Yes | No | No | Yes (external or internal) | No | No | Yes (gateway only) |
| Outbound virtual network integration | No | Not applicable | No | No | Not applicable | No | Yes | Yes |
| Inbound private endpoint | No | Yes | Yes | Yes | Yes | No | Yes | Yes |
| Reach private backends | No | Yes | No | No | Yes | No | Yes | Yes |
| Availability zones | No | No | No | No | Yes | No | See note | Yes |
| Multi-region gateways in one instance | No | No | No | No | Yes | No | No | No |
| Self-hosted gateway | No | Yes (one node) | No | No | Yes | No | No | No |
| Workspaces | No | No | No | No | Yes | Yes | Yes | Yes |
| Developer portal | No | Yes | Yes | Yes | Yes | Yes | Yes | Yes |
| Autoscale | Automatic | No | Yes | Yes | Yes | Yes | Yes | Yes |
| Backup and restore | No | Yes | Yes | Yes | Yes | No | No | No |
| Static IP | No | Yes | Yes | Yes | Yes | No | No | No |
| Multiple custom gateway domains | No | Yes | No | No | Yes | No | No | Yes |

> [!NOTE]
> Microsoft pages currently disagree on Standard v2 and availability zones. The feature comparison lists zones for the Premium tiers only. The newer reliability guide says Premium v2 and Standard v2 can distribute units across zones. Confirm against the reliability guide and the portal for your region before relying on it.

Other v2 gaps to check in a review: no multi-region deployment, no self-hosted gateway, no backup and restore, no cipher configuration, no free managed TLS certificate, no resource move, and availability in a subset of regions. Workspace gateways are available in fewer regions still.

> [!CHANGED]
> Since 2023: the v2 tiers arrived (Basic v2, Standard v2, then Premium v2). The stv1 compute platform was retired on 31 August 2024. The built-in Git repository and the direct management API were retired on 15 March 2025. Trusted service connectivity from the gateway to Storage, Key Vault, Service Bus, Event Hubs and Container Registry was retired on 15 March 2026, so those backends now need explicit network access. The built-in analytics dashboard retires on 15 March 2027 in favor of the Azure Monitor based dashboard.

### Network models

Four different mechanisms exist. Proposals frequently name the wrong one for the tier.

| Model | Tiers | Inbound | Outbound to backends |
|---|---|---|---|
| Classic injection, external mode | Developer, Premium | Public IP on an external load balancer | Inside the virtual network |
| Classic injection, internal mode | Developer, Premium | Private IP on an internal load balancer. Gateway, portal and management endpoints are all private | Inside the virtual network |
| Premium v2 injection | Premium v2 | Gateway on a private IP in a dedicated delegated subnet | Inside the virtual network and peered networks |
| Outbound integration | Standard v2, Premium v2 | Public by default. Add an inbound private endpoint to make it private | Through a delegated subnet in one virtual network |
| Inbound private endpoint only | Developer, Basic, Standard, Premium, Standard v2, Premium v2 | Private endpoint to the managed gateway. Public access can then be disabled | No change |

- Premium v2 injection is simpler than classic injection: Microsoft says it needs no route tables or service endpoints. It must be chosen at creation, and you cannot switch between injection and integration later. The subnet needs a minimum of /27 (Microsoft recommends /24).
- Classic internal mode puts every endpoint behind the internal load balancer. You own private DNS for all hostnames.
- A private endpoint covers the managed gateway only, not self-hosted or workspace gateways.
- Basic v2 and Consumption have no network isolation. If policy requires private backends or private inbound, they are out.

See [Private connectivity to PaaS](#/private-connectivity) and the [private access decision tree](#/tree/private-access).

### Placement with Application Gateway and Azure Front Door

APIM has no WAF. Put a WAF in front when APIs are exposed to the internet.

```mermaid
flowchart LR
  client["Internet clients"] --> fd["Azure Front Door Premium (WAF)"]
  fd --> pe["Private Link origin"]
  pe --> apim["API Management gateway"]
  internal["Internal clients"] --> apim
  apim --> be["Private backends"]
```

- **Application Gateway in front of internal-mode APIM** is the long-standing pattern for classic Premium: Application Gateway (WAF_v2) has public and private listeners, the backend pool is the APIM internal address, and a custom health probe and matching hostnames and certificates are required. Internal consumers go straight to APIM.
- **Azure Front Door in front of APIM** suits global entry. Lock the origin with the Front Door service tag and a check on the Front Door ID header. A Private Link origin needs Front Door Premium and, for classic tiers, an APIM instance that is not injected into a virtual network (use the inbound private endpoint). An injected instance must be in external mode to be a direct Front Door origin, so internal mode needs Application Gateway in between.
- **Both** (Front Door, then Application Gateway, then APIM) appears in regulated designs. Challenge it: three hops, three sets of certificates and timeouts, and two WAFs to tune.

See [Load balancing and application delivery](#/load-balancing) and the [edge protection decision tree](#/tree/edge-protection).

### Policies that matter architecturally

| Policy | What to check |
|---|---|
| Rate limit and rate limit by key | Protects backends from bursts. Counters are per gateway region and approximate across instances. The by-key variants are not available on Consumption |
| Quota and quota by key | Enforces a commercial or fairness allowance over a longer period. By-key is not available on Consumption |
| Cache lookup and store | Built-in cache is not available on Consumption or the self-hosted gateway. Use an external cache for cross-region consistency or large objects |
| Validate JWT and validate Microsoft Entra token | Authenticate at the gateway. The backend should still validate or trust only the gateway network path |
| Backend pools | Round-robin, weighted or priority load balancing across up to 30 backends, with session awareness |
| Circuit breaker | Trips on failure conditions and returns HTTP 503 while open. Honors the Retry-After header. Not supported on Consumption, one rule per backend |
| Retry | Combine with the circuit breaker carefully. Retries against a failing backend amplify load |

Field experience: keep policies to cross-cutting concerns (identity, limits, routing, header and protocol transformation). Orchestration and business rules in policy XML are hard to test and hard to move.

### AI gateway, MCP servers and agent APIs

The AI gateway in Azure API Management is a set of capabilities of the normal gateway, not a separate product: token limits and quotas, token metrics, semantic caching (needs a compatible external cache), content safety, and backend pools with circuit breakers for spreading load across model deployments. APIM can also expose a REST API as a Model Context Protocol (MCP) server or front an existing MCP server (tools only, not on Consumption or in workspaces), and manage agent-to-agent APIs. Design guidance is on the [AI workload architecture](#/ai-architecture) page.

### API types

- **REST and OData:** all gateways.
- **GraphQL:** pass-through on all tiers. Synthetic GraphQL (resolvers defined in APIM) is not supported in workspaces.
- **WebSocket:** pass-through on all tiers except Consumption, with per-unit connection limits.
- **gRPC:** self-hosted gateway. Support on classic managed gateways is in preview for instances created from January 2026. Not on v2 or Consumption.

### Reliability, DR and backup

- **Zones:** classic Premium and Premium v2. Use at least two units. On v2, zone redundancy is set at creation.
- **Multi-region:** classic Premium only. Only the gateway is deployed to secondary regions. The management plane and developer portal stay in the primary region. If the primary region fails, secondary gateways continue with the last configuration they received, but you cannot change configuration until the primary returns. Rate-limit counters and cache are per region. In internal virtual network mode, you own cross-region routing to the regional gateways.
- **Premium v2 across regions:** no multi-region feature. Deploy an instance per region, deploy configuration to each through infrastructure as code, and route with Azure Front Door.
- **Backup and restore:** classic tiers except Consumption. Backups expire after 30 days and restore to the same tier. Not included: custom domain certificates, virtual network settings, managed identity and developer portal content. Microsoft gives no fixed recovery point objective (RPO): it depends on your backup frequency.
- **v2 disaster recovery (DR):** no backup and restore. Recovery is redeploying from source control. Treat the pipeline as the DR mechanism and test it.

See the [Service resiliency matrix](#/service-resiliency-matrix).

### Self-hosted gateway and workspaces

The self-hosted gateway is a container that runs the gateway next to backends on premises or in another cloud, managed from the Azure instance. It is available on Developer (one node) and classic Premium. It needs outbound HTTPS to the instance configuration endpoint, keeps running on its last configuration if that link drops, and lacks the built-in cache, credential manager and Azure Monitor resource logs. Rate-limit counts are not shared with the managed gateway.

Workspaces let teams own their APIs inside a shared instance. They are generally available on Premium, Premium v2, Standard v2 and Basic v2. Dedicated workspace gateways (Premium and Premium v2) give runtime isolation and are billed per unit. Workspaces do not support self-hosted gateways, credential manager, external cache, synthetic GraphQL or MCP servers.

### Azure API Center

Azure API Center is a design-time inventory: one catalog of all APIs (including ones not behind APIM) for discovery and governance. It complements the runtime gateway and does not replace it. It can register and synchronize MCP servers. Plans are Free and Standard. The Standard plan is available at no extra cost when linked to an eligible APIM instance.

### When API Management is overkill

| Need | Lighter option |
|---|---|
| TLS termination, path routing, WAF for a regional app | Application Gateway |
| Global entry, caching, WAF | Azure Front Door |
| Ingress, traffic splitting, built-in authentication, IP restrictions for a few services | Azure Container Apps ingress or an AKS ingress controller |
| Token validation only | Built-in authentication on App Service, Functions or Container Apps |
| A simple proxy in front of functions | Not Azure Functions Proxies: that is a legacy feature of runtime versions 1.x to 3.x. Microsoft points to API Management as the replacement |

Microsoft's microservices guidance says to prefer built-in platform offerings when they meet requirements. APIM earns its place when you need consumer onboarding, quotas per consumer, transformation, or governance across teams.

### Classic tiers or v2 tiers?

| Choose | When |
|---|---|
| Premium v2 | New enterprise deployment that needs isolation, zones and high scale, and can live without multi-region and self-hosted gateways |
| Standard v2 | Production that needs private backends or a private inbound endpoint at moderate cost |
| Basic v2 | Small production or development, public endpoints acceptable |
| Premium (classic) | Multi-region gateways in one instance, self-hosted gateway, internal mode with portal and management endpoints private, backup and restore, or a region without v2 |
| Standard or Basic (classic) | Existing instances, or a need for backup and restore or a static IP without Premium |
| Consumption | Sporadic traffic and no network isolation requirement |
| Developer | Non-production only |

{{tree:api-management-tier}}

## Azure Logic Apps

Logic Apps runs workflows built from a trigger and actions, with a large connector library. The first decision is Consumption or Standard.

### Logic Apps Consumption or Standard?

| Aspect | Consumption | Standard |
|---|---|---|
| Hosting | Multitenant | Single tenant |
| Workflows per resource | One | Many |
| Workflow types | Stateful | Stateful and stateless |
| Pricing | Per execution | Hosting plan, plus storage transactions for stateful workflows |
| Virtual network integration and private endpoints | No | Yes |
| Connectors | Managed (shared) | Built-in connectors that run in process, plus managed |
| Local development and debugging | No, develop against a running Azure resource | Yes, in Visual Studio Code |
| Availability zones | Automatic | Optional, set when the plan is created |
| Data location | Replicated to the paired region | Stays in region |
| Run duration limit | 90 days | Stateful 90 days by default. Stateless 5 minutes by default |

- **Best fit, Consumption:** Low or sporadic volume, a handful of workflows, public endpoints acceptable, quick automation.
- **Best fit, Standard:** Private networking, many related workflows deployed together, predictable cost at volume, low-latency stateless workflows, local development and pipelines, B2B.
- **Avoid when:** The process is compute heavy or needs complex code (use Functions). The work is bulk data movement (use Data Factory).
- **Pros:** Fastest route to working integration with software as a service (SaaS) and enterprise systems. Visual run history helps support teams. Built-in retry policies per action.
- **Cons and trade-offs:** Large workflows are hard to review, test and diff. Per-action billing on Consumption penalizes chatty loops. Standard has an always-on cost.
- **Gotchas:** Stateless workflows keep no run history, accept push triggers only and cannot use managed connector triggers. The workflow type is fixed at creation. Managed connector webhook triggers do not work behind private endpoints. Zone redundancy on Standard cannot be changed after the plan is created and needs zone-redundant storage for stateful workflows.
- **Cost model:** Consumption charges per trigger and action execution, with managed connectors priced at Standard or Enterprise level. Standard charges for the plan instances. Built-in operations are included in the plan.
- **Reliability:** Consumption is zone redundant automatically. Standard needs at least two instances and zone redundancy enabled at creation. For multi-region, deploy to two regions and make triggers and connections safe to run active-passive.

### Standard hosting options

- **Workflow Service Plan (WS1, WS2, WS3):** the default. Scales elastically.
- **App Service Environment v3:** fully isolated, Windows plans only. Choose it when you already run an App Service Environment or need dedicated hardware isolation.
- **Hybrid:** runs the Standard runtime on your own Azure Arc-enabled Kubernetes cluster through the Azure Container Apps extension, with a SQL database for state and a Server Message Block (SMB) share for artifacts. It is partially connected, not air-gapped: the management plane stays in Azure. It is available in a limited set of regions and does not support deployment slots or managed identity authentication for connectors.

> [!CHANGED]
> The Integration Service Environment (ISE) was retired on 31 August 2024. Its replacement is Logic Apps Standard. Hosting Standard on a Functions Premium plan or App Service Environment v1 or v2 is no longer available. A preview offering named Azure Logic Apps Automation also exists for dynamic, AI-driven workflows: treat it as preview.

### Connectors and networking

- **Built-in connectors** run inside the Logic Apps runtime. In Standard they use the app's virtual network integration, so they can reach private endpoints and on-premises systems over ExpressRoute or VPN without a gateway.
- **Managed connectors** are hosted by Microsoft in shared infrastructure. Calls leave from Microsoft-published outbound IP addresses (the `AzureConnectors` service tag), not from your virtual network. Target systems must allow those addresses or be reached another way.
- **On-premises data gateway** is an agent installed on a server in your network that relays managed connector calls to on-premises sources such as SQL Server, SAP, file systems, IBM MQ and Oracle. Install it on several machines as a cluster for high availability. Consumption can reach on-premises sources only this way.

In a review of a Standard design that claims "fully private", list every connector and mark it built-in or managed. Each managed connector is a path outside the virtual network.

### B2B, integration accounts and rules

An integration account stores trading partners, agreements, schemas, maps and certificates for AS2, X12, EDIFACT and RosettaNet. Tiers are Free (exploration, no SLA), Basic, Standard and Premium. Consumption workflows need a linked integration account for B2B operations. In Standard, XML and Liquid operations work without one, while some B2B operations still require the link. The Azure Logic Apps Rules Engine (Standard) runs business rules and is the migration target for BizTalk rules.

### Agentic workflows

Logic Apps supports agent loops: a workflow in which a large language model decides which tools (workflow actions) to call. Autonomous and conversational agent workflow types exist. The capability is in preview for Consumption and carries no preview label for Standard, where it is limited to stateful workflows. Exposing a Standard logic app as a remote MCP server is in preview. See [Agents and orchestration](#/ai-agents) for when a workflow-hosted agent is the right shape.

## Azure Functions and Durable Functions

Azure Functions is the code-first option for integration glue: a trigger, a few bindings and custom logic. Durable Functions adds stateful orchestration in code: function chaining, fan-out and fan-in, human approval with timeouts, and long waits without holding compute.

- **Best fit:** Custom transformation, protocol bridging, event handlers, and orchestrations that developers want under unit test and source control as code.
- **Avoid when:** The work is mostly calling SaaS connectors (Logic Apps is faster to build). The team has no developers to own it.
- **Gotchas:** Orchestrator code must be deterministic. The state store matters: Microsoft now recommends the Durable Task Scheduler, a managed backend, over the Azure Storage provider. The Netherite provider reaches end of support on 31 March 2028. The Durable Task SDKs let the same orchestration model run on other compute such as Container Apps and AKS.
- **Hosting:** Flex Consumption is the recommended serverless plan for new apps and supports virtual network integration. The original Consumption plan is now labeled legacy, and hosting on Linux in it retires on 30 September 2028. Support for the .NET in-process model ended on 10 November 2026: function apps should use the isolated worker model.

Hosting plans and scaling are covered on the [Compute services](#/compute) page and in the [Functions hosting plan decision tree](#/tree/functions-hosting-plan).

## Data movement: Azure Data Factory and Fabric Data Factory

Use a data integration service, not a workflow engine, for bulk extract, transform and load (ETL): copy activities, partitioned reads, mapping transformations and scheduled pipelines.

Microsoft now describes Data Factory in Microsoft Fabric as the next generation of Azure Data Factory and advises new users to start there. Azure Data Factory remains a supported platform as a service with no announced retirement.

| Aspect | Azure Data Factory | Data Factory in Fabric |
|---|---|---|
| Model | Platform as a service, pay as you go | Software as a service, Fabric capacity |
| Transformations | Mapping data flows | Dataflow Gen2 |
| On-premises access | Self-hosted integration runtime | On-premises data gateway |
| Private networking | Managed virtual network with managed private endpoints | Virtual network data gateway. Check current parity |
| SQL Server Integration Services (SSIS) | Azure-SSIS integration runtime | Run packages through Azure Data Factory and call from Fabric |
| Extras | | Copy job, mirroring, Apache Airflow jobs |

Choose Azure Data Factory when the estate is Azure platform services with strict network isolation, or when SSIS lift and shift is needed. Choose Fabric Data Factory when the analytics platform is Fabric. Existing factories can be mounted in Fabric as a first step. Platform choice is covered on the [Analytics platforms](#/analytics) page.

## Power Automate

Power Automate uses the same connector ecosystem and a similar designer, aimed at business users and licensed per user through Microsoft 365 and Power Platform. Governance is through the Power Platform admin center and data loss prevention policies, not Azure role-based access control.

## Event-driven integration with Event Grid

Event Grid connects systems without the publisher knowing the subscribers. Azure services publish system events, and applications publish custom events. Logic Apps and Automation runbooks subscribe through webhooks, and Azure Functions has a native trigger. Use it for notifications and triggers. When the reaction must not be lost, have Event Grid deliver into a Service Bus queue and process from there. Details are on the [Messaging and eventing](#/messaging) page.

## Orchestration or choreography

| | Orchestration | Choreography |
|---|---|---|
| Control | A central workflow calls each step and tracks state | Each service reacts to events and emits its own |
| Azure fit | Logic Apps, Durable Functions | Event Grid, Service Bus topics |
| Strengths | Visible end-to-end state, simple error handling and compensation, easy to answer "where is order 123" | Loose coupling, services evolve independently, no central bottleneck |
| Weaknesses | The orchestrator becomes a dependency and a change bottleneck | Flow is implicit, harder to monitor, cyclic dependencies appear over time |
| Choose when | The process has a clear owner, needs compensation (Saga) or human steps | Several teams react to the same facts and no single team owns the whole flow |

Most real systems use both: orchestration inside a bounded context, choreography between contexts. In a review, ask where the process state lives and how a stuck instance is found. See [Cloud design patterns](#/patterns) for Saga, Choreography and Compensating Transaction.

## BizTalk Server status

BizTalk Server 2020 is the final release. Microsoft's lifecycle page lists mainstream support ending on 12 April 2028 and extended support on 10 April 2030, and Microsoft expects sales to end on 31 March 2027. Microsoft names Azure Logic Apps as the successor: orchestrations map to workflows, business rules to the Rules Engine, and Business Activity Monitoring to Business Process Tracking. Any proposal that extends a BizTalk estate should include a migration plan and date. Host Integration Server 2020 has similar dates (mainstream to July 2028, extended to July 2030).

## Service Connector

Service Connector configures the connection between a compute service (App Service, Azure Functions, Azure Kubernetes Service) and a backing service: it sets network rules, identity or secrets, and application settings in one operation. It is a convenience layer over configuration you could write in infrastructure as code. Prefer explicit infrastructure as code for production so the connection is visible in review.

## Reference architectures

- **Basic enterprise integration:** API Management in front of Logic Apps, with Microsoft Entra ID and Key Vault. Synchronous, request-response integration.
- **Enterprise integration with a message broker and events:** adds Service Bus for reliable asynchronous work and Event Grid for notifications.

Use them as a baseline to compare a proposal against. The Cloud Adoption Framework articles for the Azure Integration Services landing zone accelerator were removed in 2026, although the repository remains.

## Head-to-head

### Logic Apps, Functions or Durable Functions?

| Question | Logic Apps | Functions | Durable Functions |
|---|---|---|---|
| Development style | Designer first, declarative | Code | Code |
| Long-running, stateful | Yes | No | Yes |
| Connectivity | 1,400+ connectors | A dozen or so binding types | Through activity functions |
| Monitoring | Run history in the portal, Azure Monitor | Application Insights | Application Insights and the scheduler dashboard |
| Testing | Harder to unit test | Normal unit tests | Normal unit tests with care for determinism |
| Who supports it | Integration team | Developers | Developers |

Choose Logic Apps when most steps are connector calls and operations staff need to see each run. Choose Functions for single-step custom logic. Choose Durable Functions when developers own a complex, long-running process and want it in code. Mixing is normal: a logic app that calls a function for the one complicated transformation.

### Logic Apps or Power Automate?

| Aspect | Logic Apps | Power Automate |
|---|---|---|
| Users | Professional integrators, developers, IT | Business users and citizen developers |
| Pricing | Azure consumption or hosting plan | Per-user license |
| Network isolation | Virtual network integration and private endpoints on Standard | Power Platform controls |
| Lifecycle | Azure DevOps or GitHub, infrastructure as code | Power Platform solutions |
| Administration | Azure portal and role-based access control | Power Platform admin center |

Choose Power Automate for personal and team productivity flows around Microsoft 365. Choose Logic Apps for system-to-system integration that needs source control, private networking, managed identity and Azure monitoring. A flow that has become business critical is a migration candidate: Microsoft documents a migration path.

### Data Factory or Logic Apps?

Data Factory moves data sets. Logic Apps moves messages and runs processes. Choose Data Factory when the unit of work is a table, file set or partition, volumes are large, and you need parallel copy and data transformations. Choose Logic Apps when the unit is one business document or event and the flow branches on content. A logic app looping over thousands of rows is a sign that the work belongs in Data Factory. A pipeline with many web activities and conditional branches is a sign it belongs in Logic Apps or Durable Functions.

## API design considerations for reviewers

- **Versioning:** require a stated scheme (path, header or query string) before the first consumer. In APIM, a version set groups versions and each version is its own API. Use revisions for non-breaking changes. Ask how long old versions are supported and how consumers are told.
- **Idempotency:** PUT and DELETE should be idempotent by design. For POST operations that create or charge, require an idempotency key supplied by the client and stored by the service. Without it, a client retry after a timeout creates duplicates.
- **Pagination:** every collection endpoint needs a bounded page size and a continuation mechanism. Unbounded lists become the first production incident.
- **Long-running operations:** do not hold an HTTP connection for work that takes longer than gateway timeouts. Use the Asynchronous Request-Reply pattern: return HTTP 202 with a status location, let the client poll or receive a callback. Check the timeouts of every hop (Front Door, Application Gateway, APIM, the backend).
- **Backends for Frontends:** one backend per client type (web, mobile, partner) when their needs diverge. In APIM this can be separate APIs or products over the same services. Avoid a single general API that grows a flag for every client.
- **Error contract and throttling:** consistent error bodies, HTTP 429 with Retry-After, and documented limits.
- **Security:** OAuth 2.0 with Microsoft Entra ID for callers, managed identity from gateway to backend, and no reliance on subscription keys alone. See [Identity with Microsoft Entra](#/identity).
- **Gateway responsibilities:** routing, aggregation and offloading belong in the gateway. Business logic does not.

## Common mistakes in proposed designs

- **APIM Developer tier in production**, or as the DR instance. It has no SLA.
- **Wrong network model for the tier:** "internal mode" on Standard v2, or private backends on Basic v2.
- **Assuming multi-region APIM is active-active for management.** Only gateways are regional.
- **No WAF in front of an internet-facing APIM.**
- **v2 tier chosen without a redeploy-from-code DR plan**, since backup and restore is not available.
- **Rate limits assumed to be global** across regions or across managed and self-hosted gateways.
- **Business logic in APIM policies.**
- **Logic Apps Consumption proposed for a private network requirement.** It has no virtual network integration.
- **"Private" Logic Apps Standard design using managed connectors** without acknowledging traffic leaves through shared connector infrastructure.
- **A single on-premises data gateway server** as a hidden single point of failure.
- **One enormous workflow** instead of smaller workflows with clear contracts.
- **Loops over large data sets in a workflow** instead of Data Factory.
- **Durable Functions orchestrators with non-deterministic code** (current time, random values, direct input and output).
- **Synchronous chains of five services behind one API call** with no timeout budget. Use messaging between steps.
- **New build on BizTalk Server** or on retired components such as the Integration Service Environment or Functions Proxies.

> [!REVIEW]
> Questions to ask about an integration design:
>
> - Which job is each component doing: API facade, orchestration, data movement, eventing? Is one service being stretched across several?
> - Which APIM tier, and which requirement forces it (isolation model, zones, multi-region, self-hosted gateway, workspaces)?
> - How do internet clients and internal clients each reach the gateway, and where is the WAF?
> - If the APIM primary region fails, what still works and what cannot be changed?
> - How is APIM configuration deployed and recovered: pipeline, backup, or both? Has a restore been tested?
> - Where are rate limits and quotas enforced, and are they per region?
> - For each workflow: who owns it, where is the run state, how is a stuck or failed run found and resubmitted?
> - Is each connector built-in or managed? Which network path does it take?
> - Is every step idempotent, given that workflow engines retry?
> - What are the timeouts across the chain, and which calls should be asynchronous?
> - For B2B: which integration account tier, and how are partner certificates rotated?
> - Is anything in the design on a retired or final-release product?

## Sources

- [API Management feature comparison by tier](https://learn.microsoft.com/en-us/azure/api-management/api-management-features)
- [API Management v2 tiers overview](https://learn.microsoft.com/en-us/azure/api-management/v2-service-tiers-overview)
- [API Management gateways overview](https://learn.microsoft.com/en-us/azure/api-management/api-management-gateways-overview)
- [API Management virtual network concepts](https://learn.microsoft.com/en-us/azure/api-management/virtual-network-concepts)
- [Inject a Premium v2 instance in a virtual network](https://learn.microsoft.com/en-us/azure/api-management/inject-vnet-v2)
- [Integrate internal-mode API Management with Application Gateway](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-integrate-internal-vnet-appgateway)
- [Front Door in front of API Management](https://learn.microsoft.com/en-us/azure/api-management/front-door-api-management)
- [Reliability in Azure API Management](https://learn.microsoft.com/en-us/azure/reliability/reliability-api-management)
- [Deploy API Management to multiple regions](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-deploy-multi-region)
- [API Management backup and restore](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-disaster-recovery-backup-restore)
- [API Management policy reference](https://learn.microsoft.com/en-us/azure/api-management/api-management-policies)
- [Backends in API Management](https://learn.microsoft.com/en-us/azure/api-management/backends)
- [AI gateway in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities)
- [MCP server support in API Management](https://learn.microsoft.com/en-us/azure/api-management/mcp-server-overview)
- [Self-hosted gateway overview](https://learn.microsoft.com/en-us/azure/api-management/self-hosted-gateway-overview)
- [Workspaces in API Management](https://learn.microsoft.com/en-us/azure/api-management/workspaces-overview)
- [API Management breaking changes and retirements](https://learn.microsoft.com/en-us/azure/api-management/breaking-changes/overview)
- [Versions in API Management](https://learn.microsoft.com/en-us/azure/api-management/api-management-versions)
- [Azure API Center overview](https://learn.microsoft.com/en-us/azure/api-center/overview)
- [API gateways in microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/design/gateway)
- [Logic Apps: Consumption and Standard compared](https://learn.microsoft.com/en-us/azure/logic-apps/single-tenant-overview-compare)
- [Logic Apps limits and configuration](https://learn.microsoft.com/en-us/azure/logic-apps/logic-apps-limits-and-config)
- [Logic Apps pricing model](https://learn.microsoft.com/en-us/azure/logic-apps/logic-apps-pricing)
- [Logic Apps hybrid deployment requirements](https://learn.microsoft.com/en-us/azure/logic-apps/set-up-standard-workflows-hybrid-deployment-requirements)
- [Reliability in Azure Logic Apps](https://learn.microsoft.com/en-us/azure/reliability/reliability-logic-apps)
- [Connectors overview](https://learn.microsoft.com/en-us/azure/connectors/introduction)
- [Connect to on-premises data sources from Logic Apps](https://learn.microsoft.com/en-us/azure/logic-apps/connect-on-premises-data-sources)
- [Secure Standard workflows with virtual networks and private endpoints](https://learn.microsoft.com/en-us/azure/logic-apps/secure-single-tenant-workflow-virtual-network-private-endpoint)
- [Integration accounts](https://learn.microsoft.com/en-us/azure/logic-apps/enterprise-integration/create-integration-account)
- [Agentic workflows in Logic Apps](https://learn.microsoft.com/en-us/azure/logic-apps/agent-workflows-concepts)
- [Integration Service Environment lifecycle](https://learn.microsoft.com/en-us/lifecycle/products/integration-services-environment)
- [BizTalk Server migration overview](https://learn.microsoft.com/en-us/azure/logic-apps/biztalk-server-migration-overview)
- [BizTalk Server 2020 lifecycle](https://learn.microsoft.com/en-us/lifecycle/products/biztalk-server-2020)
- [Integration and automation platform options in Azure](https://learn.microsoft.com/en-us/azure/azure-functions/functions-compare-logic-apps-ms-flow-webjobs)
- [Migrate from Power Automate to Logic Apps](https://learn.microsoft.com/en-us/azure/logic-apps/power-automate-migration)
- [Azure Functions hosting options](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale)
- [Durable Task storage providers](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-storage-providers)
- [Azure Data Factory introduction](https://learn.microsoft.com/en-us/azure/data-factory/introduction)
- [Compare Fabric Data Factory and Azure Data Factory](https://learn.microsoft.com/en-us/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory)
- [Service Connector overview](https://learn.microsoft.com/en-us/azure/service-connector/overview)
- [Basic enterprise integration on Azure](https://learn.microsoft.com/en-us/azure/architecture/reference-architectures/enterprise-integration/basic-enterprise-integration)
- [Enterprise integration with a message broker and events](https://learn.microsoft.com/en-us/azure/architecture/example-scenario/integration/queues-events)
- [Web API design best practices](https://learn.microsoft.com/en-us/azure/architecture/best-practices/api-design)
- [Asynchronous Request-Reply pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/asynchronous-request-reply)
- [Backends for Frontends pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/backends-for-frontends)
- [Choreography pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/choreography)
