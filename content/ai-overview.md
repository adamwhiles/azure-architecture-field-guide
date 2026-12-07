# Microsoft AI platform landscape

This page maps the Microsoft AI products as they are named and structured in late 2026, and helps you decide which layer a proposed AI solution belongs on: adopt a copilot, extend one, build low-code, build on Microsoft Foundry, or host your own model. Use it to decode a proposal's vocabulary before you review its architecture.

> [!CHANGED]
> Almost every name in this area changed between 2023 and 2026. Azure AI Studio became Azure AI Foundry and then **Microsoft Foundry**. Azure Cognitive Services became Azure AI services and then **Foundry Tools**. Azure Cognitive Search became Azure AI Search and, in November 2026, **Foundry IQ**. Azure OpenAI Service is now **Azure OpenAI in Foundry Models**. Resource provider names, endpoints and SDK package names mostly did not change, so old names survive in templates, role names and URLs. The naming decoder below maps old to new.

## The landscape in one picture

Microsoft's own guidance (the Cloud Adoption Framework AI strategy) sorts the options by how much you operate yourself, and tells you to approve the option that meets the requirement with the least operational responsibility.

```mermaid
flowchart LR
  saas["Adopt: Microsoft 365 Copilot and in-product copilots"] --> ext["Extend: declarative agents, connectors"]
  ext --> low["Low-code: Copilot Studio"]
  low --> paas["Pro-code on PaaS: Microsoft Foundry"]
  paas --> iaas["Own model on IaaS: GPU VMs, AKS, Container Apps"]
  gov["Governance: Agent 365, Entra Agent ID, Purview, Defender"] --> saas
  gov --> low
  gov --> paas
```

Control, engineering effort and operational ownership all increase from left to right. Time to value decreases.

## At a glance

