# Agents and orchestration

How to decide whether a problem needs an agent at all, which orchestration pattern fits, and which Microsoft platform should run it: Copilot Studio, Microsoft 365 Copilot extensibility, Foundry Agent Service, or your own code with Microsoft Agent Framework. Network, identity and capacity design for the surrounding workload is in [AI workload architecture](#/ai-architecture).

## Is an agent needed?

Microsoft's Architecture Center guidance is to use the lowest level of complexity that reliably meets the requirement. Most proposals that say "multi-agent" need one of the first three rows.

| Level | What it is | Cost and latency | Predictability | Testability | Use when |
|---|---|---|---|---|---|
| Single model call | One prompt, optionally with retrieved context. No tool loop | Lowest, one call | High | Input and output pairs, easy to regression test | Classification, extraction, summarization, translation, single-shot question answering |
| Deterministic workflow with model steps | Code or a workflow engine fixes the sequence. Models do bounded subtasks | Known number of calls | High. Control flow is yours | Each step testable alone | The steps are known in advance, even if some need language understanding |
| Single agent with tools | A model loops: choose a tool, read the result, decide the next step | Variable. Each iteration is another model call carrying the growing context | Medium | Needs scenario-based evaluation of tool choice and outcome | The path depends on what is found. One domain, a modest tool set |
| Multi-agent | Several agents with their own instructions, tools and sometimes identities, coordinated by a pattern | Highest, and the hardest to forecast | Lowest | Hardest. Failures emerge from interaction | Work crosses domains or security boundaries, needs parallel specialists, or one agent's tool set has grown unmanageable |

Two tests from Microsoft's guidance help in a review:

- If prompt engineering solves it, you do not need an agent.
- If you can write a function to do the task, write the function.

A single agent with tools is described as often the right default for enterprise use. Move to several agents for a concrete reason: separate security or compliance boundaries, separate owning teams, or known growth. "It mirrors our org chart" is not one.

{{tree:ai-agent-orchestration}}

## Orchestration patterns

The Architecture Center describes five patterns, with maker-checker as a named variant of group chat. Microsoft Agent Framework implements all five.

| Pattern | How it works | Use when | Avoid when | Typical failure modes |
|---|---|---|---|---|
| Sequential (pipeline, prompt chaining) | Agents run in a fixed order. Each consumes the previous output | Clear linear stages, such as draft, review, polish | Stages could run in parallel, or need backtracking or dynamic routing | An early error propagates. Context grows at each hop. One slow stage blocks everything |
| Concurrent (fan-out and fan-in) | Agents work independently on the same input. Results are merged by voting, weighting or a synthesizing model | Independent perspectives, or latency matters and work can be split | Agents need each other's output, there is no rule for resolving conflicts, or quota cannot absorb parallel calls | Contradictory results with no arbiter. Rate limiting from the burst. Contention on shared state |
| Group chat | Agents share one thread. A chat manager picks who speaks next | Brainstorming, consensus, structured review | Simple delegation, real-time needs, or no objective test for "done". Microsoft suggests three or fewer agents | Endless discussion, token cost climbing with the shared transcript, agents talking past each other |
| Maker-checker (evaluator-optimizer) | One agent produces, another evaluates against criteria, repeating until accepted | Output has explicit acceptance criteria | No clear criteria | Infinite loop without an iteration cap. A checker with the same blind spots as the maker |
| Handoff (routing, triage) | One agent is active at a time and transfers control to a specialist | The right specialist only becomes clear during the conversation | The right agent is known up front. Use a deterministic router instead | Ping-pong between agents. Context lost on transfer. Wrong routing with no recovery |
| Magentic | A manager agent builds and revises a task ledger, delegating to agents that act on external systems | Open-ended problems with no known path, where a reviewable plan has value | The path is deterministic, the task is simple, or it is time-sensitive | Slow and costly. Plans that stall or drift. The least predictable pattern for cost |

Cross-cutting rules from the same guidance:

- Pass each agent only the context it needs. Compact between agents. Unbounded context growth is listed as an antipattern.
- Persist shared state outside the agents and scope it minimally. Shared mutable state between concurrent agents is an antipattern.
- Validate one agent's output before another consumes it.
- Apply security trimming in every agent. It is not inherited from the first one.
- Count the hops. Multi-hop latency is routinely ignored in designs.

## Platforms at a glance

| Platform | Builder | Runs on | Best fit | Runs out of road when |
|---|---|---|---|---|
| Microsoft 365 Copilot declarative agent | Makers and developers | Microsoft 365 Copilot's orchestrator and models | Users already work in Microsoft 365. The need is scoped knowledge plus a few actions | Custom orchestration or model, proactive runs, or channels outside Microsoft 365 are needed |
| Copilot Studio | Makers, with developer extension | Power Platform (software as a service) | Low-code agents with connectors, business-owned, published to Teams, Microsoft 365 Copilot or web | Custom orchestration code, strict latency or throughput needs, deep private-network integration |
| Foundry Agent Service, prompt agent | Developers | Microsoft-managed runtime in your Foundry project | Code-first agent defined by instructions, model and tools, with no orchestration code to host | You need control of the loop, the retrieval query, or the request settings |
| Foundry Agent Service, hosted agent | Developers | Your container on Foundry-managed, per-session compute | Custom code or any framework, with a managed endpoint, identity and scaling | You need your own compute, traffic splitting between versions, or an unsupported region |
| Agent Framework (or another framework) on your compute | Developers | Container Apps, AKS, App Service, Functions | Full control of runtime, network and scaling. Existing platform investment | The team does not want to operate state, scaling and identity itself |
| Azure Logic Apps agent loop | Integration developers | Logic Apps | An agent step inside a connector-heavy integration workflow, with built-in human approval | Conversational experiences or complex reasoning |

The Cloud Adoption Framework states the same order of preference: use a ready-made agent if one meets the need, then Copilot Studio for low-code on a managed platform, then Foundry for code-first flexibility, then your own infrastructure for direct control.

## Foundry Agent Service in depth

Foundry Agent Service (formerly Azure AI Agent Service) is the agent runtime inside Microsoft Foundry.

> [!CHANGED]
> The service was rebuilt around the OpenAI-compatible Responses API. What changed:
> - Threads, runs and assistants became conversations, responses and agents.
> - The Assistants API is retired. Agents (classic) are deprecated and retire on 31 March 2027.
> - Foundry workflows, the visual multi-agent designer (preview), had a retirement date of 1 December 2026. Workflows are no longer a separate agent type. Microsoft's migration paths are Agent Framework workflows (recommended), Azure Logic Apps, or agent-to-agent calls.
> - Classic and new agents use different Cosmos DB containers in the standard setup, so migration is not an in-place upgrade.

### Resource model

- **Foundry resource** (account): the administrative, network and billing boundary. Holds model deployments and network configuration.
- **Project**: the working boundary inside a resource. Holds agents, connections, files and conversations. A project is the trust boundary for files and for connections that use the project's managed identity.
- **Agent**: named and versioned. Every change that affects runtime behavior creates an immutable version.
- **Conversation**: durable history of items. **Response**: one unit of execution, which can run without a stored agent or conversation.

### Agent types

| Type | You provide | Foundry provides | Notes |
|---|---|---|---|
| Prompt agent | Instructions, model, tools, as configuration | The whole runtime | No orchestration code. You do not control the queries the agent sends to tools, so tuning happens through instructions and index design |
| Prompt agent with the Microsoft Copilot harness (preview) | The same, plus skills | A managed harness with file, shell and subagent capabilities | Fewer regions, no bring-your-own model, several request settings fixed |
| Voice-based prompt agent | Voice configuration and tools | Real-time speech orchestration through Voice Live | Telephony through Teams Phone extensibility or Twilio |
| Hosted agent | Your code as a container image or source, in Python or C# | Endpoint, per-agent Entra identity, per-session isolated sandbox, scale to zero, session state | Agent Framework, LangGraph, OpenAI Agents SDK, Claude Agent SDK or custom code |
| Ephemeral agent (Responses API directly) | The definition in your application code on every call | Models, platform tools, project-level observability | Nothing to version in Foundry. The agent ships with the application |

Hosted agent details an architect needs:

- **Protocols:** Responses (the platform manages conversation history), Invocations (arbitrary JSON, for webhooks and custom streaming), Invocations over WebSocket (voice), Activity (Microsoft 365 channels), and A2A.
- **Scaling:** per session, not per replica. Each session gets its own sandbox. Compute is released after an idle timeout you set per version, and the session's files are restored on resume.
- **Billing:** on the CPU and memory allocated to each active session, including idle time before suspension, not on what the code uses. Oversizing multiplies by concurrency. Model and tool use is billed separately.
- **Versions:** an endpoint serves one version at a time. There is no traffic splitting.
- **Quota:** a default limit on concurrent sessions per subscription per region, raised by support request.

### Basic and standard setup

| | Basic setup | Standard setup |
|---|---|---|
| Conversation and agent state | Microsoft-managed | Your Azure Cosmos DB for NoSQL account |
| Uploaded files | Microsoft-managed | Your Storage account |
| Vector stores for file search | Microsoft-managed | Your Azure AI Search service |
| Private networking with your own virtual network | No | Yes. Required for end-to-end isolation |
| Customer-managed keys for prompt agents | No | Yes |
| Retention | 60 days, then deleted | 60-day default that you can change |
| You operate and pay for | Nothing extra | Three more resources, including a minimum Cosmos DB throughput |

The state stores are set through capability settings on the account or project and cannot be changed on an existing project. Network options, the managed virtual network alternative and tool network paths are covered in [AI workload architecture](#/ai-architecture).

> [!WARNING]
> In standard setup the Cosmos DB, Storage and search resources belong to Agent Service. Do not use them for application data and do not read their containers or indexes directly. The schema is undocumented and can change.

### Tool catalog

| Tool | What it does | Review notes |
|---|---|---|
| File search | Managed chunking, embedding and retrieval over uploaded files | No document-level security. See [RAG and knowledge retrieval](#/ai-rag) |
| Azure AI Search (Foundry IQ) | Queries your index or knowledge base | The agent decides the query. Uses a private endpoint when isolated |
| Web search, Grounding with Bing Search, Bing Custom Search (preview) | Public web grounding | Data leaves the Azure compliance boundary. For Bing grounding Microsoft states that its data protection addendum does not apply. Calls do not traverse your network. Can be disabled per subscription |
| Code interpreter | Sandboxed Python for analysis and file generation | Billed separately from tokens. File exchange is restricted in private-network setups |
| Function calling | The model returns a call. Your application executes it | Runs with your application's identity and network. The most controllable option |
| OpenAPI | Calls a REST API from its specification | Through your subnet when isolated. Scope the operations exposed |
| Model Context Protocol (MCP) | Calls tools on a remote MCP server | Approval required by default. Restrict with `allowed_tools`. Non-streaming calls have a timeout |
| Agent-to-agent (A2A) | Calls another agent over the A2A protocol | Version 1.0 is generally available |
| Azure Functions | Queue-based function invocation | Standard setup only. Documentation for new agents is inconsistent, so verify before depending on it |
| SharePoint (preview), Work IQ | Microsoft 365 content and work context | On-behalf-of the user only. Public endpoint path |
| Fabric IQ (preview) | Fabric data agents and ontologies over MCP | Replaces the Fabric data agent tool, deprecated in November 2026 |
| Browser automation, computer use | Drives a browser or desktop | Highest-risk tools. Computer use is not supported in network-isolated setups. Status differs between documentation pages |
| Image generation | Generates images | Not supported in network-isolated setups |
| Memory (preview) | Long-term memory store | See the memory section |

Logic Apps is not in the new tool catalog. Reach Logic Apps workflows through an OpenAPI or MCP interface, or run the agent step inside Logic Apps.

**Toolboxes** group tools behind one managed MCP-compatible endpoint with central authentication, guardrails and versioning. Any MCP client can consume one, including agents outside Foundry. Tool search hides tool definitions until needed, which matters because every definition is paid for in input tokens on every call and large tool sets reduce selection accuracy. Hosted agents consume platform tools through a toolbox.

### Limits and regions

- Fixed service limits include a maximum number of tools per agent (128), agent versions (1,000) and connections per project (120). They cannot be raised.
- Model throughput is governed by the deployment's quota, not by Agent Service. See [Models, deployment types and capacity](#/ai-models).
- Tool availability varies by region and by model. Check Microsoft's region and model matrices before choosing either.
- The Foundry resource must be in the same region as its virtual network. Azure Government supports a subset of agent types and tools.

### Observability and evaluation

- Tracing uses OpenTelemetry and stores traces in Application Insights connected to the project. Hosted agents emit traces by default through the protocol libraries.
- The agent monitoring dashboard shows token use, latency, run success and evaluation results.
- Continuous evaluation scores production responses as they complete. Scheduled evaluation runs on stored traces or datasets.
- Agent evaluators and the AI Red Teaming Agent are described under evaluation below.

## Microsoft Agent Framework

Agent Framework is Microsoft's open-source SDK for agents and multi-agent workflows, described as the direct successor to Semantic Kernel and AutoGen, with migration guides for both. Microsoft announced version 1.0 for .NET and Python in April 2026. Some hosting and integration packages are still prerelease, so check package status for the features you depend on.

- **Agents:** model, instructions and tools, with MCP, A2A and AG-UI protocol support and OpenTelemetry instrumentation.
- **Workflows:** graph-based orchestration with explicit control flow, checkpoints at step boundaries, resumption from a checkpoint, and request and response steps for human input.
- **Orchestrations built in:** sequential, concurrent, handoff, group chat and Magentic.
- **Hosting:** Foundry hosted agents, self-hosting on your compute, or the Durable Task extension.

**Durable execution.** The Durable Task extension for Agent Framework persists each agent session as a durable entity and checkpoints each agent call or workflow step. It runs on Azure Functions or on your own compute, with Durable Task Scheduler as the recommended backend. It lets an agent wait hours or days for a human without holding compute. Checkpointing does not make tool side effects exactly-once. Tools must still be idempotent.

**Agent Framework or another framework?**

| Choose | When |
|---|---|
| Agent Framework | A .NET or mixed .NET and Python team. You want first-party integration with Foundry, Entra and Azure Monitor. You are migrating from Semantic Kernel or AutoGen |
| LangGraph or LangChain | The team already has skills and code there. Foundry hosted agents and toolboxes support them directly |
| OpenAI Agents SDK, Claude Agent SDK or others | A specific model provider's agent loop is the reason for the choice. Hosted agents can run them through the protocol libraries |
| No framework | A single agent with a few tools. A direct Responses API loop is less code than any framework |

Field experience: framework choice matters less than keeping orchestration logic separate from tool implementations and from the hosting layer, so any one of the three can change.

## Copilot Studio

Copilot Studio is the low-code, software-as-a-service platform for building agents on Power Platform.

- **Best fit:** business-owned agents over Microsoft 365 and line-of-business data through connectors. Fast delivery by makers. Publishing to Teams, Microsoft 365 Copilot, websites and voice channels.
- **Avoid when:** the agent needs custom orchestration code, strict latency or throughput guarantees, resources reachable only on a private network that Power Platform cannot reach, or evaluation and release control at the depth of a software pipeline.
- **Pros:** a large catalog of prebuilt connectors, built-in channels and authentication, generative orchestration that picks topics, tools and knowledge, event triggers for autonomous runs, child and connected agents, MCP tools, and governance through Power Platform.
- **Cons and trade-offs:** you configure the orchestrator; you do not program it. Documented quotas apply per environment for message and generative request rates. Consumption-based cost needs watching for autonomous agents.
- **Gotchas:** documentation is now organized by "harness" (Microsoft Copilot, Customer Conversation, and standard), with different feature sets and billing. Several features are in preview. Microsoft's own rule of thumb is to split an agent once it has more than about 30 to 40 tools to choose from.

**Consumption model.** Usage is metered in Copilot Credits (called messages until September 2025). There are three ways to buy: prepaid credit packs pooled at tenant level, pay-as-you-go through a linked Azure subscription, and a pre-purchase commitment plan. Different actions consume credits at different rates. A generative answer costs more than a scripted one, and tool actions, tenant graph grounding and reasoning models cost more again. For users with a Microsoft 365 Copilot license, common interactive usage in Microsoft 365 apps is not charged, while autonomous runs still are. Prepaid capacity is enforced when exceeded by a set margin. Pay-as-you-go environments are not blocked.

**Governance.**

- Power Platform environments separate development, test and production, and route makers to the right one.
- Data policies (data loss prevention) control which connectors, knowledge sources, channels, triggers and HTTP calls agents may use.
- Managed Environments add sharing limits and are required for virtual network support on outbound connector calls.
- Maker activity is audited in Microsoft Purview. Customer-managed keys are supported.
- Each new agent receives a Microsoft Entra agent identity, and agents appear in the Power Platform admin inventory and in Agent 365.
- Application lifecycle management uses solutions and pipelines.

Data policies are the control that decides whether a Copilot Studio agent can reach a system at all. In a review, ask for the policy that applies to the target environment before discussing the agent.

## Microsoft 365 Copilot extensibility

When users already work in Microsoft 365, extending Copilot is often cheaper than building a separate chat application.

| | Declarative agent | Custom engine agent |
|---|---|---|
| Orchestrator and model | Microsoft 365 Copilot's | Yours: Foundry, Copilot Studio or any stack |
| What you supply | Instructions, knowledge (SharePoint, Copilot connectors and more), actions through API or MCP plugins | The whole agent, connected through the Microsoft 365 Agents SDK or by publishing a Foundry agent |
| Compliance and hosting | Inherits Microsoft 365 | Yours to own |
| Proactive or autonomous behavior | Not supported | Supported |
| Channels | Microsoft 365 apps only | Microsoft 365 and elsewhere |
| Build with | Agent Builder, Copilot Studio, Microsoft 365 Agents Toolkit | Copilot Studio, Agents SDK, Foundry |
| Choose when | Copilot's orchestration is enough and speed matters | You need your own model or orchestration, an existing agent, external channels, or proactive messaging |

Notes for reviewers:

- **Copilot connectors** bring external data into Microsoft Graph by indexing it, or federate to it live. Check the access-control mapping for indexed connectors.
- **Licensing in words:** full capability for users with a Microsoft 365 Copilot license. Other users can use agents grounded on tenant data on a metered basis.
- **Microsoft 365 Agents SDK** is the successor to the Bot Framework SDK, which is archived with support ended on 31 December 2025. A proposal built on Bot Framework needs a migration plan.
- **Publishing a Foundry agent** to Microsoft 365 Copilot and Teams is supported. Organization-wide availability needs Microsoft 365 administrator approval.

## Protocols: MCP and A2A

### Model Context Protocol

MCP standardizes how an agent discovers and calls tools. It turns "which tools can this agent use" into a network and identity question.

| Concern | Options on Azure |
|---|---|
| Hosting a remote MCP server | Azure Functions (MCP extension with tool triggers), Container Apps, App Service. Keep private servers on a dedicated subnet reachable from the agent subnet |
| Exposing existing APIs as MCP | API Management can expose a managed REST API as an MCP server (tools only) or front an existing MCP server (tools and resources, not prompts). Not supported in workspaces |
| Authentication | Entra ID tokens validated at the gateway, with outbound credentials held in API Management credential manager. In Foundry: agent identity, project managed identity, OAuth identity passthrough, or key |
| Registry and discovery | Azure API Center as a private MCP registry. Foundry toolboxes as the curated set an agent sees |
| Governance | Allow-listed servers only, FQDN egress rules, approval policy per tool, logging at the gateway |

Risks to raise:

- **Tool descriptions and tool results are untrusted input.** A malicious or compromised server can inject instructions through either.
- **Tool definitions can change after approval.** Pin and re-approve schemas.
- **Token handling.** Validate issuer and audience. Use audience-bound tokens. Do not let a server receive a token that is valid elsewhere.
- **Public MCP servers** are third-party code paths with your data. Treat adding one like onboarding a supplier.

In Foundry, MCP tool calls require approval by default. Setting approval to never for a server that can change data should be a recorded decision.

### Agent2Agent

A2A lets agents on different platforms call each other with a common task and message format. Foundry Agent Service supports it both as a tool for calling out and as an endpoint for being called. Agent Framework and Copilot Studio can connect to A2A agents, and API Management can import A2A agent APIs for governance. Use A2A when agents are owned by different teams or run on different platforms. Inside one application, direct function calls or a workflow are simpler and easier to trace. The Cloud Adoption Framework position is to adopt MCP and A2A where needed, not to mandate them for every agent.

## Identity and governance

| Layer | What it is | For whom |
|---|---|---|
| Microsoft Entra Agent ID | Identity objects for agents: an agent identity blueprint, agent identities created from it, and optionally an agent user account. Generally available, with some sub-features in preview | Identity teams. Foundry and Copilot Studio create these automatically |
| Microsoft Foundry governance (formerly Foundry Control Plane) | Fleet, cost, compliance, quota and gateway views in the Foundry portal across projects, including registered external agents | Platform and development teams working in Azure |
| Microsoft Agent 365 | Tenant-wide registry, access control and security integration for agents from Foundry, Copilot Studio and connected third-party platforms. Generally available since May 2026, licensed per user | Central IT and security |

These are complementary. Microsoft describes Agent 365 as an optional extension for enterprise-wide management and says the two are not interchangeable. Applying Conditional Access, identity protection and Defender threat protection to agents depends on Agent 365 licensing, so confirm what the organization holds.

**Whose identity does the agent act with?**

| Mode | Use when | Risk |
|---|---|---|
| On-behalf-of the user (delegated) | Interactive agents acting for a signed-in user. Retrieval and actions must respect that user's permissions | Needs the user token to flow through every hop. Not available for background runs |
| The agent's own identity | Autonomous or scheduled work. Shared resources that are not user-specific | The agent's permissions are the blast radius of a prompt injection. Any user who can reach the agent borrows them |

Rules for both:

- Give each agent its own identity and the minimum roles. New Foundry agents start with none.
- Scope tools as tightly as identities: read-only where possible, specific operations instead of whole APIs.
- Assign an accountable owner or sponsor to every agent. Unowned agents are the agent equivalent of orphaned service principals.
- Review agent permissions on the same cycle as other workload identities. See [Identity with Microsoft Entra](#/identity).

## Human in the loop

Decide which actions need a person before the design is built. A mandatory gate makes that step synchronous and forces durable state.

| Mechanism | Where |
|---|---|
| MCP tool approval requests and responses | Foundry prompt agents |
| Suspend and resume of a multi-turn task | Foundry hosted agents |
| Request and response steps with checkpoints | Agent Framework workflows |
| Durable waits of hours or days | Durable Task extension |
| Approval actions through connectors | Logic Apps, Copilot Studio agent flows |

Design points:

- Gate by action, not by agent: irreversible, external-facing, financial or privileged operations.
- Show the approver the exact tool call and arguments, not a model-written summary of it.
- Record who approved, what, and when.
- Define what happens on timeout or rejection.
- Watch for approval fatigue. If everything needs approval, people approve without reading.

## Memory

| Kind | What it holds | Where |
|---|---|---|
| Short-term (conversation state) | The items of the current conversation | Foundry conversations, a framework's session state, or your own store |
| Working state | Checkpoints and intermediate results of a long task | Hosted agent state store, workflow checkpoints, durable entities |
| Long-term memory | Facts and preferences distilled across sessions | Foundry memory (preview), or your own store such as Cosmos DB with vector search |

Foundry memory is in preview. It extracts user profile, conversation summary and procedural memories into a store scoped by a key you choose, and it does not support virtual network integration. For any long-term memory, treat stored memories as personal data with retention and deletion rules, scope them strictly per user or tenant, and remember that a poisoned memory persists across sessions. Do not add long-term memory until short-term state is proven insufficient.

## Hosting custom agents

| Host | Best fit | Watch |
|---|---|---|
| Foundry hosted agents | Managed endpoint, per-agent identity, session isolation and scale to zero with no platform to run | Per-session billing, one live version per endpoint, region list, network injection only at resource creation |
| Azure Container Apps | General-purpose default for self-hosted agents and MCP servers. Scales on HTTP or events, including to zero | You own state, identity wiring and streaming timeouts |
| Azure Kubernetes Service | An existing platform team and cluster, GPU or sidecar needs | Operational cost |
| Azure App Service | Agent logic embedded in an existing web application | Long-running background work needs care |
| Azure Functions with the Durable Task extension | Event-driven and long-running agents that wait on people or systems | Execution model constraints, cold starts on some plans |

Choose with [Choose compute for an AI workload](#/tree/ai-hosting-compute). General container and compute guidance is in [Containers: AKS, Container Apps and more](#/containers).

## Reliability of agentic systems

Agents fail differently from services. The same input can take a different path.

| Risk | Control |
|---|---|
| Non-determinism | Evaluate on scenarios with thresholds. Pin model versions. Keep deterministic steps in code |
| Loops and runaway cost | Iteration limits (Microsoft's agentic guidance suggests 5 to 10), token budgets per run, maximum tool calls, wall-clock timeouts, budget alerts |
| Long calls and timeouts | Stream or run in background mode. Set timeouts at every hop to exceed the longest legitimate run |
| Duplicate side effects | Idempotent tools with idempotency keys. Retries and resumed runs will repeat calls |
| Lost work on failure | Checkpoint between steps. Use durable execution for anything longer than a request |
| Tool failures | Timeouts, bounded retries, circuit breakers. Return errors the model can act on. Degrade gracefully |
| Too many tools | Keep the set small (under about 20 per agent is Microsoft's guidance for agentic retrieval). Use tool search or split agents |
| Context overflow | Compact history. Summarize tool results. Pass references, not payloads |
| Concurrency bursts | Fan-out multiplies token demand. Check quota for the peak |
| Platform recovery | Foundry Agent Service has no built-in disaster recovery. Agents as code and backups of state stores are the recovery plan |

For hosted agents, Microsoft distinguishes background execution (survives a client disconnect) from resilient execution (survives loss of the process). Recovery re-enters the handler and is not deterministic replay, so your code owns checkpoints and idempotency. See [Cloud design patterns](#/patterns) for retry, circuit breaker and compensating transaction patterns.

## Evaluation and red teaming

- **Outcome:** task completion, task adherence, intent resolution (preview evaluators).
- **Process:** tool call accuracy, tool selection, tool input accuracy, tool output utilization, tool call success, task navigation efficiency.
- **Safety:** harm categories, indirect attack, prohibited actions, sensitive data leakage.
- **Cost and latency:** tokens and duration per run, per agent, as tracked metrics with budgets.

Build a scenario library per agent: typical tasks, edge cases, out-of-scope requests, adversarial inputs. For regression tests, replay recorded tool responses so that a failure can be attributed to the agent, not to a changed backend. Microsoft's agentic behavior engineering guidance adds a versioned behavior contract per agent and protected release test sets.

The AI Red Teaming Agent probes models and agents with automated attack strategies and reports attack success rate. Its cloud runs cover agent-specific risks. Run it before release and after any change to tools or instructions.

## Head-to-head

### Copilot Studio, Foundry Agent Service or custom code?

| Question | Copilot Studio | Foundry Agent Service | Custom code on your compute |
|---|---|---|---|
| Who builds and owns it | Business makers, with IT governance | Software teams | Software teams with platform capability |
| Integration style | Connectors and Power Platform | Azure services, OpenAPI, MCP, your APIs | Anything |
| Control of orchestration | Configuration | Configuration (prompt agent) or code (hosted agent) | Full |
| Private network reach | Through Power Platform virtual network support | Standard setup with your virtual network | Full |
| Governance home | Power Platform admin center, data policies | Azure Policy, Foundry governance, Entra | Whatever you build, plus Entra |
| Cost model | Copilot Credits | Model tokens, tools, and compute for hosted agents | Model tokens plus your compute |
| Release discipline | Solutions and pipelines | Agents as code, evaluations in pipelines | Your pipeline |

They combine. A Copilot Studio agent can call a Foundry agent or an MCP server for the hard part, and a Foundry agent can be published into Microsoft 365 Copilot.

### Single agent or multi-agent?

Stay with one agent until one of these is true:

- Tools or data sit behind different security boundaries that one identity should not span.
- Different teams must own and release parts independently.
- The tool set is too large for reliable selection even with tool search.
- Subtasks are independent and parallelism has measurable value.

Each added agent adds model calls, latency, a handoff where context can be lost, and an interaction you must evaluate. If the reason is "separation of concerns", a single agent with well-grouped tools and a workflow around it usually delivers the same thing with fewer failure modes.

### Workflow or agent?

| Choose a workflow when | Choose an agent when |
|---|---|
| Steps and order are known | The next step depends on what was just learned |
| Auditors need to see the same path every time | Variation in path is acceptable and outcomes are evaluated |
| Failure handling must be explicit per step | The model can reasonably recover or ask |
| Cost and latency must be predictable | A range is acceptable |

The strongest designs mix them: a deterministic workflow owns the process, approvals and compensation, and calls an agent only for the steps that need open-ended reasoning. Workflow engine choices are in [APIs, workflows and integration](#/integration).

## Common mistakes in proposed designs

- Multi-agent by default, with agents that have no distinct tools, data or security boundary.
- An agent where a workflow with two model calls would do.
- Designs built on the Assistants API, classic agents, Foundry workflows, Bot Framework SDK or Semantic Kernel planners with no migration plan.
- One identity shared by all agents, with broad roles "to get it working".
- Autonomous agents acting with their own identity on data that should be user-trimmed.
- Write-capable tools with approval switched off and no idempotency.
- Public MCP servers added without egress rules, schema pinning or an owner.
- No iteration cap, token budget or timeout, so a loop is found on the invoice.
- Basic agent setup in production with no decision about where conversations are stored or for how long.
- Conversation IDs trusted from the client.
- Dozens of tools on one agent, each paid for in tokens on every turn.
- No scenario-based evaluation. Demos stand in for tests.
- Copilot Studio agents built in the default environment with no data policy.
- Long-term memory enabled with no retention, deletion or isolation design.
- Hosted agent sandboxes sized generously, then multiplied by concurrent sessions.

> [!REVIEW]
> **Need**
> - What is the simplest level that meets the requirement: one call, a workflow, one agent, or several? What evidence says the simpler level fails?
> - Which steps are deterministic and could be code?
>
> **Pattern**
> - Which orchestration pattern, and why not a simpler one? What ends each loop?
> - How many model calls and tool calls does a typical run make, and what is the worst case?
>
> **Platform**
> - Why this platform, given who builds and who operates it? What would force a move, and how hard would that be?
> - For Foundry: prompt or hosted agent? Basic or standard setup? Which regions support the chosen tools and model?
> - Does anything depend on preview features or on classic APIs with a retirement date?
>
> **Tools**
> - List every tool: what it can read, what it can change, which identity it uses, which network path it takes.
> - Which tools need approval? Are write tools idempotent?
> - For MCP servers: who operates each one, how is it authenticated, and how are schema changes controlled?
>
> **Identity and governance**
> - Does each agent have its own identity with least privilege? Who is its accountable owner?
> - Where does the agent act on behalf of the user, and where as itself? Is that right for the data involved?
> - Where is the agent registered, and who can see and disable it?
>
> **State**
> - Where are conversations, files and memories stored, for how long, and who can read them?
> - How is conversation ownership enforced per user?
>
> **Reliability and cost**
> - What are the iteration, token and time limits per run? What happens when one is reached?
> - What happens if the process dies mid-task? Where are checkpoints?
> - What is the recovery plan for the agent runtime and its state stores?
> - What is the cost per run, and what alerts fire on anomalies?
>
> **Evaluation**
> - What scenarios are tested, with which evaluators and thresholds? Are adversarial cases included?
> - Has it been red-teamed since the last tool or instruction change?
> - Can a single run be traced across agents, tools and model calls?

## Sources

- [AI agent orchestration patterns](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/ai-agent-design-patterns)
- [Agentic behavior engineering](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/agentic-behavior-engineering)
- [What is Microsoft Foundry Agent Service?](https://learn.microsoft.com/en-us/azure/foundry/agents/overview)
- [Hosted agents in Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/hosted-agents)
- [Build with runtime components in Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/runtime-components)
- [Set up standard agent resources for Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/standard-agent-setup)
- [Quotas and limits for Microsoft Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/limits-quotas-regions)
- [What is Toolbox in Microsoft Foundry?](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/toolbox-overview)
- [Connect to Model Context Protocol servers](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/model-context-protocol)
- [Use the web search tool in Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/tools/web-search)
- [Workflows in Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/workflow)
- [Migrate to the new Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/migrate)
- [Memory in Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/what-is-memory)
- [Agent identity concepts in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/agent-identity)
- [Add a human-in-the-loop approval step](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/add-human-in-the-loop)
- [Resilience for long-running hosted agents](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/long-running-agent-resilience)
- [Publish agents to Microsoft 365 Copilot and Teams](https://learn.microsoft.com/en-us/azure/foundry/agents/how-to/publish-copilot)
- [Agent evaluators](https://learn.microsoft.com/en-us/azure/foundry/concepts/evaluation-evaluators/agent-evaluators)
- [AI Red Teaming Agent](https://learn.microsoft.com/en-us/azure/foundry/concepts/ai-red-teaming-agent)
- [Microsoft Foundry governance overview](https://learn.microsoft.com/en-us/azure/foundry/control-plane/overview)
- [Microsoft Agent Framework overview](https://learn.microsoft.com/en-us/agent-framework/overview/)
- [Durable Task extension for Microsoft Agent Framework](https://learn.microsoft.com/en-us/azure/durable-task/sdks/durable-agents-microsoft-agent-framework)
- [Microsoft Copilot Studio overview](https://learn.microsoft.com/en-us/microsoft-copilot-studio/fundamentals-what-is-copilot-studio)
- [Copilot Studio billing and licensing](https://learn.microsoft.com/en-us/microsoft-copilot-studio/billing-licensing)
- [Copilot Studio quotas and limits](https://learn.microsoft.com/en-us/microsoft-copilot-studio/requirements-quotas)
- [Copilot Studio security and governance](https://learn.microsoft.com/en-us/microsoft-copilot-studio/security-and-governance)
- [Microsoft 365 Copilot extensibility overview](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/overview)
- [Custom engine agents for Microsoft 365](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/overview-custom-engine-agent)
- [Microsoft 365 Agents SDK overview](https://learn.microsoft.com/en-us/microsoft-365/agents-sdk/agents-sdk-overview)
- [MCP server capabilities in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/mcp-server-overview)
- [Secure access to MCP servers in API Management](https://learn.microsoft.com/en-us/azure/api-management/secure-mcp-servers)
- [Register and discover MCP servers in Azure API Center](https://learn.microsoft.com/en-us/azure/api-center/register-discover-mcp-server)
- [Model Context Protocol bindings for Azure Functions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-mcp)
- [Import an A2A agent API in API Management](https://learn.microsoft.com/en-us/azure/api-management/agent-to-agent-api)
- [What is Microsoft Entra Agent ID?](https://learn.microsoft.com/en-us/entra/agent-id/what-is-microsoft-entra-agent-id)
- [Microsoft Agent 365 overview](https://learn.microsoft.com/en-us/microsoft-agent-365/overview)
- [Agent workflows in Azure Logic Apps](https://learn.microsoft.com/en-us/azure/logic-apps/agent-workflows-concepts)
- [AI agent adoption (Cloud Adoption Framework)](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ai-agents/)
