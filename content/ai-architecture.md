# AI workload architecture

How to lay out a generative AI workload on Azure and what to check when another team proposes one: network isolation, identity, a model gateway, capacity and recovery, safety controls, operations and cost. Product naming and the model catalog are covered in [Microsoft AI platform landscape](#/ai-overview) and [Models, deployment types and capacity](#/ai-models).

## Start from the reference architectures

Microsoft publishes three chat reference architectures in the Azure Architecture Center. Use them as the comparison baseline in a review: most proposals are one of these with parts removed, and the review question is whether each removal was deliberate.

| Architecture | Purpose | Network posture | Agent runtime |
|---|---|---|---|
| Basic Microsoft Foundry chat | Learning and proof of concept. Microsoft states it is not for production | Public endpoints, identity as the only perimeter, no egress control | Hosted agent, Microsoft-managed state stores |
| Baseline Microsoft Foundry chat | Production, single region, zone redundant | Private endpoints, Application Gateway with Web Application Firewall (WAF), egress through Azure Firewall | Prompt agent in Foundry Agent Service, standard agent setup with your own state stores |
| Baseline in an Azure landing zone | The baseline placed in a workload subscription with platform-owned hub services | Same, with hub firewall, hub DNS and platform policies | Same |

> [!CHANGED]
> These architectures were previously published as "baseline OpenAI end-to-end chat" and then "baseline Azure AI Foundry chat". The orchestration layer moved from prompt flow on Azure Machine Learning compute to Foundry Agent Service. If a proposal still shows prompt flow, an Azure AI hub, or the Assistants API, it was drawn from an old version.

### Baseline components and why each is there

```mermaid
flowchart LR
  user["Users"] --> agw["Application Gateway with WAF"]
  agw --> app["App Service chat UI (3 zones)"]
  app --> pe["Private endpoint to Foundry"]
  pe --> foundry["Foundry project: Agent Service and model deployments"]
  foundry --> egress["Delegated agent subnet (data proxy)"]
  egress --> cosmos["Cosmos DB: conversations, agent definitions"]
  egress --> search["AI Search: knowledge and vector stores"]
  egress --> storage["Storage: uploaded files"]
  egress --> fw["Azure Firewall"]
  fw --> ext["Public tools and MCP servers"]
  app --> mon["Application Insights and Azure Monitor"]
  foundry --> mon
```

| Component | Why it is in the baseline |
|---|---|
| Application Gateway with WAF | The only internet-facing entry point. Terminates TLS, spreads traffic across zones, inspects requests. Azure DDoS Protection covers its public IP |
| App Service (chat UI and API) | Hosts the front end across three zones. Calls the agent through the OpenAI-compatible Responses API using its managed identity. It also owns user-to-conversation authorization, which the agent service does not do for you |
| Foundry resource and project | Hosts model deployments, guardrails and the agent. One Foundry resource per production workload is the recommended topology |
| Foundry Agent Service, standard agent setup | Runs the agent, tool calls and conversation persistence. Standard setup stores state in resources you own |
| Azure Cosmos DB for NoSQL | Conversation history and agent definitions (`enterprise_memory` database). Managed by Agent Service |
| Azure Storage | Files uploaded in conversations |
| Azure AI Search | Vector stores for file search, plus the workload's own knowledge index |
| Private endpoints and private DNS zones | Keep every platform-as-a-service call on private addresses |
| Delegated agent subnet | A per-project, single-tenant data proxy runs here and originates the agent's outbound traffic, so your routes and firewall apply to tool calls |
| Azure Firewall | Fully qualified domain name (FQDN) allow-listing for egress, including agent calls to public tools |
| Key Vault | Holds only the gateway TLS certificate. The design needs no other secrets because everything else uses managed identity |
| Azure Monitor, Application Insights | Platform diagnostics plus OpenTelemetry traces from the app and the agent |
| Jump box with Azure Bastion, build agents | Portal and deployment access once public network access is disabled |

> [!NOTE]
> Azure AI Search was renamed Foundry IQ in November 2026 and Microsoft's documentation now shows it as "Foundry IQ (Azure AI Search)". The resource type, endpoints, role names and billing meters did not change. This guide says "AI Search" for the service and uses "Foundry IQ" where the knowledge base features are meant. See [RAG and knowledge retrieval](#/ai-rag).

Design positions in the baseline worth repeating in a review:

- The three agent state stores are dedicated to Agent Service. Other components must not share them or read their containers and indexes, which are undocumented and can change.
- Agents are defined as code and deployed through pipelines. Portal access to production is restricted, and creating projects is a privileged action because a portal-created project can bypass the network controls.
- Model deployments set the version upgrade option to no auto-upgrade, so a model change is a tested release.
- The baseline is single region. Microsoft says plainly that a regional outage means loss of service unless you add the multi-region parts yourself.

### What the basic architecture omits

Each omission is a risk someone has to accept before the design goes near production:

- No private networking and no egress restriction. An agent tool can call any public endpoint, so network controls cannot stop exfiltration of grounding data.
- No WAF, no DDoS protection plan, default App Service domain.
- Single-instance, non-zonal App Service and a non-zonal AI Search tier.
- Basic agent setup: Microsoft hosts the Cosmos DB, Storage and search dependencies. You cannot see, back up or tune them.
- A Global Standard model deployment with fixed quota and no capacity plan.
- No Azure Policy, no Defender plans, no image scanning, no budget controls.

Microsoft's suggested stopgap for evaluation is a network security perimeter on the Foundry resource, which gives some ingress and egress control before a virtual network exists.

### What changes in a landing zone

The workload architecture stays the same. Ownership moves.

| Concern | Baseline | Landing zone variant |
|---|---|---|
| Virtual network | Workload team | Platform team creates the spoke and peering. Workload team owns subnets and network security groups |
| Egress firewall, user-defined routes | Workload team | Hub firewall and the `0.0.0.0/0` route are platform-owned. The workload team submits FQDN requirements |
| Private DNS zones | Workload team | Usually platform-owned, often populated by `DeployIfNotExists` policies |
| Bastion, DDoS Protection | Workload team | Platform team |
| Application Gateway, Foundry resource, state stores, private endpoints | Workload team | Workload team |

Points that catch teams out:

- **Address space.** The reference asks for at least a `/21` spoke. The agent subnet must use RFC 1918 space, the Foundry resource must be in the same region as the network, and neither the spoke nor any peered network (including the hub) may overlap reserved ranges such as `172.30.0.0/16` and `172.31.0.0/16`. Check this against the hub address plan before anything is deployed.
- **DNS ordering.** Agent Service provisioning fails if the state stores do not already resolve to private addresses from the spoke. Where zone records are written by policy, wait for them before deploying the agent capability.
- **Central model hosting.** If a central AI team hosts models behind a gateway, that gateway and the network path to it become workload dependencies with their own availability. See the gateway section below.
- **Things you cannot force through the hub.** Application Gateway's own outbound traffic and AI Search indexer outbound traffic do not follow your route table. Use compensating controls or get an exception.

Placement questions are covered in [Governance and landing zones](#/governance-landing-zones) and [Where should this workload land?](#/tree/landing-zone-placement).

## Networking and isolation

### Inbound: private endpoints and DNS

Disable public network access on every data-plane resource and reach it through a private endpoint.

| Resource | Private DNS zones |
|---|---|
| Foundry resource (models, projects, agents) | `privatelink.cognitiveservices.azure.com`, `privatelink.openai.azure.com`, `privatelink.services.ai.azure.com` |
| AI Search | `privatelink.search.windows.net` |
| Cosmos DB for NoSQL | `privatelink.documents.azure.com` |
| Storage (blob) | `privatelink.blob.core.windows.net` |
| Key Vault | `privatelink.vaultcore.azure.net` |
| App Service | `privatelink.azurewebsites.net` |

A Foundry resource needs all three of its zones. Missing one is the most common cause of "works for chat completions, fails for agents". Private endpoints to the three agent state stores are not created for you when you deploy Foundry. General patterns are in [Private connectivity to PaaS](#/private-connectivity) and [DNS design](#/dns).

The Foundry resource also accepts "selected networks" (IP rules) as a middle setting. Treat it as a development convenience.

### Outbound: Foundry Agent Service network options

Two separate choices are often merged in proposals. Keep them apart.

**Where agent state lives:**

| Setup | State stores | Use when |
|---|---|---|
| Basic agent setup | Microsoft-managed, not visible in your subscription. Conversations kept 60 days | Prototypes, low-sensitivity internal tools |
| Standard agent setup | Your Cosmos DB, Storage and AI Search | You need data residency control, customer-managed keys, your own backup and retention, or private networking |

**How agent traffic leaves:**

| Option | What it is | Pros | Cons and trade-offs |
|---|---|---|---|
| Microsoft-managed egress (default) | Agent tool calls leave from Microsoft's network | Nothing to build | Cannot reach private resources. No egress control |
| Bring-your-own virtual network (virtual network injection) | You delegate a subnet to `Microsoft.App/environments`. The data proxy, and hosted agent sandboxes, attach to it | Your routes, firewall, peering and on-premises reach apply. Private tools and Model Context Protocol (MCP) servers reachable | Subnet `/27` minimum, `/24` or larger recommended for production. One agent subnet per Foundry resource. Cannot be added or changed after the resource is created |
| Managed virtual network | Microsoft creates and runs the network. Modes: allow internet outbound, or allow only approved outbound (private endpoint, service tag and FQDN rules) | No address planning, removes overlap problems | No bring-your-own firewall. FQDN rules create a managed Azure Firewall you pay for. On-premises reach needs Application Gateway. No outbound logging yet. Not creatable in the portal. Cannot be disabled or converted later |

Microsoft's name for the combination of standard setup and bring-your-own network is "Standard Setup with private networking". It requires all three state stores.

> [!WARNING]
> Outbound networking is a deploy-time decision. You cannot add injection to an existing Foundry resource, move to a different subnet, or switch between bring-your-own and managed networks without redeploying the resource. Get the subnet size and address range agreed before the first deployment.

### Tools do not all take the same path

Enabling private networking does not make every tool private. Microsoft's support table (new Foundry agents only) groups tools by path:

| Path | Tools | Implication |
|---|---|---|
| Through your delegated subnet | Private MCP servers, OpenAPI tools, Azure Functions, agent-to-agent calls, browser automation | Your route table, firewall and DNS apply |
| Through private endpoints | AI Search, file search | Stays private |
| Microsoft backbone | Code interpreter, function calling | No customer network involvement |
| Public endpoint | Web search, Grounding with Bing Search, SharePoint grounding | Works in an isolated setup but does not traverse your network. Your firewall never sees it |
| Not supported when isolated | Computer use, image generation, Logic Apps, classic Fabric data agent tool | Remove from the design or accept a non-isolated project |

The baseline article gives the same warning: the web search tool bypasses the egress subnet, so test every built-in tool against your egress policy. If policy requires that nothing leaves the private network, block the public-path tools with Azure Policy and do not rely on firewall rules.

Private-network caveats: code interpreter cannot exchange files with your storage account in this configuration without an SDK workaround, and an AI Search indexer that must reach private sources needs its execution environment set to private or it fails silently with an empty index.

### Ingress

- **Regional, single region:** Application Gateway with WAF in front of the application tier, as in the baseline.
- **Global or multi-region:** Azure Front Door with WAF, with origins locked down through Private Link. See [Load balancing and application delivery](#/load-balancing) and [Choose a load balancer](#/tree/load-balancer-selection).
- Do not put the model endpoint itself on the internet. Users reach an application or gateway that you control.

Chat payloads trigger WAF false positives. The managed rule set scores anomalies across the request body, and long natural-language messages (or pasted code and SQL) accumulate enough score to return HTTP 403. Scope exclusions to the chat message field and specific rule groups. Do not disable body inspection wholesale. Also check the WAF request body size limit against your largest prompt plus attachments.

### Environments that force-tunnel all egress

Many enterprise networks send every internet-bound packet through a central firewall, a network virtual appliance, or back on-premises over ExpressRoute. This is a normal pattern (see [Network security and inspection](#/network-security) and [Design egress](#/tree/egress-design)). For AI workloads it has specific effects.

**Keep model and data calls off the inspected path.** The application reaches models, AI Search, Cosmos DB and Storage through private endpoints. That traffic stays on the Azure backbone and does not need to visit the egress firewall. Check two things:

- The firewall is not inserted into the path to the private endpoints by a route that covers the private endpoint subnet. Some hubs do this deliberately for east-west inspection. If so, every token of every response crosses that appliance.
- Models are not hosted in a different spoke that is only reachable through the hub firewall. Prefer a private endpoint for the central resource placed in the consuming spoke.

Global and Data Zone deployments do not change this. The client still calls its regional Foundry endpoint over the private endpoint, and Microsoft routes to capacity inside its own network.

**Streaming is sensitive to middleboxes.** Responses stream as server-sent events over one long-lived HTTPS connection.

- A proxy that buffers responses removes the benefit of streaming. Time to first token becomes time to last token.
- TLS inspection re-encrypts the stream, adds per-chunk latency, and breaks clients that do not trust the inspection certificate. Microsoft's guidance for the agent subnet is explicit: no TLS inspection on agent traffic.
- Idle and maximum-duration timeouts on firewalls and proxies cut long generations and reasoning-model calls. Compare the appliance timeouts with your longest expected call.
- Throughput is bounded by the smallest link on the path. If egress hairpins on-premises, the ExpressRoute circuit and the on-premises firewall carry every tool call, and latency grows by a round trip to the datacenter.

This is field experience, not a published Microsoft limit: measure time to first token and tokens per second from inside the network before agreeing latency targets.

**What must be allowed out.** For an injected agent subnet, Microsoft lists:

| Scenario | Allow |
|---|---|
| Agent runtime identity | `login.microsoftonline.com`, `*.login.microsoftonline.com`, `*.login.microsoft.com`, `*.identity.azure.net`, or the `AzureActiveDirectory` service tag |
| Evaluations and tracing to Application Insights | `settings.sdk.monitor.azure.com`, `*.livediagnostics.monitor.azure.com`, `*.in.applicationinsights.azure.com`, `AzureMachineLearning` service tag |
| Hosted agent telemetry to Agent 365 (optional) | `agent365.svc.cloud.microsoft` |
| Each public tool | The FQDN of every external MCP server and API the agent may call |

If the identity endpoints are blocked, agent provisioning and runtime both fail. Lists change: take the current one from the Foundry network isolation article.

**Public tool endpoints.** External MCP servers and OpenAPI tools called by the agent originate from the data proxy in your subnet, follow the forced route and arrive at the firewall as ordinary HTTPS to an FQDN. Each one needs an allow rule and an owner. Web search and Bing grounding do not take this path, as described above.

**DNS.** Tool calls resolve names with the DNS servers configured on the virtual network that contains the agent subnet, so custom DNS must be reachable from there and must resolve private tool names. The landing zone guidance adds that the Agent Service capability itself relies on Azure DNS, and recommends that the platform team link forwarding rulesets or private zones to the spoke so the state stores resolve privately. Test both.

**Availability is inherited.** With forced tunneling, the firewall path is in series with the workload. If the firewall, its route, the ExpressRoute circuit or the on-premises proxy is down, agents cannot acquire tokens or call tools, even though the models are healthy. Write that dependency into the availability target and the failure mode analysis:

- Deploy the firewall across availability zones.
- Watch source network address translation (SNAT) port use. Agents open many outbound connections. Microsoft suggests several public IPs on Azure Firewall for high connection volume.
- Agree how firewall rule changes for new tools are requested and how long they take. A new tool is otherwise blocked on a change ticket.

> [!TRADEOFF]
> Central egress inspection gives one control point and one audit trail. It costs latency, adds a shared dependency to every AI workload, and cannot see the Microsoft-side tools at all. Private endpoints for data paths, FQDN rules without TLS inspection for agent egress, and policy (not firewall rules) to disable public-path tools is the combination that fits how the platform actually routes.

## Identity and access

Identity is the primary control. The network is the second layer. See [Identity with Microsoft Entra](#/identity) and [Choose a workload identity](#/tree/workload-identity).

**Turn off API keys.** A key grants full access with no role evaluation and no caller attribution. Set `disableLocalAuth` on the Foundry resource, do the same on AI Search, and enforce both with the built-in Azure Policy definitions. The change can take hours to propagate, and existing keys should be regenerated to revoke them.

**Use managed identities between components.** The baseline uses system-assigned identities, one per resource and function, with no stored secrets.

**Assign the narrow role.** Current Foundry built-in roles (renamed from "Azure AI ..." during 2026; role IDs unchanged):

| Role | Use for |
|---|---|
| Foundry Agent Consumer | An application or user that only invokes agents. Can be scoped to one agent |
| Foundry User | Developers building in a project, and identities that call models through the project |
| Foundry Project Manager | Team leads: manage projects, publish agents, assign Foundry User |
| Foundry Account Owner | Platform operators: create resources and deployments, no data actions |
| Foundry Owner | Everything. Avoid outside small self-service teams |

Microsoft advises against the older "Cognitive Services ..." roles and the Azure AI Developer role for Foundry project work.

**End-user identity.** Decide where the user's identity stops.

- If retrieval must be trimmed to what the user may see, the user's token has to reach the retrieval layer through the on-behalf-of flow. A shared application identity returns the union of everything it can read. Details are in [RAG and knowledge retrieval](#/ai-rag).
- Foundry Agent Service does not authorize end users against conversations. The application must check that a conversation ID belongs to the caller on every request. Accepting a client-supplied conversation ID without that check is a broken object level authorization flaw.
- Files uploaded to a project are project resources. Anyone who can invoke an agent in the project can reference any file ID in it. Use separate projects as the trust boundary.

**Agent identities.** New Foundry agents receive their own Microsoft Entra agent identity with no permissions by default. Grant roles to that identity, not to a shared one. Tool connections that authenticate with the project managed identity are shared by every agent in the project, so agents with different access needs belong in different projects. More in [Agents and orchestration](#/ai-agents).

## Generative AI gateway

A gateway is a reverse proxy between consumers and model deployments. It is the most over-prescribed component in AI proposals, so begin with whether it is needed.

### When a gateway earns its place

| Need | Without a gateway | With a gateway |
|---|---|---|
| Several teams share deployments | One team can exhaust the tokens-per-minute quota for all | Per-consumer token limits and quotas |
| Chargeback | Only per-deployment telemetry | Token metrics tagged by consumer, application or tenant |
| Failover across Foundry resources or regions | Every client implements it | Load balancing and circuit breaking in one place |
| Use provisioned capacity first across resources | Clients must coordinate | Priority-based backends |
| Clients that cannot use Entra ID | A shared key | Federated authentication at the gateway, managed identity to the backend |
| Model changes without redeploying clients | Client configuration change | Routing change, canary or blue-green |

### When it is overhead

- One application, one deployment, one team. Client retries with backoff are enough.
- The only goal is fewer 429 responses or "more quota". Microsoft's guidance is direct: use Global or Data Zone deployments, which already route to available capacity. It also states not to build a unified gateway only to increase quota.
- Provisioned plus standard in the same Foundry resource. Native spillover does this without a gateway.
- A gateway that would lower availability. Microsoft's wording: do not implement a gateway if it jeopardizes your service-level objectives.

> [!TRADEOFF]
> A gateway is a new single point of failure, a new hop on every request, and a component that sees every prompt and completion in clear text, which brings it into compliance scope. It must handle streaming without buffering and long-lived connections without early timeouts. Stateful APIs such as the Responses API need session affinity to one backend.

### Azure API Management AI gateway capabilities

These are features of API Management, not a separate product. Availability varies by tier ([Choose an API Management tier](#/tree/api-management-tier)).

| Capability | Mechanism |
|---|---|
| Token rate limits and quotas per consumer | `llm-token-limit` policy |
| Token metrics with custom dimensions | `llm-emit-token-metric` policy, to Application Insights |
| Prompt and completion logging | LLM logging to Azure Monitor |
| Semantic caching | `llm-semantic-cache-lookup` and `llm-semantic-cache-store`, backed by Azure Managed Redis or another RediSearch-compatible cache |
| Content safety on prompts | `llm-content-safety` policy, calling Azure AI Content Safety |
| Load balancing | Backend pools: round-robin, weighted, priority and session-aware |
| Circuit breaker | Backend rule that honors the `Retry-After` header |
| Keyless backend authentication | Managed identity to Foundry |
| MCP | Expose a REST API as an MCP server, or front and govern an existing MCP server |
| Agent APIs | Import agent-to-agent (A2A) agent APIs |
| Multiple providers | OpenAI-compatible, Anthropic Messages (v2 tiers) and Google Vertex AI schemas. A unified model API is in preview |
| Foundry integration | AI gateway in Microsoft Foundry (preview) |

### Alternatives

| Option | Best fit | Avoid when |
|---|---|---|
| No gateway, Global or Data Zone deployment | Single workload, throttling is the main concern | Many consumers need isolation or chargeback |
| Native spillover | Provisioned baseline with standard overflow in one resource | Failover across resources or regions is needed |
| API Management | AI endpoints governed alongside business APIs, custom policies, mature APIOps | The team cannot run API Management as a critical component |
| AI Gateway (dedicated product, new in late 2026) | A platform team publishing approved models and MCP endpoints with access and consumption policies | You need content safety policy, A2A, API format translation or broad region coverage. Microsoft lists these as limits and private endpoints as public preview. Confirm status before committing |
| Custom gateway code on Container Apps or AKS | Routing logic no policy engine expresses | No team to own it |

### Topology

- **Gateway in one region, backends in several:** protects only against model endpoint outages. Microsoft calls the gateway a global single point of regional failure and advises against it for business-critical workloads.
- **API Management deployed to multiple regions:** removes the traffic-path single point of failure. The control plane stays in one region. Size each region to absorb the others, or pair provisioned capacity with standard failover.
- **Residency:** a gateway that fails over across a geopolitical boundary breaks residency. Treat each boundary as a separate stamp.
- **Agents:** Foundry Agent Service calls its project's model deployments directly. Routing agent model calls through a gateway needs the gateway connected to Foundry as a model source, so plan for it.

General API gateway selection is in [APIs, workflows and integration](#/integration).

## Reliability and capacity

Deployment types, quota and provisioned throughput units are explained in [Models, deployment types and capacity](#/ai-models). This section covers how they combine.

{{tree:ai-capacity-resilience}}

### Options for the model call

| Option | Protects against | Does not protect against |
|---|---|---|
| One Standard (regional) deployment | Nothing beyond the service itself | Regional capacity pressure, throttling, region outage. No availability zone support |
| Global Standard or Data Zone Standard | Capacity shortage in any one region. Microsoft describes these as a gateway implementation in their own right | Outage of the region hosting your Foundry resource endpoint. Processing leaves the region, within the zone or globally |
| Provisioned with spillover to standard | Latency variance and throttling at baseline load, bursts above it | Region outage. Spillover needs the same resource, model and version |
| Several Foundry resources in several regions behind a gateway or client failover | Region outage of the model endpoint | Version drift between regions, residency violations if regions cross a boundary |
| Batch | Nothing in real time. It removes offline work from online quota | Not for interactive use |

Whichever deployment type you choose, the Foundry resource endpoint is regional. Failing over between Foundry resources is your responsibility.

### Handling 429s, timeouts and retries

- A 429 from a provisioned deployment is a traffic-management signal with `retry-after-ms` and `retry-after` headers, not a fault. Honor the header, or redirect to a standard deployment.
- Use exponential backoff with jitter for standard deployments. The OpenAI SDK already retries a small number of times, so count SDK retries before adding your own. Stacked retries across client, gateway and orchestrator multiply load during an incident.
- Set client timeouts explicitly. Long generations and reasoning models can run for many minutes. A default HTTP timeout that suits a REST API will cut them off, and the retry then repeats the full cost.
- Stream user-facing responses. Streaming does not shorten total time but it avoids intermediary idle timeouts and improves perceived latency.
- Set a maximum output token value close to what you need. On provisioned deployments it is part of the utilization estimate, so an inflated value causes early throttling.
- Give workloads with different shapes their own deployments so a batch job cannot starve a chat application.

### State to protect

| State | Where | Protection | Recovery notes |
|---|---|---|---|
| Conversations and agent definitions | Cosmos DB (standard setup) | Zone redundancy, continuous backup with point-in-time restore | Restore into the same account and database, because Agent Service is bound to it. Default retention is 60 days, adjustable because you own the account |
| Uploaded files | Storage | Zone-redundant or geo-zone-redundant storage | With zone redundancy only, regional recovery needs Microsoft support |
| Search indexes | AI Search | Replicas across zones | No built-in backup or restore. Rebuild from source |
| Agent definitions, prompts, guardrail policies | Source control | Infrastructure as code and pipelines | Redeploy |
| Evaluation datasets, test results, traces | Storage, Application Insights | Treat golden datasets as a versioned asset | Losing them removes your ability to prove a release is safe |
| Fine-tuned models | Foundry resource | Keep training data and job configuration | See below |

### What does not fail over easily

- **Foundry Agent Service has no built-in disaster recovery**: no replication, backup or point-in-time restore of the service itself. Microsoft's stated recovery model is reconstruction. Agents as code, user-assigned identities for projects, and delete locks on the state stores are what make that feasible.
- **Conversations are regional.** A second-region deployment starts with empty history unless the application keeps its own copy. Decide whether losing in-flight conversations is acceptable and state it as a recovery point objective (RPO).
- **Search indexes.** AI Search is a single-region service with no index replication. The documented patterns are an indexer per region against the same source, or pushing every write to each service. Otherwise the recovery time objective (RTO) is the rebuild time, which for a large corpus with enrichment and embedding can be many hours and consumes embedding quota. Measure it.
- **Fine-tuned deployments** exist only where you deployed them. Supported regions and deployment types are narrower than for base models. Pre-deploy in the secondary region or accept falling back to a base model with a longer prompt.
- **Provisioned capacity** is not guaranteed to be available in another region on the day. Quota is not capacity. A warm secondary means paying for it or accepting standard-tier latency during failover.
- **Model versions** must match across regions, or failover changes behavior. Pin versions and keep them equal.

### RTO and RPO per component

A workable approach is to classify each component by what losing it means:

| Component | Typical stance |
|---|---|
| Model inference | Stateless. RPO is not applicable. RTO depends on a second deployment already existing |
| Orchestrator and UI | Stateless. Standard multi-zone or multi-region web patterns apply |
| Knowledge index | Rebuildable. RPO is the ingestion lag. RTO is rebuild time unless a second index is kept warm |
| Conversation state | Decide explicitly. Often an RPO of "current conversations lost" is acceptable for assistants and unacceptable for case-handling agents |
| Agent definitions and configuration | RPO zero if in source control. RTO is pipeline time |

Per-service capabilities are in the [Service resiliency matrix](#/service-resiliency-matrix). Strategy selection is in [Disaster recovery strategies](#/dr-strategies).

## Security and safety

### Threats

The OWASP Top 10 for LLM Applications (2025) is the common vocabulary for reviews.

| Threat | OWASP entry | Primary controls |
|---|---|---|
| Direct prompt injection and jailbreaks | LLM01 Prompt Injection | Prompt Shields for user prompts, system message hardening, treat model output as untrusted |
| Indirect prompt injection through documents, web pages, email or tool results | LLM01 | Prompt Shields for documents (indirect attacks), spotlighting (preview), guardrails at tool call and tool response, least-privilege tools |
| Data exfiltration through tools or rendered output | LLM02 Sensitive Information Disclosure, LLM05 | Egress allow-listing, no arbitrary URL fetch, output encoding, allow-listed tools, data loss prevention |
| Excessive agency | LLM06 Excessive Agency | Narrow tool set, on-behalf-of user identity, human approval on consequential actions, iteration limits |
| Insecure output handling | LLM05 Improper Output Handling | Validate and encode output before it reaches a browser, shell, SQL engine or downstream API. Structured outputs with schema validation |
| Poisoned grounding or training data | LLM04 Data and Model Poisoning, LLM08 Vector and Embedding Weaknesses | Control who can write to indexed sources, provenance metadata, review before indexing |
| System prompt leakage | LLM07 | No secrets or authorization logic in prompts |
| Cost and capacity abuse | LLM10 Unbounded Consumption | Token limits per consumer, output caps, budgets, Defender alerts |
| Unverified models, tools and MCP servers | LLM03 Supply Chain | Approved model list by policy, curated tool catalog, pinned tool schemas |
| Confident wrong answers | LLM09 Misinformation | Grounding, citations, groundedness evaluation, human review for high-impact output |

Prompt injection cannot be fully prevented by filtering. Design so that a successful injection has limited reach: the model's identity can do little, and anything consequential requires a check outside the model.

### Platform controls

**Guardrails in Foundry** (previously called content filters). A guardrail is a named set of controls, each combining a risk, one or more intervention points and an action (annotate, or annotate and block).

- Risks: hate, sexual, violence, self-harm, user prompt attacks, indirect attacks, protected material for text and for code. In preview: spotlighting, personally identifiable information (PII) detection, task adherence and groundedness.
- Intervention points: user input, tool call (preview, agents), tool response (preview, agents) and output. Each adds latency, roughly 50 to 100 ms according to Microsoft.
- The default policy applies medium-severity filtering for the four harm categories, prompt attack detection on input and protected material detection on output. Indirect attack detection is off by default. Turn it on for any workload that reads documents, web content or tool results.
- Guardrails can be assigned to agents (preview). An agent's guardrail replaces the one on its model deployment.
- Turning output filters off or to annotate-only needs Microsoft approval.

**Azure AI Content Safety** provides the same detection as standalone APIs (Prompt Shields, protected material, text and image analysis, task adherence) for models hosted outside Foundry or for checks at a gateway.

> [!CHANGED]
> Groundedness detection is still in preview and is listed for retirement on 30 April 2027, in both Foundry guardrails and Azure AI Content Safety. Do not make it a runtime control in a new design. Use groundedness evaluators offline and on sampled production traces.

**Application-level controls** the platform does not provide:

- Validate input size and type before it reaches the model.
- Validate output against a schema and encode it for its destination.
- Give tools the narrowest identity and scope. Prefer the user's delegated permissions for actions on the user's behalf.
- Require human approval for irreversible or high-value actions. Record who approved what.
- Keep authorization decisions in code, never in the prompt.

### Detection, data security and testing

| Capability | What it adds | Check |
|---|---|---|
| Microsoft Defender for Cloud, Defender for AI Services plan | Runtime alerts on model traffic: jailbreak attempts, credential theft, ASCII smuggling, suspicious sources and user agents, wallet abuse, anomalous tool invocation | Covers Foundry Models. Since 1 July 2026, agent discovery and agent threat protection require a Microsoft Agent 365 license |
| Defender Cloud Security Posture Management, AI security posture | Inventory of AI resources and attack path analysis | Posture, not runtime |
| Microsoft Purview (Data Security Posture Management) | Audit, classification, data loss prevention, insider risk, eDiscovery and retention over AI interactions | Policies apply only to calls carrying an Entra user context. Calls made with only an application identity appear in audit only. Compliance data follows Microsoft 365 residency, not the Foundry region. Classification and audit, not inline blocking of most content |
| AI Red Teaming Agent in Foundry | Automated adversarial probing built on PyRIT, reporting attack success rate. Cloud runs add agent risks: prohibited actions, sensitive data leakage, indirect injection | Limited cloud regions. Does not replace a human red team for high-risk systems |
| Azure Policy | Disable local auth, require private endpoints, restrict regions and deployable models, require customer-managed keys | Assign at the scope the platform team controls |
| Foundry governance (formerly Foundry Control Plane) | Fleet inventory, cost, compliance and quota views across projects | Visibility, not enforcement |

**Audit logging.** Diagnostic logs are off until you create a diagnostic setting. The request and response log category records metadata (caller, deployment, token counts, status, latency), not prompt text. To retain prompts and completions, use API Management LLM logging or Foundry tracing to Application Insights. Then treat that store as sensitive: it contains whatever users typed.

**Abuse monitoring.** Microsoft may sample flagged prompts for review. Modified abuse monitoring, which stops storage and human review, needs approval. Microsoft has announced that it will stop being offered for models released on or after 1 November 2026, with the effective date still to be announced. Regulated workloads should confirm the current position.

**Encryption.** Customer-managed keys cover project assets, files, conversation history and fine-tuned models. For prompt agents this requires the standard agent setup. Hosted agent session storage is not covered. See [Data protection and key management](#/data-protection).

{{tree:ai-security-isolation}}

## Operations

Generative AI operations (GenAIOps) extend DevOps and MLOps. The deployable unit is the orchestrator, prompts, model version, tool definitions and grounding data together.

### Evaluation

| Stage | What to run | Gate |
|---|---|---|
| Inner loop | Small golden dataset, quality evaluators, quick comparison of prompt or model variants | Developer judgment |
| Pull request and release | Full dataset through a pipeline: quality, safety and agent evaluators, plus red teaming scans | Thresholds as ranges, because output is non-deterministic |
| Production | Continuous evaluation of sampled live responses, scheduled runs on traces, user feedback | Alerts on drift |

Built-in evaluator families in Foundry:

- **Quality:** coherence, fluency.
- **Retrieval-augmented generation (RAG):** retrieval, document retrieval, groundedness, relevance, response completeness (preview).
- **Agents:** tool call accuracy, tool selection, tool input accuracy, tool output utilization, task navigation efficiency. In preview: task adherence, task completion, intent resolution.
- **Risk and safety:** harm categories, protected material, indirect attack, code vulnerability, ungrounded attributes, prohibited actions, sensitive data leakage.
- **Similarity and graders:** F1, BLEU, ROUGE, METEOR, and model-based graders for custom criteria.

Pipeline integration exists as a GitHub Action and an Azure DevOps extension for agent evaluations. A proposal without an evaluation dataset and thresholds has no definition of "working".

### Tracing and observability

- Instrument the orchestrator with OpenTelemetry using the generative AI semantic conventions. Export to Application Insights.
- Foundry adds server-side traces for agents and a monitoring dashboard with token use, latency, run success and evaluation scores.
- Correlate one user request across gateway, orchestrator, retrieval, tool calls and model calls. Without this, "it was slow" cannot be diagnosed.
- Alert on throttled requests, provisioned utilization, spillover rate, search latency and throttling, tool error rate, and guardrail block rate.

### Version management and model upgrades

- Keep prompts, agent definitions, tool schemas and guardrail policies in source control. Foundry creates immutable agent versions. Pin clients to a version.
- Foundry has no native blue-green or canary for agents, and a hosted agent endpoint serves one version at a time. If you need gradual rollout, put a routing layer in front.
- Models retire on a published schedule. Standard deployments can be auto-upgraded at retirement. Provisioned deployments are not. Each retirement is a forced migration.
- Upgrade process: deploy the new version alongside, run the evaluation suite, compare, shift traffic, keep rollback until the old version retires. A new model version is a behavior change even with an unchanged prompt. See [Models, deployment types and capacity](#/ai-models) for lifecycle rules.

### Feedback and cost attribution

- Capture user feedback with the trace identifier so a bad answer can be replayed. Feed confirmed failures into the evaluation dataset.
- Azure cost data stops at the deployment. To attribute by feature or tenant, emit token metrics with those dimensions from a gateway or from the orchestrator, and reconcile with billing monthly.
- Set budgets and alerts early. An agent loop or a retry storm can spend a month's allowance in hours.

Broader practices are in [Operational excellence](#/operations).

## Cost and performance

### Token economics

- Cost scales with input plus output tokens per call, multiplied by calls per user request. An agent or a RAG pipeline with query rewriting makes several calls per request, and each carries the conversation so far.
- Output tokens are generated sequentially and dominate latency. Input tokens dominate cost in RAG because of retrieved context.
- Conversation history grows every turn. Truncate or summarize it.

### Levers, in the order to try them

| Lever | Effect | Trade-off |
|---|---|---|
| Use a smaller model for the task | Largest single saving and faster responses | Needs evaluation to prove quality holds. Route only hard cases to a larger model |
| Trim the prompt: fewer and smaller retrieved chunks, shorter history, fewer tool definitions | Lower input cost and latency | Too little context reduces groundedness |
| Prompt caching | Discounted input on standard deployments. Cached tokens are treated favorably on provisioned capacity for most models | Needs a stable prefix of at least 1,024 tokens. Put static instructions and tool definitions first, variable content last |
| Cap output tokens, ask for concise or structured output | Lower latency and cost | May truncate useful answers |
| Batch | About half the cost of Global Standard, with a 24-hour target and separate quota | Not interactive. The target is not a guarantee |
| Semantic caching | Skips the model for near-duplicate questions | Risk of serving one user's answer to another. Partition the cache by tenant and permission scope. Poor fit for personalized answers |
| Provisioned throughput with a reservation | Lower unit cost at high, steady utilization and stable latency | You pay for idle capacity. Reservations do not guarantee capacity |

### Latency budget for a RAG request

Budget by stage and measure each one:

| Stage | Typical driver |
|---|---|
| Ingress and authentication | WAF, gateway policies |
| Query rewriting or planning | One extra model call when used |
| Query embedding | A short model call |
| Retrieval | Index size, replica count, filters |
| Semantic reranking | Added per query when enabled |
| Guardrail checks | Per intervention point |
| Generation: time to first token | Model, input size, capacity type |
| Generation: remaining tokens | Output length multiplied by time between tokens |
| Tool calls (agents) | Each is a network call plus another model turn |

Microsoft's agentic RAG guidance gives an order of magnitude: about 2 to 3 seconds for a standard pipeline against 8 to 15 seconds for an agent making three to five tool calls. Streaming improves perceived latency only. If the target is total completion time, the levers are output length, model size and the number of model turns.

More in [Performance efficiency](#/performance) and [Cost optimization](#/cost-optimization).

## Responsible AI

Microsoft's Responsible AI Standard asks for an impact assessment before build, mitigations in layers (model, safety system, system message and grounding, user experience), and measurement before and after release. For a design review this means three things:

- The use case is one the model's transparency note supports.
- People affected by the output can tell it is AI-generated and have a route to a human.
- Someone named is accountable for evaluation results and incidents.

Start with the Well-Architected Framework guidance on responsible AI for AI workloads and the Foundry responsible AI overview in the sources.

## Common mistakes in proposed AI architectures

- The basic architecture presented as production: public endpoints, basic agent setup, no egress control.
- API keys in application settings, with Entra authentication "planned for later".
- A gateway added "for resilience" in a single region in front of a single deployment.
- "Private" designs that include web search or Bing grounding, with nobody aware that those calls bypass the network.
- TLS inspection on the agent subnet, or a buffering proxy in front of a streaming endpoint.
- An agent subnet too small to grow, or an address range that overlaps the platform's reserved ranges, found after deployment when it cannot be changed.
- One shared identity for retrieval, so every user can retrieve everything the application can read.
- Conversation IDs accepted from the client without an ownership check.
- A multi-region diagram in which the search index, conversation store and fine-tuned deployment exist in one region.
- A recovery plan that says "rebuild the index" with no measured rebuild time.
- Provisioned throughput bought before load was measured, or no spillover target configured.
- Auto-upgrade left on for model versions in production.
- No evaluation dataset, so prompt and model changes ship on a demo.
- Prompts and completions logged in full to a workspace with broad read access.
- Agent state stores shared with application data.
- Retry policies at client, gateway and SDK layers that multiply during throttling.

> [!REVIEW]
> **Scope and baseline**
> - Which reference architecture is this closest to, and what was removed? Who accepted each removal?
> - Is an agent needed at all, or would a single model call or a fixed workflow do? (See [Agents and orchestration](#/ai-agents).)
>
> **Network**
> - Is public network access disabled on Foundry, AI Search, Cosmos DB, Storage and Key Vault? Are all three Foundry private DNS zones resolvable from every caller?
> - Basic or standard agent setup? Bring-your-own or managed virtual network? Is the subnet sized and addressed for growth, given it cannot be changed later?
> - Which tools does the agent use, and which network path does each take? Are public-path tools acceptable under policy, and how are they blocked if not?
> - With forced tunneling: is model traffic kept off the firewall path? Is TLS inspection excluded for agent egress? Which FQDNs are allowed, and who owns that list? Has streaming latency been measured through the real path?
> - What is the firewall path's availability, and is it reflected in the workload's target?
>
> **Identity**
> - Are keys disabled and enforced by policy? Which identity calls the model, and with which role?
> - Does the end user's identity reach retrieval and tools? How is conversation ownership enforced?
> - What can each agent identity do, and what happens if the agent is manipulated into using all of it?
>
> **Gateway**
> - What specific problem does the gateway solve that deployment types, spillover and client retries do not?
> - How is the gateway made redundant? Does it support streaming and session affinity? Who can read its logs?
>
> **Reliability**
> - Which deployment type, and where is inference processed? Is that acceptable for residency?
> - What happens at 429: retry, spillover or failover? Are client timeouts set for the longest call?
> - RTO and RPO for conversations, the index and files? How long does an index rebuild take, measured?
> - What cannot fail over: fine-tuned models, agents, provisioned capacity? Is the secondary region pre-provisioned?
> - Are model versions pinned and equal across regions?
>
> **Security and safety**
> - Which guardrail policy is assigned? Is indirect attack detection on? What happens on a block?
> - What is the worst action a prompt-injected agent could take? Which actions need human approval?
> - Are Defender and Purview enabled, and do calls carry user context so Purview policies apply?
> - Where are prompts and completions stored, for how long, and who can read them?
> - Has the system been red-teamed, and are the scans in the release pipeline?
>
> **Operations and cost**
> - What is the evaluation dataset, who owns it, and what thresholds gate a release?
> - Can one user request be traced end to end?
> - What is the process when the model version retires?
> - What is the expected token use per request and per month? How is cost attributed? What stops a runaway loop?

## Sources

- [Baseline Microsoft Foundry chat reference architecture](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/architecture/baseline-microsoft-foundry-chat)
- [Basic Microsoft Foundry chat reference architecture](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/architecture/basic-microsoft-foundry-chat)
- [Baseline Microsoft Foundry chat reference architecture in an Azure landing zone](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/architecture/baseline-microsoft-foundry-landing-zone)
- [Get started with AI architecture design](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/)
- [How to configure network isolation for Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/how-to/configure-private-link)
- [Set up private networking for Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/virtual-networks)
- [Deep dive into Foundry Agent Service networking](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/agents-networking-deep-dive)
- [Configure managed virtual network for Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/how-to/managed-virtual-network)
- [Set up standard agent resources for Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/standard-agent-setup)
- [Role-based access control for Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/rbac-foundry)
- [Authentication and authorization in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/authentication-authorization-foundry)
- [Access Foundry Models and other language models through a gateway](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway)
- [Use a gateway in front of Foundry model deployments or instances](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/generative-ai-gateway-multiple-models)
- [AI gateway capabilities in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/genai-gateway-capabilities)
- [AI Gateway overview](https://learn.microsoft.com/en-us/azure/ai-gateway/overview)
- [Understanding deployment types in Microsoft Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types)
- [Manage traffic with spillover for provisioned deployments](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/spillover-traffic-management)
- [Performance and latency](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/latency)
- [Prompt caching](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching)
- [Batch deployments](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/batch)
- [Model deprecations and retirements](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirements)
- [Design to support foundation model life cycles](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/manage-foundation-models-lifecycle)
- [Reliability in Azure AI Search](https://learn.microsoft.com/en-us/azure/reliability/reliability-ai-search)
- [Multi-region deployments in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-multi-region)
- [Guardrails and controls overview in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/guardrails/guardrails-overview)
- [What is Azure AI Content Safety?](https://learn.microsoft.com/en-us/azure/ai-services/content-safety/overview)
- [AI threat protection in Microsoft Defender for Cloud](https://learn.microsoft.com/en-us/azure/defender-for-cloud/ai-threat-protection)
- [Microsoft Purview data security and compliance protections for Microsoft Foundry](https://learn.microsoft.com/en-us/purview/ai-azure-foundry)
- [AI Red Teaming Agent](https://learn.microsoft.com/en-us/azure/foundry/concepts/ai-red-teaming-agent)
- [Observability in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/observability)
- [Microsoft Foundry governance overview](https://learn.microsoft.com/en-us/azure/foundry/control-plane/overview)
- [Customer-managed key encryption in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/customer-managed-keys)
- [Data, privacy and security for Azure OpenAI](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy)
- [Generative AI operations for organizations with MLOps investments](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/genaiops-for-mlops)
- [AI workloads on Azure (Well-Architected Framework)](https://learn.microsoft.com/en-us/azure/well-architected/ai/get-started)
- [Responsible AI in Azure workloads](https://learn.microsoft.com/en-us/azure/well-architected/ai/responsible-ai)
- [Responsible AI for Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/responsible-use-of-ai-overview)
- [OWASP Top 10 for LLM Applications](https://genai.owasp.org/llm-top-10/)