| Offering | What it is today | Former names | Reach for it when |
| --- | --- | --- | --- |
| Microsoft Foundry | Platform as a service (PaaS) for building AI apps and agents: model catalog, agent hosting, tools, evaluation, tracing, governance, under one Azure resource | Azure AI Studio, Azure AI Foundry | You build a custom AI application or agent and need control over models, data, network and evaluation |
| Foundry Models | The model catalog and inference service inside Foundry, including Azure OpenAI models | Azure OpenAI Service, Azure AI model inference, model catalog | You need a hosted model behind an API. See [Models, deployment types and capacity](#/ai-models) |
| Foundry Agent Service | Managed runtime for agents: prompt agents, voice-based prompt agents and hosted (containerized) agents | Azure AI Agent Service, Assistants API | You want Microsoft to run the agent loop, state, tools and identity. See [Agents and orchestration](#/ai-agents) |
| Foundry Tools | Prebuilt task APIs: Speech, Translator, Language, Vision, Document Intelligence, Content Understanding, Content Safety | Azure AI services, Azure Cognitive Services | A well-defined perception task (transcribe, translate, extract fields) where a prebuilt model beats building one |
| Foundry IQ (Azure AI Search) | Search and retrieval service: keyword, vector and hybrid indexes plus knowledge bases and agentic retrieval | Azure AI Search, Azure Cognitive Search, Azure Search | You ground a model on your own content. See [RAG and knowledge retrieval](#/ai-rag) |
| Foundry Local | On-device runtime and model catalog with an OpenAI-compatible API | Part of Windows AI Foundry | Inference must run on the user's device or offline |
| Azure Machine Learning | Platform for training, tuning, registering and serving custom machine learning (ML) models, with machine learning operations (MLOps) | None | Classic ML and custom model training. Not the primary platform for generative AI apps |
| Microsoft Copilot Studio | Low-code software as a service (SaaS) for building agents and workflows on Power Platform | Power Virtual Agents | Makers or fusion teams build agents over business systems with connectors, without owning infrastructure |
| Microsoft 365 Copilot | The licensed assistant across Microsoft 365 apps, grounded in work data | Microsoft 365 Copilot (the app is now branded Microsoft Copilot) | Individual productivity for employees who already work in Microsoft 365 |
| Microsoft 365 Copilot extensibility | Declarative agents, Copilot connectors, custom engine agents, Copilot APIs | Microsoft Graph connectors, Copilot plugins | Users should stay in Copilot, Teams or Office, and you add knowledge or actions |
| Microsoft Agent 365 | Tenant-wide registry, observability and governance for agents across platforms | New | You need one inventory and policy plane for agents from Copilot Studio, Foundry and third parties |
| Microsoft Fabric AI features | Fabric data agents, AI functions, Copilot in Fabric, Fabric IQ | AI skill (data agent) | The data already lives in Fabric and the question is analytical |
| Microsoft Agent Framework | Open-source SDK for agents and multi-agent workflows (.NET, Python; Go in preview) | Successor to Semantic Kernel and AutoGen | Pro-code orchestration that you host yourself or deploy as a Foundry hosted agent |
| GitHub Copilot | AI coding assistant and coding agent for developers | None | Developer productivity. It is a tool for the team, not a component of the workload |
| Azure AI infrastructure | GPU virtual machines (VMs), Azure Kubernetes Service (AKS) with GPU node pools, Azure Container Apps serverless GPUs | None | You must host model weights yourself |

## Naming decoder

| Name you may remember or still see | Current name (December 2026) | Notes |
| --- | --- | --- |
| Azure AI Studio, Azure AI Foundry | Microsoft Foundry | Portal at ai.azure.com. The older experience is the Foundry (classic) portal |
| Azure AI Foundry hub and hub-based project | Hub-based project (classic portal only) | New work uses a Foundry resource with Foundry projects |
| Azure AI services resource, Azure AI Foundry resource | Foundry resource | Resource type `Microsoft.CognitiveServices/accounts`, kind `AIServices` |
| Azure OpenAI Service | Azure OpenAI in Foundry Models | Standalone Azure OpenAI resources (kind `OpenAI`) still work and can be upgraded in place to a Foundry resource |
| Azure AI model inference, Models as a Service, serverless API | Foundry Models, serverless API deployments | Azure Machine Learning now calls its equivalent "standard deployments" |
| Models sold directly by Azure, Azure Direct Models | Foundry Models sold by Azure | The rest are Foundry Models from partners and community |
| Azure AI Agent Service | Foundry Agent Service | Agents v2 uses the Responses API |
| Assistants API (threads, runs, assistants) | Responses API (conversations, items, responses, agent versions) | Assistants API retired August 26, 2026 |
| Azure AI Inference SDK (`azure-ai-inference`) | `openai` package against the v1 routes, or the `azure-ai-projects` 2.x client | The Azure AI Inference SDK retired August 26, 2026 |
| Azure Cognitive Services, Azure AI services | Foundry Tools | Individual services are named "Azure Speech in Foundry Tools" and so on |
| Form Recognizer | Azure Document Intelligence in Foundry Tools | |
| Content filters | Guardrails and controls | Built on Azure AI Content Safety classifiers |
| Azure Search, Azure Cognitive Search, Azure AI Search | Foundry IQ (Azure AI Search) | Renamed November 2026. Resource provider `Microsoft.Search`, endpoints, SDKs and role names are unchanged |
| Knowledge agents (Azure AI Search) | Knowledge bases | Part of agentic retrieval |
| Foundry Control Plane | Microsoft Foundry governance | The Manage section of the Foundry portal |
| Azure AI User, Azure AI Owner roles | Foundry User, Foundry Owner and related roles | Check role names in existing templates |
| Power Virtual Agents | Microsoft Copilot Studio | |
| Copilot Studio "messages" | Copilot Credits | Billing unit changed September 1, 2025 |
| Microsoft Graph connectors | Microsoft 365 Copilot connectors | Synced (indexed) or federated (real time through Model Context Protocol) |
| Teams Toolkit | Microsoft 365 Agents Toolkit | Now marked deprecated for Teams app development. Check current tooling guidance |
| Fabric AI skill | Fabric data agent | |
| Windows AI Foundry | Microsoft Foundry on Windows | Windows AI APIs, Foundry Local and Windows ML |
| Semantic Kernel, AutoGen | Microsoft Agent Framework | Semantic Kernel still receives fixes. AutoGen is in maintenance mode |
| Prompt flow | Microsoft Agent Framework plus Foundry evaluations and tracing | Prompt flow retires April 20, 2027 |
| LUIS, QnA Maker | Conversational language understanding and custom question answering in Azure Language | LUIS fully retired March 31, 2026. QnA Maker retired October 31, 2025 |
| Bing Search APIs | Web search tool or Grounding with Bing Search in Foundry Agent Service | Bing Search APIs retired August 11, 2025 |

## Microsoft Foundry: portal, resource and projects

Foundry is both a portal and an Azure resource model. Reviewers need the resource model, because it decides network, identity and policy boundaries.

- **Foundry resource.** One Azure resource (`Microsoft.CognitiveServices/accounts`, kind `AIServices`) is the governance boundary for networking, security and model deployments. It exposes Azure OpenAI, other Foundry Models, Agent Service, evaluations and the Speech, Vision, Language and Content Understanding tools.
- **Foundry project.** A child resource of the Foundry resource. It is the development boundary for a team or use case: agents, files, evaluations and connections.
- **Hub-based project (classic).** The older model built on Azure Machine Learning workspaces (`Microsoft.MachineLearningServices`). It appears only in the Foundry (classic) portal. You still need it for prompt flow, the older managed compute deployments and custom ML training. Microsoft states new investment goes to Foundry projects. No retirement date for hubs was published at the time of writing.
- **Standalone Azure OpenAI resource.** Still supported. It can be upgraded in place to a Foundry resource while keeping endpoint, keys and network configuration, and Microsoft has started automatic upgrades of eligible resources with an opt-out.

What moved: the agent API moved from Assistants to Responses, monthly `api-version` parameters gave way to stable v1 routes, and several SDKs collapsed into a project client plus the OpenAI client.

**Best fit:** custom applications and agents that need control over model choice, grounding, evaluation and network isolation.

**Avoid when:** a licensed copilot or a Copilot Studio agent meets the need. You would be paying engineering and operations cost for control you do not use.

**Gotchas:** preview and generally available (GA) features sit side by side in the portal. Check the Foundry general availability overview before you accept a design that depends on memory, monitoring dashboards, agent guardrails or governance fleet views, all of which were still in preview at the time of writing.

### Foundry Models

The catalog has two commercial categories. **Foundry Models sold by Azure** are hosted, billed and supported by Microsoft under Microsoft Product Terms. They include all Azure OpenAI models and selected models from other providers. **Foundry Models from partners and community** are non-Microsoft products, often billed through Azure Marketplace, with terms and support from the provider. Anthropic Claude models are in the second category. The difference matters for data handling, service level agreements (SLAs) and procurement. Details are in [Models, deployment types and capacity](#/ai-models).

### Foundry Agent Service

A managed agent runtime. **Prompt agents** are configuration only: instructions, a model and tools. **Hosted agents** run your own container, built with Microsoft Agent Framework, LangGraph, the OpenAI Agents SDK or custom code, in Microsoft-managed per-session sandboxes with a dedicated Microsoft Entra agent identity. Both are GA. Foundry workflows, the visual multi-agent designer that was in preview, had a retirement date of December 1, 2026. Microsoft points to Agent Framework for workflow orchestration. See [Agents and orchestration](#/ai-agents).

### Foundry Tools

Prebuilt models behind task-specific APIs. Current members and what to know:

| Tool | Use it for | Notes |
| --- | --- | --- |
| Azure Speech | Speech to text, text to speech, speech translation, Voice Live API for speech-to-speech agents | Voice Live is GA and is designed to be compatible with the realtime API of Azure OpenAI |
| Azure Translator | Text and document translation | |
| Azure Language | Entity extraction, personally identifiable information (PII) detection, summarization, conversational language understanding, custom question answering | Successor to LUIS and QnA Maker |
| Azure Vision | Optical character recognition (OCR), image analysis, Face | Image Analysis 4.0 is deprecated and retires September 25, 2028 |
| Azure Document Intelligence | Structured extraction from forms and documents with prebuilt and custom models | v4.0 is the current GA API. Containers exist for disconnected use |
| Azure Content Understanding | Generative, schema-driven extraction from documents, images, audio and video | GA since November 2025. Uses your own Foundry model deployments |
| Azure AI Content Safety | Harm classification, Prompt Shields, protected material detection | The classifiers behind Foundry guardrails. Groundedness detection (preview) and some other features have a retirement date of April 30, 2027 |
| Custom Vision | Custom image classification and detection | Planned retirement, supported until September 25, 2028 |

Retired or retiring: LUIS (March 31, 2026), QnA Maker (October 31, 2025), Metrics Advisor (May 18, 2026), Personalizer (August 25, 2026), Anomaly Detector (October 1, 2026), Content Moderator (March 15, 2027). Reject new designs that depend on any of them.

**Document Intelligence or Content Understanding?** Microsoft describes them as one platform and says existing Document Intelligence workloads need no migration. Choose Document Intelligence prebuilt or custom models for standard, highly structured forms (invoices, receipts, identity documents) and for disconnected containers. Choose Content Understanding for multimodal input, unstructured content, fields that must be inferred, and preparing content for retrieval.

### Foundry IQ and the IQ layers

In November 2026 Azure AI Search was renamed **Foundry IQ**, shown in documentation as "Foundry IQ (Azure AI Search)". The service is the same: indexes with keyword, vector and hybrid search, plus knowledge bases that plan queries across knowledge sources (agentic retrieval). Before the rename, Foundry IQ meant only the knowledge layer. Expect both names in proposals for some time.

Microsoft now groups context sources under **Microsoft IQ**: Work IQ (Microsoft 365 signals and content), Fabric IQ (business entities and semantic models over OneLake), Foundry IQ (enterprise knowledge retrieval) and Web IQ (web grounding). Treat them as branding for where grounding data comes from. The architectural questions remain: who owns the index, how permissions are trimmed, and where data is processed. See [RAG and knowledge retrieval](#/ai-rag).

### Governance: Foundry governance, Agent 365 and Entra Agent ID

- **Microsoft Foundry governance** (previously Foundry Control Plane) is the Manage area of the Foundry portal: agent inventory, Azure Policy for model deployments and tools, quota, cost and guardrails. Several areas were still in preview at the time of writing.
- **Microsoft Agent 365** is the tenant-level agent registry, observability and policy product in the Microsoft 365 admin center. It covers agents from Microsoft and third-party platforms and brings in risk signals from Microsoft Defender, Entra and Purview. It is GA for commercial tenants and licensed per user.
- **Microsoft Entra Agent ID** gives each agent an identity. Copilot Studio and Foundry hosted agents create one automatically.

Reach for these when the review question is "how many agents do we have, who owns them and what can they access". See [Identity with Microsoft Entra](#/identity) and [AI workload architecture](#/ai-architecture).

## Foundry Local and edge options

- **Foundry Local** runs models on the device with an OpenAI-compatible API, on Windows, macOS and Linux, selecting CPU, GPU or neural processing unit (NPU) execution automatically. It is single-user by design. Microsoft says it is not a server inference stack.
- **Microsoft Foundry on Windows** bundles Foundry Local, Windows ML and the Windows AI APIs. Most Windows AI APIs need a Copilot+ PC. The built-in Phi Silica model is being replaced by a model named Aion Instruct in early 2027.
- **Foundry Local on Azure Local** is a separate product: an Azure Arc extension that serves models on customer-owned Arc-enabled Kubernetes, including disconnected sites. Parts of it are in preview.

**Best fit:** offline or low-latency scenarios, data that must not leave the device, or cost avoidance for high-volume simple tasks.

**Avoid when:** you need frontier-model quality, central guardrails or a shared multi-user endpoint.

## Azure Machine Learning

Azure Machine Learning remains the platform for the custom ML lifecycle: data preparation, automated ML for tabular data, distributed training, model registry, managed online and batch endpoints, and MLOps. The Azure Architecture Center states it is not the primary platform for generative AI development, and that Foundry does not offer broad training compute or automated ML.

**Best fit:** forecasting, scoring, anomaly detection, recommendation, computer vision models you train yourself, and any workload with a real training pipeline.

**Avoid when:** the task is language understanding or generation that a foundation model already does. Do not train a classifier for a problem a small language model solves with a prompt.

**Gotchas:** SDK v1 and CLI v1 are out of support (June 30, 2026 and September 30, 2025). Prompt flow retires April 20, 2027. If data and data scientists already live in Microsoft Fabric, the Cloud Adoption Framework points to Fabric for training instead.

## Microsoft Copilot Studio

A low-code studio for agents and workflows that run in Power Platform environments. Agents now run on one of several harnesses: a standard harness for topic-based and rule-based agents and agent flows, a newer reasoning-oriented harness for long-running work (described as a production-ready preview at the time of writing), and a customer conversation harness for contact-center voice and chat (preview). It supports connectors, Model Context Protocol (MCP) tools, Agent2Agent (A2A) connections to other agents including Foundry agents, and computer use.

**Best fit:** internal or customer-facing agents over business systems that already have Power Platform connectors, built by makers with IT guardrails.

**Avoid when:** you need a specific model version, deterministic evaluation gates in a release pipeline, private network paths to every dependency, or custom orchestration code.

**Cost model:** Copilot Credits, bought as pay-as-you-go, prepaid packs or a pre-purchase plan. Consumption depends on the harness and on what the agent does.

**Gotchas:** data is stored in the environment's Dataverse region, but models marked cross-geo can process outside it unless an admin setting blocks that. Bringing your own Foundry model is limited to specific tools. Governance sits in the Power Platform admin center (environments, data loss prevention policies), which is a different team from Azure in most organizations.

## Microsoft 365 Copilot and its extensibility

The licensed assistant is still sold as Microsoft 365 Copilot, while the app is now branded Microsoft Copilot, with Basic and Premium tiers and usage-billed agentic features. For architects the extensibility model matters more than the license names:

| Option | What you build | Who runs the model and orchestration | Choose when |
| --- | --- | --- | --- |
| Declarative agent | Instructions, knowledge and actions packaged for Copilot | Microsoft 365 Copilot | Users stay in Copilot, and Copilot's orchestrator, models and compliance are acceptable |
| Copilot connector | A feed of external content into Microsoft Graph (synced) or a real-time federated source | Microsoft 365 Copilot | Content from other systems should be findable in Copilot with permissions preserved |
| Custom engine agent | Your own agent surfaced in Copilot or Teams, built with Copilot Studio, the Microsoft 365 Agents SDK or Foundry | You | You need your own model, custom orchestration, proactive behavior or channels outside Microsoft 365 |
| Copilot APIs and Work IQ API | Calls from your app into Microsoft 365 retrieval and chat | Shared | Your application needs work-data grounding without rebuilding permission trimming |

> [!TRADEOFF]
> A declarative agent inherits Microsoft 365 security, compliance and hosting, and gives up control of the model, orchestration and release testing. A custom engine agent reverses that: you own hosting, compliance, evaluation and cost.

## Microsoft Fabric AI features

- **Fabric data agent:** natural-language questions over lakehouses, warehouses, semantic models and other Fabric sources. It is read-only and aimed at structured data. It can be published to Microsoft 365 Copilot and connected to Foundry agents and Copilot Studio. The integration method with Foundry changed in late 2026, so verify the current connector.
- **AI functions:** summarize, classify, extract and translate inside notebooks, SQL and dataflows, billed as Fabric capacity consumption.
- **Copilot in Fabric:** authoring help across Fabric workloads.

All need paid Fabric capacity. Check the tenant settings for cross-geography processing before you approve use with regulated data. See [Analytics platforms](#/analytics).

## Microsoft Agent Framework, Semantic Kernel and AutoGen

Microsoft Agent Framework is the successor to both Semantic Kernel and AutoGen. Microsoft announced version 1.0 for .NET and Python in April 2026. Go support is in preview and some integration packages are still prerelease. It provides agents, graph-based workflows with checkpointing and human-in-the-loop, and MCP and A2A support.

- **Semantic Kernel:** still receives critical fixes. Microsoft's announced position is that most new features go to Agent Framework. Existing Semantic Kernel code is not an emergency, but new projects should start on Agent Framework.
- **AutoGen:** the project states it is in maintenance mode with no new features or fixes. Treat AutoGen in a new proposal as technical debt on day one.

Frameworks from outside Microsoft, such as LangGraph, are supported in Foundry hosted agents. The framework choice is rarely the risk. Missing evaluation, tracing and identity design usually is.

## Azure AI infrastructure

Use infrastructure only when a managed model endpoint cannot meet the requirement. The Cloud Adoption Framework says Azure infrastructure should not be the default approach for AI adoption.

| Option | What it gives you | Watch for |
| --- | --- | --- |
| GPU VMs | NC family for training and inference (for example NVIDIA H100 and A100 based sizes, T4 for light inference), ND family for large-scale training and inference (H100, H200, AMD MI300X and newer NVIDIA Blackwell based sizes), NV family for visualization | Quota and regional capacity are the real constraints. Older series retire regularly (NCv3 retired September 30, 2025) |
| AKS with GPU node pools | AKS-managed GPU node pools install drivers and device plugins. The AI toolchain operator add-on (KAITO) provisions GPU nodes and serves open models with OpenAI-compatible APIs | You own cluster operations, upgrades and GPU utilization. See [Containers](#/containers) |
| Azure Container Apps serverless GPUs | Scale-to-zero GPU containers with per-second billing on NVIDIA T4 and A100 | One GPU per replica, limited regions, cold starts for large images |
| Foundry managed compute | Open models from the catalog (for example the Hugging Face collection and NVIDIA NIM) on dedicated GPUs with a managed endpoint | No built-in content filtering. Billed per hour whether used or not |

{{tree:ai-hosting-compute}}

## Build or buy: the spectrum

| Approach | Examples | Control over model and logic | Time to value | Cost model | Skills needed | Governance plane | Data boundary |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Adopt a SaaS copilot | Microsoft 365 Copilot, role-based and in-product copilots | None | Days to weeks, mostly change management | Per-user license, some usage-billed features | Administration, adoption | Microsoft 365 admin center, Purview | Microsoft 365 service boundary, existing permissions apply |
| Extend a copilot | Declarative agents, Copilot connectors | Instructions, knowledge and actions only | Weeks | License plus metered usage for some scenarios | Low-code or light pro-code | Microsoft 365 admin center, Agent 365 | Same as Microsoft 365, plus whatever the connectors expose |
| Build low-code | Copilot Studio agents and flows | Limited model choice, configurable orchestration | Weeks | Copilot Credits by consumption | Makers, Power Platform administration | Power Platform admin center, Agent 365 | Environment region, with cross-geo model processing unless blocked |
| Build pro-code on PaaS | Foundry Models, Foundry Agent Service, Foundry IQ, your app on App Service or Container Apps | Full control of model, prompts, retrieval, evaluation and network | Months to production | Tokens or provisioned capacity, plus search, compute and storage | Software engineers, platform and security engineers, evaluation skills | Azure Policy, Foundry governance, Defender, Purview | You choose region and deployment type per model |
| Bring your own model on IaaS | Open or custom models on GPU VMs, AKS or Container Apps | Total, including weights and runtime | Months, plus capacity lead time | GPU hours whether used or idle | ML engineers, GPU operations | Your own controls on Azure infrastructure | Entirely where you place it |

> [!TIP]
> Field experience: most enterprises end up with at least three of these rows in use at once. The useful decision is per use case, and the useful standard is a short list of approved patterns for each row with a clear rule for when a team may move one row to the right.

{{tree:ai-build-approach}}

## Generative AI, classic ML or no AI

A large share of "AI" proposals do not need a language model. Check this before reviewing anything else.

| The need | Usually the right tool | Why |
| --- | --- | --- |
| Deterministic decision with known rules (eligibility, routing, validation) | Rules in code, a rules engine or a workflow | Testable, explainable, cheap, no model drift |
| Find a document or record | Search with good metadata and filters | Retrieval alone often answers the question. Add generation only if synthesis is needed |
| Aggregates, trends, "how many" | Analytics and reporting, possibly with natural language over a semantic model | Language models are unreliable at arithmetic over raw rows |
| Predict a number or class from structured history | Classic ML on Azure Machine Learning or Fabric | Lower cost per prediction, measurable accuracy, no hallucination |
| Extract fields from a known document type, transcribe, translate | A prebuilt Foundry Tool | Purpose-built models with confidence scores |
| Understand, summarize, draft or converse over unstructured content | Generative AI with grounding | This is what language models are for |
| Multi-step tasks across tools with judgment at each step | Agents | Only when a fixed workflow cannot express the task |

> [!WARNING]
> Agents add nondeterminism, cost per step and a wider attack surface. The Well-Architected guidance says to use orchestrators or agents only when needed. If the steps are known in advance, a workflow that calls a model at specific points is easier to test and operate.

## Well-Architected design areas for AI workloads

The Azure Well-Architected Framework has a dedicated AI workload section. Use its design areas as the checklist structure for a review. General pillar guidance is in [Well-Architected Framework](#/waf-overview).

| Design area | What the guidance asks for |
| --- | --- |
| Design methodology and principles | Treat the workload as experimental and nondeterministic. Design for explainability, model decay and change. Prefer PaaS to self-hosting, authenticate every inferencing endpoint, shut down idle GPU capacity |
| Application design | Thin clients, with separate layers for intelligence, grounding and tools. A gateway in front of models for authentication, quotas, safety and routing. Plan for model deprecation. Use agents only when needed |
| Application platform | Prefer managed services. Co-locate components in a region. Benchmark compute before choosing sizes. Choose hosting separately for online and batch inference |
| Training data design | Match sources to requirements, explore data early, segment pipelines by sensitivity, monitor drift and define retraining triggers |
| Grounding data design | Keep grounding data in an external index designed for relevance. Deploy index changes side by side. Measure freshness against a target |
| Data platform | Check whether existing stores already support vector search. Require versioning, governance, hybrid search and security trimming |
| Operations, MLOps and GenAIOps | One lifecycle across data, model and application changes. Automated pipelines, progressive exposure (blue-green or canary), monitoring of quality as well as health |
| Testing and evaluation | Separate evaluation from testing. Golden datasets, quality metrics such as groundedness as release gates, tests for tool-call accuracy, jailbreak resistance and the grounding pipeline |
| Responsible AI | Documented policies with sign-off, minimal user data, content safety on inputs and outputs, and for agents: auditability, circuit breakers and a human escape hatch |
| Personas | Define who does what (data, model, application, operations roles) to drive role-based access and reveal skill gaps. Give agents just-in-time permissions tied to a responsible human |

## From proof of concept to production

A typical lifecycle and the points where projects stall. The stall points are field experience, not Microsoft guidance.

| Stage | What should exist at the end | Where projects stall |
| --- | --- | --- |
| Use case selection | A named user, a task, a measurable outcome and a baseline | The goal is "use AI", so nothing can be measured |
| Proof of concept | Evidence that a model can do the task on real samples | Demo data is clean and public. Real data is neither |
| Evaluation baseline | A golden dataset, metrics and a pass threshold | Skipped, so every later change is judged by opinion |
| Pilot | Real users, tracing, feedback capture, cost per interaction measured | Identity and permission trimming were deferred, so the pilot cannot touch real data |
| Production readiness | Network isolation, managed identities, guardrails, quota and capacity plan, fallback, runbooks | Quota or provisioned capacity is requested the week before launch |
| Operate | Monitoring of quality, safety and cost. A model upgrade process with regression evaluation | The model version retires and nobody owns the migration |
| Scale out | Shared platform components: gateway, landing zone pattern, evaluation tooling | Every team rebuilt its own stack and none are consistent |

The production architecture for these stages is covered in [AI workload architecture](#/ai-architecture).

## Common mistakes

- Choosing the build layer by team preference. A pro-code team builds on Foundry what a declarative agent would deliver in two weeks, or a maker team pushes Copilot Studio past its control limits.
- Treating a rename as a migration, or the reverse. Azure OpenAI to Foundry Models is a rename. Assistants API to Responses API is a real migration with a retirement date already passed.
- Designing on retired or retiring pieces: prompt flow, AutoGen, hub-based projects for new work, LUIS, the Bing Search APIs.
- Assuming preview features are production-ready because they appear in the portal.
- No owner for model lifecycle. GA model versions have a published retirement date from launch.
- Using an agent where a single model call or a fixed workflow would do.
- Forgetting that Copilot Studio, Microsoft 365 Copilot, Fabric and Azure are governed in four different admin planes by four different teams.
- Counting only token cost. Search, evaluation runs, logging, GPU idle time and people usually exceed it.

> [!REVIEW]
> Questions to ask about any AI proposal:
> - **Use case and success measure:** who is the user, what task changes, what is the baseline, and what number says it worked?
> - **Does it need generative AI?** Would rules, search, analytics, classic ML or a prebuilt Foundry Tool do the job?
> - **Build layer:** why this layer and not the one to its left? What control requirement forces it?
> - **Data and grounding:** which sources, who owns them, how fresh must they be, and how are they classified?
> - **Model choice:** which model class, sold by whom, in which deployment type and region, and what is the fallback?
> - **Evaluation plan:** is there a golden dataset, defined metrics and a release gate? Who reviews failures?
> - **Safety:** which guardrails apply to inputs, outputs and tool calls? How is prompt injection through retrieved content handled?
> - **Identity and access trimming:** does the solution act as the user or as itself? How are source permissions enforced at retrieval time?
> - **Capacity and cost per interaction:** what is the expected token volume, the quota or provisioned capacity plan, and the cost per completed task?
> - **Fallback:** what happens when the model is throttled, slow, wrong or retired?
> - **Human oversight:** which actions need approval, and how does a user escalate to a person?
> - **Operations:** who owns prompts, model upgrades, index refresh and incident response after launch?
> - **Status:** is every dependency GA? What is the plan for each preview feature?

More decision support: [Choose a model class](#/tree/ai-model-selection), [Choose a deployment type](#/tree/ai-deployment-type), [Choose a customization approach](#/tree/ai-customization) and [all decision trees](#/trees).

## Sources

- [Get started with AI architecture design](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/ai-get-started)
- [AI workloads on Azure (Well-Architected Framework)](https://learn.microsoft.com/en-us/azure/well-architected/ai/)
- [AI adoption (Cloud Adoption Framework)](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ai/strategy)
- [Microsoft AI and machine learning products](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/data-science-and-machine-learning)
- [What is Microsoft Foundry?](https://learn.microsoft.com/en-us/azure/foundry/what-is-foundry)
- [Navigate from classic to the new Foundry experience](https://learn.microsoft.com/en-us/azure/foundry/how-to/navigate-from-classic)
- [Microsoft Foundry architecture](https://learn.microsoft.com/en-us/azure/foundry/concepts/architecture)
- [Foundry general availability overview](https://learn.microsoft.com/en-us/azure/foundry/concepts/general-availability)
- [Microsoft Foundry Models overview](https://learn.microsoft.com/en-us/azure/foundry/concepts/foundry-models-overview)
- [Foundry Agent Service overview](https://learn.microsoft.com/en-us/azure/foundry/agents/overview)
- [What are hosted agents?](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/hosted-agents)
- [What are Foundry Tools?](https://learn.microsoft.com/en-us/azure/ai-services/what-are-ai-services)
- [Choose between Content Understanding and Document Intelligence](https://learn.microsoft.com/en-us/azure/ai-services/content-understanding/choosing-right-ai-tool)
- [What is Foundry IQ?](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/what-is-foundry-iq)
- [What's new in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/whats-new)
- [Microsoft IQ](https://learn.microsoft.com/en-us/microsoft-iq/)
- [Microsoft Foundry governance](https://learn.microsoft.com/en-us/azure/foundry/control-plane/overview)
- [Overview of Microsoft Agent 365](https://learn.microsoft.com/en-us/microsoft-agent-365/overview)
- [What is Microsoft Entra Agent ID?](https://learn.microsoft.com/en-us/entra/agent-id/what-is-microsoft-entra-agent-id)
- [What is Foundry Local?](https://learn.microsoft.com/en-us/azure/foundry-local/what-is-foundry-local)
- [AI on Windows overview](https://learn.microsoft.com/en-us/windows/ai/overview)
- [What is Azure Machine Learning?](https://learn.microsoft.com/en-us/azure/machine-learning/overview-what-is-azure-machine-learning)
- [What is Microsoft Copilot Studio?](https://learn.microsoft.com/en-us/microsoft-copilot-studio/fundamentals-what-is-copilot-studio)
- [Copilot Studio billing and licensing](https://learn.microsoft.com/en-us/microsoft-copilot-studio/billing-licensing)
- [Microsoft 365 Copilot extensibility overview](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/overview)
- [Custom engine agents overview](https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/overview-custom-engine-agent)
- [Fabric data agent concepts](https://learn.microsoft.com/en-us/fabric/data-science/concept-data-agent)
- [Fabric AI functions overview](https://learn.microsoft.com/en-us/fabric/data-science/ai-functions/overview)
- [Microsoft Agent Framework overview](https://learn.microsoft.com/en-us/agent-framework/overview/)
- [Azure VM sizes overview](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/overview)
- [Use GPUs on Azure Kubernetes Service](https://learn.microsoft.com/en-us/azure/aks/use-nvidia-gpu)
- [AI toolchain operator add-on for AKS](https://learn.microsoft.com/en-us/azure/aks/ai-toolchain-operator)
- [Serverless GPUs in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/gpu-serverless-overview)
