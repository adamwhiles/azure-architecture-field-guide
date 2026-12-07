# Models, deployment types and capacity

This page helps you choose a model class, decide who you buy it from, pick a deployment type that meets data-processing and latency requirements, and plan capacity, lifecycle and cost. It covers Foundry Models, the model catalog and inference service of Microsoft Foundry.

> [!CHANGED]
> Azure OpenAI Service is now **Azure OpenAI in Foundry Models**, and the documentation moved under Microsoft Foundry. The old two-way choice (Standard or Provisioned) is now a matrix of processing scope (Global, Data Zone, regional) by billing mode (pay-per-token, provisioned, batch), plus request-level priority and flex tiers. Model versions change monthly. Treat every model name on this page as an example and check the [live list of Foundry Models sold by Azure](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure).

## Two commercial categories

The catalog lists more than 10,000 models. The first review question is which commercial category a model belongs to, because support, terms, data handling and available deployment types all follow from it.

| | Foundry Models sold by Azure | Foundry Models from partners and community |
| --- | --- | --- |
| Who hosts and operates | Microsoft, in Azure | Microsoft for most serverless offers. The provider for some (for example one hosting version of Claude). You for managed compute |
| Terms | Microsoft Product Terms | Provider terms. Non-Microsoft Products under the Product Terms |
| Billing | Azure meters | Azure Marketplace for serverless offers. GPU hours for managed compute |
| Support and SLA | Microsoft support, Azure SLAs | Provider-defined, varies |
| Includes | All Azure OpenAI models, plus selected models from Black Forest Labs, Cohere, DeepSeek, Meta, Microsoft, Mistral AI, Moonshot AI and SpaceXAI (Grok) | Anthropic Claude, further Cohere, Meta, Mistral and Microsoft Phi models, the Hugging Face collection, NVIDIA NIM and others |
| Deployment types | Full matrix for Azure OpenAI models. Fewer types for other providers | Mostly Global Standard, some Data Zone Standard (US) |
| Provisioned throughput | Azure OpenAI models and a few others | Not documented for Claude at the time of writing |
| Procurement limits | Standard Azure subscription | Marketplace eligibility by billing country and subscription type. Cloud Solution Provider subscriptions cannot buy third-party model offers |

> [!WARNING]
> "Available in Foundry" does not mean "covered by the same commitments as Azure OpenAI". Always ask which category the model is in and read that model's data, privacy and security page.

## Model families at a glance

Summarized by family. Versions and variants change monthly.

| Need | Families offered at the time of writing | Notes |
| --- | --- | --- |
| Frontier reasoning and agents | OpenAI GPT-6 series (6, 6.1, 6.2, with named variants) and the GPT-5 series up to 5.6, o-series reasoning models, Anthropic Claude Opus and Sonnet, SpaceXAI Grok, DeepSeek V4, Moonshot AI Kimi, Microsoft MAI-Thinking (preview) | Recent GPT families list context windows of about one million tokens, shared between input and output. Reasoning effort is a request parameter on current OpenAI models, so one model covers fast and deep modes |
| General-purpose mid tier | GPT-5 series base models, GPT-4.1, Claude Sonnet, Mistral Large and Medium, Llama, Cohere Command | The default for chat, retrieval-augmented generation (RAG) and drafting |
| Small and fast | mini and nano variants of GPT-5.x and GPT-4.1, Claude Haiku, Mistral Small and Ministral | Classification, routing, extraction at volume |
| Small language models (SLMs) | Microsoft Phi-4 family, small Llama models, gpt-oss-20b | Run on managed compute, on your own GPUs or on device with Foundry Local |
| Code | Codex variants in the GPT-5.x series, codex-mini, Grok code model, Mistral Codestral, Kimi code variant | Check which API surface the variant supports. Several are Responses API only |
| Open-weight models | OpenAI gpt-oss, Meta Llama, DeepSeek, the Hugging Face collection, NVIDIA NIM, open models through Fireworks on Foundry | Serverless for some, managed compute for the long tail |
| Embeddings | OpenAI text-embedding-3-large and text-embedding-3-small (text-embedding-ada-002 is the older generation), Cohere Embed (multimodal) | You cannot upgrade in place between embedding models. Changing model means re-embedding the whole corpus |
| Reranking and document parsing | Cohere Rerank, Mistral Document AI and OCR | Often used inside a retrieval pipeline. See [RAG and knowledge retrieval](#/ai-rag) |
| Image generation | OpenAI gpt-image series, Black Forest Labs FLUX, Microsoft MAI-Image (preview) | Usually Global or Data Zone deployment only |
| Video generation | OpenAI Sora 2 (preview) | |
| Audio and realtime | gpt-realtime family (speech in, speech out), gpt-audio, transcription models (Whisper, gpt-transcribe, GPT-4o transcribe variants), text to speech | Some realtime models bill by duration, others by token. Voice Live in Azure Speech is the managed alternative |
| Specialized | Microsoft-Decision (calibrated scoring), healthcare and industry models | |

Claude in Foundry has its own shape: it is sold by Anthropic through Azure Marketplace, exposed through the Anthropic Messages API, and comes in two hosting versions (see data privacy below). Opus, Sonnet and Haiku families are GA. Other Claude families were in preview or gated preview at the time of writing.

## How to choose a model

Pick the cheapest model that passes your evaluation, not the most capable model you can get quota for. The Azure Architecture Center lists the criteria: task fit, cost, context window, security and compliance, region availability, deployment strategy, domain specificity, performance and tunability.

| Criterion | What to check | Typical consequence |
| --- | --- | --- |
| Capability against the task | Pass rate on your own evaluation set | Sets the minimum model class |
| Latency | Time to first token and tokens per second at your prompt size. Reasoning models add thinking time | Interactive use often rules out high reasoning effort |
| Cost | Input, output and reasoning tokens per completed task, not per call | Agents multiply calls. A cheaper model that needs retries may cost more |
| Reasoning or general | Multi-step planning, math, code and long agent runs benefit from reasoning. Lookup, summarizing and drafting rarely do | Use reasoning effort as a dial before changing model |
| Small model fit | Narrow, repetitive tasks with clear instructions | A mini or nano model, or a fine-tuned small model, at a fraction of the cost |
| Multimodal needs | Image, audio or document input, image or speech output | Narrows the family and often the deployment type |
| Context window | Largest realistic prompt including retrieved content, history and tool results | Large windows cost more per call and can raise the price tier for long-context requests on some models |
| Tool calling quality | Accuracy of tool selection and arguments in your agent tests. Parallel tool calls. Which API supports tools for that model | Some models support tools only through the Responses API |
| Structured outputs | Whether the model guarantees schema-conformant JSON | Needed for extraction and for integration without brittle parsing |
| Regional availability | The model, version and deployment type in your region or data zone | Regional deployment types receive new models last and sometimes never |
| Lifecycle | Retirement date of the version, set at launch | A model near retirement is a migration project you are signing up for |
| Commercial category | Sold by Azure or partner | Terms, data handling, filtering and support |

### Model router

Model router is a deployable model, trained by Microsoft, that judges each request and sends it to a model from a pool. The current version is GA. It routes across models from several providers, supports Balanced, Quality and Cost modes, and lets you restrict the pool to a subset.

**Best fit:** mixed traffic where request difficulty varies and you want cost savings without building your own classifier.

**Avoid when:** you need reproducible behavior for evaluation and audit, a guaranteed context window, or strict data-zone routing to every model. The effective context window is the smallest in the pool, a Data Zone Standard router does not route to Claude, and several features (automatic selection, session affinity, use of your own provisioned deployments) were in preview.

**Cost model:** a routing fee on input tokens plus the selected model's rates.

> [!TRADEOFF]
> A router lowers average cost and removes a design decision, but the answering model changes per request and as Microsoft adds and removes models from the pool. The Architecture Center advises against opaque routing unless you have observability and traceability. Log which model answered every request.

### Benchmarks, leaderboards and your own data

Foundry has model leaderboards (preview) for quality, safety, cost and performance, plus scenario leaderboards. Use them to shortlist. The documentation itself says leaderboards use public datasets and that you should evaluate on your own data. A golden dataset and a pass threshold are the real selection tool. See [AI workload architecture](#/ai-architecture) for evaluation in the delivery pipeline.

{{tree:ai-model-selection}}

## Three ways to run a model

| | Serverless API deployment (Foundry resource) | Managed compute | Self-hosted on your GPUs |
| --- | --- | --- | --- |
| What you get | An API to a model Microsoft hosts | Model weights on dedicated GPUs with a managed endpoint | A model server you run on VMs, AKS or Container Apps |
| Models | Models sold by Azure and partner serverless offers | Open and community models: Hugging Face collection, NVIDIA NIM, industry models | Anything you can license and load |
| Billing | Per token, or provisioned throughput units | Per hour, used or idle. The newer Foundry-project offer bills per accelerator, the older hub-based offer bills VM core hours | GPU VM hours plus your operations |
| Quota | Tokens per minute or provisioned units | GPU quota (newer offer) or VM family quota (hub-based offer) | VM family quota and regional capacity |
| Content filtering | Built in for most models | Not built in. Call Azure AI Content Safety yourself | Yours to build |
| Operations | None | Scaling and model choice, not the platform | Everything: drivers, serving stack, patching, scaling |
| Best fit | Default for almost every workload | A specific open model, isolation of weights, or a fine-tuned open model | Hard control or sovereignty requirements, custom runtimes, or very high steady volume with ML operations skills |

Managed compute now exists in two forms: the original one in hub-based projects (classic portal) and a newer one on Foundry projects sized in model instances. Documentation on the status of the newer form was inconsistent at the time of writing, so verify before you depend on it. **Instant access (preview)** lets you call some models by name without creating a deployment, in a single region. It is a prototyping convenience.

## Deployment types

Deployment types apply to serverless API deployments. Two choices combine: **where inference is processed** (Global, Data Zone, or a single Azure geography) and **how you pay** (per token, provisioned, or batch). Data stored at rest stays in the Azure geography of the Foundry resource for every type. Only the processing location changes.

### At a glance

| Deployment type | SKU name | Inference processed in | Billing | Latency behavior | Quota unit | Best for |
| --- | --- | --- | --- | --- | --- | --- |
| Global Standard | `GlobalStandard` | Any Azure region where the model is deployed | Per token | Variable. More variance at high sustained volume | Tokens per minute (TPM) | The default. Newest models, highest quota |
| Data Zone Standard | `DataZoneStandard` | Within the Microsoft-defined data zone (US, EU, and Asia Pacific where offered) | Per token | Variable | TPM | Zone-level processing boundary with good quota |
| Standard (regional) | `Standard` | Within the Azure geography of the resource | Per token | Variable. Capacity per region is limited | TPM | Geography-bound processing at low to medium volume |
| Global Provisioned | `GlobalProvisionedManaged` | Any Azure region | Provisioned throughput units (PTUs) per hour, or reservation | Consistent, with a per-model latency target | PTU | Predictable high volume with no processing constraint |
| Data Zone Provisioned | `DataZoneProvisionedManaged` | Within the data zone | PTUs per hour, or reservation | Consistent, with a per-model latency target | PTU | Zone boundary plus predictable throughput |
| Regional Provisioned | `ProvisionedManaged` | Within the Azure geography | PTUs per hour, or reservation | Consistent, with a per-model latency target | PTU | Geography boundary plus predictable throughput |
| Global Batch | `GlobalBatch` | Any Azure region | Per token at a 50% discount to Global Standard | Asynchronous, 24-hour target | Enqueued tokens | Large offline jobs |
| Data Zone Batch | `DataZoneBatch` | Within the data zone | Per token at the batch discount | Asynchronous, 24-hour target | Enqueued tokens | Large offline jobs with a zone boundary |
| Developer | `DeveloperTier` | Any Azure region | Per token, no hosting fee | No commitment | TPM | Evaluating a fine-tuned model only |

Request-level tiers on standard deployments:

| Tier | Where it works | What it changes |
| --- | --- | --- |
| Priority processing | Global Standard and Data Zone Standard (US only at the time of writing) | Higher per-token rate in return for a per-model latency target, with no commitment |
| Flex processing (preview) | Global Standard, selected models | 50% discount for slower, pre-emptible processing that can be rejected when capacity is short |

On SLAs: Learn states that provisioned types provide guaranteed throughput and lower latency variance, that standard types are best effort for latency, and that Developer has no SLA. The availability SLA percentage lives in the Microsoft SLA for Online Services document, not on Learn. Do not quote a number in a design without reading that document.

New models arrive in a fixed order: Global Standard first, then Global Provisioned, then Data Zone types, then regional types last, with no guaranteed date for regional. Not every model reaches every type.

### Global Standard

- **Data processing:** prompts and responses may be processed in any geography where the model is deployed. Data at rest stays in the resource's geography.
- **Billing:** per token.
- **Latency:** best effort. Above a per-model usage threshold, latency variance increases. No latency commitment.
- **Quota:** the highest default TPM. Quota is moving to a single pool per model and version across all regions in a subscription.
- **Best fit:** the starting point Microsoft recommends for most workloads: prototypes, variable traffic, and production where global processing is acceptable.
- **Avoid when:** a contract, regulator or policy limits where inference may be processed, or you need consistent latency at high volume.
- **Gotchas:** if the region of the resource has an interruption, traffic routed through it is affected. Global routing is not a disaster recovery design. Use Azure Policy to block this SKU where it is not allowed.

### Data Zone Standard

- **Data processing:** only within the data zone. The US zone covers US regions. The EU zone follows the EU Data Boundary, which can include European Free Trade Association countries. An Asia Pacific zone is documented for some models. Microsoft can add regions to a zone without notice.
- **Billing:** per token. Learn states Global Standard has the lowest price, so expect a different rate. Check the pricing page.
- **Latency:** best effort, like Global Standard.
- **Quota:** higher defaults than regional Standard. One pool per data zone.
- **Best fit:** "must stay in the EU" or "must stay in the US" requirements with elastic traffic.
- **Avoid when:** the requirement names a single country, or the model is not offered in your zone.
- **Gotchas:** same dependency on the resource's region as Global Standard. Priority processing was US zone only at the time of writing.

### Standard (regional)

- **Data processing:** within the Azure geography of the resource. Microsoft states processing may move between regions within that geography for operational reasons.
- **Billing:** per token.
- **Latency:** best effort, and regional capacity is the tightest.
- **Quota:** TPM per subscription, region and model, with the lowest defaults.
- **Best fit:** a geography-level processing requirement at low to medium, bursty volume.
- **Avoid when:** you need the newest models, high throughput, or any model family that ships only as Global or Data Zone (many image, audio and video models).
- **Gotchas:** regional standard offers retire earlier than other types for some models. Check the retirement schedule per SKU.

### Global Provisioned, Data Zone Provisioned and Regional Provisioned

The three provisioned types share behavior and differ only in processing scope, which matches the corresponding standard type.

- **Data processing:** global, data zone or Azure geography, as above.
- **Billing:** per PTU per hour whether or not you send traffic, or an Azure reservation for one month or one year at a discount. Deployments cannot be paused.
- **Latency:** dedicated capacity with a per-model latency target, defined at a stated utilization level. Learn describes this as a latency SLA for provisioned deployments. At full utilization the service returns HTTP 429 immediately instead of queuing, so accepted requests keep predictable latency.
- **Quota:** PTU quota per subscription, per region and per deployment type. PTU quota is model-independent. Quota does not guarantee capacity.
- **Best fit:** production workloads with predictable volume and a latency requirement: user-facing chat, agents with many sequential calls, contact-center voice.
- **Avoid when:** traffic is spiky or small, you are still changing models and prompts weekly, or you cannot commit budget.
- **Gotchas:** minimum deployment sizes and increments vary by model and are generally larger for Regional than for Global and Data Zone. Provisioned deployments are not auto-upgraded when a model retires. Non-OpenAI models have limited provisioned support and no Regional Provisioned.
- **Pairing:** enable spillover to a standard deployment of the same model and version in the same resource. Choose the standard type with the same processing scope (Global with Global, Data Zone with Data Zone, regional with regional) so overflow does not widen the data boundary.

### Global Batch and Data Zone Batch

- **Data processing:** global, or within the data zone for Data Zone Batch. Input and output files are stored at rest in the resource's geography, or in your own Blob Storage.
- **Billing:** per token at 50% less than Global Standard, as documented.
- **Latency:** asynchronous. The target is 24 hours and completion within that time is not guaranteed. No real-time SLA.
- **Quota:** a separate enqueued-token quota per model, so batch work does not consume online quota.
- **Best fit:** bulk summarization, classification, extraction, evaluation runs and backfills.
- **Avoid when:** anything waits on the answer, or the job needs a model outside Azure OpenAI. Batch was not available for other providers' models at the time of writing.
- **Gotchas:** there is no regional batch type. One deployment per input file. Build for partial completion and resubmission.

### Priority processing and flex processing

**Priority processing** is a service tier you turn on at the deployment or per request. You pay a higher per-token rate and get a per-model latency target, expressed as a share of requests above a tokens-per-second threshold. It uses the same quota as standard processing. The service can downgrade requests to standard processing, at standard rates, when you ramp too fast (documented as more than a 50% increase in tokens per minute within 15 minutes), at peak demand, or for very long prompts on some models. The response tells you which tier served it.

- **Best fit:** latency-sensitive production traffic that is too variable or too small for PTUs, or as a step before committing to PTUs.
- **Avoid when:** you need guaranteed capacity. It is a target with a downgrade path, and the page does not describe service credits.

**Flex processing (preview)** is the opposite trade: a 50% discount for synchronous calls that can be slow, time out or be rejected with HTTP 429 when capacity is short. There is no automatic fallback to standard. Your code must retry with the default tier.

- **Best fit:** background enrichment and evaluation where batch file handling is inconvenient.
- **Avoid when:** a user is waiting, or you need a GA feature.

### Developer

For evaluating fine-tuned models only. Deployments live for 24 hours and are then deleted. No SLA and no data residency guarantee. Never route production traffic to it.

{{tree:ai-deployment-type}}

## Capacity: quota, PTUs and rate limits

### Quota for standard deployments

- **Unit and scope:** quota is assigned to the subscription per region, per model and per deployment type, in tokens per minute. It is not enforced at tenant level. Microsoft is moving to subscription-level pools: one pool per model and version across all regions for Global Standard, and one per data zone for Data Zone Standard. The Quota page in the Foundry portal shows which scope applies.
- **Requests per minute (RPM):** derived from TPM by a per-model ratio. A deployment can be throttled on either.
- **Enforcement window:** rate limits are evaluated over short windows, typically 1 or 10 seconds. A burst can be throttled even when the minute average is below the limit.
- **Token counting:** current documentation says rate-limit calculations use actual input and generated tokens. A high output limit no longer reserves tokens against TPM.
- **Quota tiers:** subscriptions sit in a free tier or one of six paid tiers. Quota rises automatically with usage unless you opt out. Some new model families need a quota request below the top tiers.
- **Usage tiers:** above a per-model monthly token threshold, latency variance on standard deployments increases. This is the signal to consider provisioned capacity.
- **Dynamic quota (preview):** lets a standard deployment opportunistically use spare capacity above its quota. It is documented only for the classic portal. Do not design capacity around it.

### Rate-limit behavior

A throttled request returns HTTP 429 with a `retry-after-ms` header. Every response carries `x-ratelimit` headers with remaining requests and tokens. A 429 can also mean service-side capacity pressure, not only your own limit. Microsoft's guidance: implement retry logic, avoid sharp changes in load, ramp up gradually, and move or increase quota.

> [!TIP]
> Decide in the design who handles a 429: the client with backoff, a gateway that fails over to another deployment or region, or spillover on a provisioned deployment. Retrying against the same exhausted deployment only helps for short bursts. The gateway pattern is covered in [AI workload architecture](#/ai-architecture) and the capacity pattern in [Choose a capacity and resilience pattern](#/tree/ai-capacity-resilience).

### Provisioned throughput units

- **What a PTU is:** a unit of dedicated model processing capacity. The same PTU quota can deploy any supported model, but the throughput per PTU differs by model.
- **Sizing:** driven by requests per minute, input tokens and output tokens per request, the model's output-to-input weighting (output tokens cost more capacity), and the cache hit rate. On models before the GPT-6 generation, cached input tokens do not consume PTU capacity. On newer models, cache reads and writes are counted at their own weights. Use the capacity calculator in the Foundry portal, then validate with a load test.
- **Utilization:** measured with a leaky-bucket algorithm and exposed as the Provisioned-managed utilization V2 metric. At 100% the deployment returns 429 with `retry-after-ms` and `retry-after` headers.
- **Quota and capacity are different:** quota is permission, capacity is hardware. A deployment fails if the region has no capacity, even with quota. Capacity released by deleting or shrinking a deployment may not come back.
- **Reservations:** a billing discount for a one-month or one-year commitment, bought per deployment type. Reservations do not reserve capacity. Microsoft's guidance is to create the deployment first, confirm capacity, then buy the reservation. PTUs deployed above the reservation bill at the hourly rate.
- **Spillover:** an optional setting that sends requests to a named standard deployment in the same resource when the provisioned deployment returns 429 or certain errors. Spilled requests bill at standard token rates and are flagged in response headers and metrics. It is supported for Azure OpenAI models that support provisioned throughput, and not for other providers' models at the time of writing.

### Capacity planning for launch

1. Measure real prompt and completion sizes in the pilot, including agent loops. Estimates from demos are usually low.
2. Model peak requests per minute, not daily averages.
3. Request standard quota increases and PTU quota weeks ahead. Approval can take days and depends on availability.
4. Deploy provisioned capacity before buying a reservation.
5. Cover the steady baseline with PTUs and peaks with standard through spillover or a gateway. Microsoft states this split without giving a percentage.
6. Load test for throttling behavior, not only latency.
7. Deploy the same model in a second region or deployment type as fallback and test the failover path.

## Model lifecycle

Model versions are not permanent. For GA models on the standard lifecycle, the retirement date is set at launch.

| Stage | Meaning |
| --- | --- |
| Preview | May change or be withdrawn. Not for production. At least 30 days' notice before retirement, and deployments can be force-upgraded |
| Generally available | Fixed weights and API |
| Legacy (optional) | A newer model exists. Plan migration |
| Deprecated | Existing customers keep access. Subscriptions that never deployed that version cannot start |
| Retired | Inference returns HTTP 410 |

Documented commitments at the time of writing:

- Standard GA lifecycle: deprecated for new customers 12 months after launch, retired at 18 months.
- GA models from Anthropic, DeepSeek, Fireworks and Mistral AI follow a 12-month lifecycle. Recent Grok models have a six-month minimum.
- The replacement model is named roughly 90 to 120 days before retirement, is available in Global Standard about 90 days before, and in provisioned regions about 30 days before.
- Retirement notices go to subscription owners at least 60 days ahead for GA models, by email and Azure Service Health. Service Health still files these under the service name Azure OpenAI Service.
- Retirement dates are not extendable.

**Upgrade policies.** Each standard deployment has a version upgrade option: upgrade when a new default version is set, upgrade only when the current version expires, or no automatic upgrade (the deployment stops working at retirement). Microsoft gives at least two weeks' notice before a new version becomes the default. Global Standard, Data Zone Standard and Standard deployments are auto-upgraded at retirement. **Provisioned deployments are never auto-upgraded.** You migrate them in place or side by side. Batch needs a new deployment and resubmission.

**Why this needs a process.** An auto-upgrade changes model behavior in production on Microsoft's schedule. A design is incomplete without:

- pinned versions in production and a named owner for model lifecycle
- alerts on Service Health and a periodic check of the Models API for retirement dates
- a regression evaluation suite that runs the golden dataset against the candidate model
- prompts and schemas kept in source control so they can be adapted and re-tested
- a staged rollout (side-by-side deployment, canary traffic through a gateway) and a rollback path
- budget and quota for running two models during migration

As a current example, GPT-4o versions retire in stages during 2027, GPT-5.1 is the named replacement for the earliest of them, and their regional standard deployments were retired earlier than their other deployment types. Check the retirement schedule for exact dates.

## Customization options

Work through these in order of cost and commitment. Details and trade-offs are in [RAG and knowledge retrieval](#/ai-rag) and the tree [Choose a customization approach](#/tree/ai-customization).

| Option | Use when | Cost and commitment |
| --- | --- | --- |
| Prompt engineering, examples, structured outputs | Always first | Token cost only |
| Retrieval-augmented generation | The model lacks your facts, or facts change | Index, retrieval and extra input tokens |
| Fine-tuning | The model lacks a behavior, style or narrow skill that prompting cannot reach, or you want a smaller model to match a larger one | Training cost, a hosting fee for the deployed model, and re-training when the base model retires |
| Distillation | A large model does the task well and volume justifies a cheaper student | Teacher-generated data, then fine-tuning |

Fine-tuning techniques offered in Foundry: supervised fine-tuning, preference fine-tuning (direct preference optimization), reinforcement fine-tuning, and distillation through teacher-generated data. Training runs in Standard (regional, with residency guarantees), Data Zone (US only), Global or Developer modes. Global and Developer training do not keep data and weights in region. Fine-tuned models deploy to Standard, Data Zone Standard (US), Global Standard, Regional Provisioned or Developer types. Only some model families can be fine-tuned, and fine-tuned models have separate training and deployment retirement dates. Microsoft's documentation notes that training does not replace retrieval for current information or application-level safety controls.

## Cost dimensions and levers

No prices here. See the pricing pages and [Cost levers by service](#/cost-by-service).

| Dimension | How it bills |
| --- | --- |
| Input tokens | Per token. Some models charge a higher category for long-context requests |
| Output tokens | Per token, at a multiple of the input rate. Reasoning tokens count as output |
| Cached input tokens | Discounted on standard deployments. Newer models can charge for cache writes |
| Batch | 50% below Global Standard as documented |
| Priority and flex | Premium rate and discounted rate on the same deployment |
| Provisioned | Per PTU-hour or reservation, independent of tokens |
| Fine-tuned models | Training (per token or per hour depending on technique) plus an hourly hosting fee plus tokens |
| Embeddings | Per input token. Re-embedding a corpus after a model change is a one-off cost to plan for |
| Model router | Routing fee plus the selected model's rates |
| Partner models | Provider-set rates through Marketplace |
| Managed compute and self-hosting | GPU hours, used or idle |

**PTU break-even.** Microsoft publishes no universal break-even utilization. Its sizing page shows one illustration where hourly PTU cost and pay-per-token cost are about equal at full utilization, and notes that lower utilization raises the effective cost per token. Reservations lower the break-even point. In practice, compute it for your own token mix: provisioned pays off when sustained utilization is high, and its other value is latency consistency, which has no per-token equivalent except priority processing.

**Levers, in rough order of effect:**

- Use a smaller model for routing, classification and extraction, and reserve the large model for steps that need it.
- Trim prompts and retrieved context. Input tokens dominate most RAG workloads.
- Order prompts so the stable prefix comes first. Prompt caching needs an identical prefix of at least 1,024 tokens, and caches expire after minutes of inactivity unless you use extended retention where supported.
- Cap output length and use structured outputs so the model does not pad.
- Lower reasoning effort where quality allows.
- Move offline work to batch or flex.
- Cover a steady baseline with a PTU reservation once traffic is stable.
- Track cost per completed task per feature, not only total spend.

## Data privacy and processing

For **Foundry Models sold by Azure**, including Azure OpenAI models, Microsoft states that prompts, completions, embeddings and training data are:

- not available to other customers
- not available to OpenAI or other model providers
- not used by model providers to improve their models or services
- not used to train generative AI foundation models without your permission or instruction

The models are stateless. They run in Azure and do not interact with services operated by the model provider. The Microsoft Products and Services Data Protection Addendum applies.

What reviewers should check beyond the headline:

- **Processing location** follows the deployment type, as described above.
- **Stateful features store data.** The Responses API (conversation state), files, vector stores, stored completions (preview), batch files and fine-tuning data are stored at rest in the Foundry resource's geography, encrypted, deletable, with customer-managed keys supported for most features. Preview features may not meet all of these conditions. A design that calls the model statelessly and keeps conversation history in its own store has a simpler data map.
- **Abuse monitoring.** Prompts and completions are classified in real time. When indicators of abuse are detected, samples can be reviewed by automated means, and by authorized Microsoft employees where needed. Data held for human review is stored in the geography of the resource. Approved customers under **modified abuse monitoring** have no storage for human review. Microsoft has announced that modified abuse monitoring will stop being available for models released on or after November 1, 2026, from a future date with at least 30 days' notice. If a design relies on that approval, ask what the plan is for newer models.
- **Prompt caching** is not shared between subscriptions. Extended caching stays within the data zone or region for the matching deployment types.
- **Realtime audio** input is not stored by the realtime API.

For **partner and community models** the commitments differ by offer:

- **Serverless partner models generally:** Microsoft acts as data processor, does not share prompts and outputs with the provider and does not use them for training. Microsoft may share customer contact and usage details with the publisher for Marketplace transactions.
- **Anthropic Claude:** two hosting versions. In the version hosted on Azure, prompts and outputs stay in Azure. In the version hosted on Anthropic infrastructure, data may be processed outside Azure and outside your selected geography. In both, Anthropic is the seller and operator, acts as an independent data processor, manages data retention, and its terms govern use. Foundry does not apply built-in content filtering to Claude deployments. Check which hosting version each deployment uses.
- **Managed compute:** the model runs on compute in your subscription boundary and Azure commitments apply, but not every catalog model is security scanned. Isolate the network.
- **Web grounding tools** send queries outside the Azure compliance boundary. Treat them as a separate data flow.

## Content filtering

Models deployed through the serverless API get a default guardrail (the built-in policy is named DefaultV2) unless the model is excluded. Guardrails are assigned per deployment.

- **On by default for text models:** hate, sexual, violence and self-harm filters on prompts and completions at medium severity, user prompt attack (jailbreak) detection on prompts, and protected material detection for text and code on completions.
- **Off by default:** indirect attack detection in documents. Turn it on for RAG and agent workloads.
- **Configurable by any customer:** stricter or more permissive severity thresholds within limits, extra controls, custom guardrails.
- **Needs approval:** turning core filters off or to annotate-only requires the modified content filtering application.
- **Streaming:** the default buffers output until it is checked. The asynchronous filter returns tokens sooner and flags problems after the fact, which trades safety for latency.
- **Not covered:** some model types (for example embeddings), Claude deployments and managed compute deployments have no built-in filtering. Agents can carry their own guardrail, which overrides the model's (agent guardrails were in preview).

Defense in depth, prompt-injection handling and safety evaluation belong in the workload design. See [AI workload architecture](#/ai-architecture) and [Choose an isolation approach](#/tree/ai-security-isolation).

## Head-to-head

### Global, Data Zone or regional?

Start from the written requirement. "Data residency" usually means storage at rest, which all three satisfy in the resource's geography. The deployment type only matters if the requirement covers **where processing happens**. If processing is unrestricted, use Global: newest models, highest quota, lowest price, widest capacity. If processing must stay in the EU or US, use Data Zone. Use regional only when a single geography is mandated, and accept later model availability, lower quota and scarcer capacity. Field experience: many teams choose regional by default "to be safe" and then cannot get the model or the capacity they need. Make the compliance owner state the processing requirement in writing.

### Standard or Provisioned?

Standard when traffic is variable, small or still changing. Provisioned when you have measured, sustained volume and a latency requirement. The decision is about latency consistency and capacity assurance first and cost second. Priority processing sits between them: consistent latency targets without commitment, at a premium rate. The strongest production pattern combines them: PTUs for baseline, spillover to standard for peaks.

### Models sold by Azure or partner models?

Models sold by Azure give one set of terms, Microsoft support, built-in guardrails, the widest choice of deployment types and provisioned options. Partner models give access to specific capabilities, with provider terms, Marketplace procurement, fewer deployment types, and data handling you must read per model. Choose a partner model when it wins your evaluation by a margin that justifies a second set of terms and controls, and add your own content safety where none is built in.

### Large model or small model?

A large model is the safe default for a prototype and an expensive default for production. For each step in the workload ask whether a mini or nano model passes the evaluation. Common outcome: a small model for intent routing, extraction and guard checks, a mid-tier model for answers, and a frontier reasoning model only for hard planning steps. Small models usually also have higher default quotas and lower latency.

### Foundry serverless or a self-hosted open model on GPUs?

Serverless wins on time to value, elasticity, built-in filtering and zero operations. Self-hosting wins only with a hard control requirement, a model not offered as a service, or steady high volume plus a team that can run GPU infrastructure. Self-hosted cost is GPU hours whether used or idle, so utilization decides the economics. You also take on serving-stack security, patching, scaling and your own safety layer. Hosting choices are compared in [Choose hosting for AI apps and models](#/tree/ai-hosting-compute).

## Common mistakes

- Choosing regional deployment types without a written processing requirement, then being blocked on model availability and quota.
- Assuming Global or Data Zone routing provides disaster recovery. A second deployment and a failover path are still needed.
- Buying a PTU reservation before confirming the deployment gets capacity.
- Sizing PTUs from average traffic and discovering 429s at peak, with no spillover configured.
- Treating quota as capacity, or as a per-resource number.
- No retry or backoff strategy, or retries that amplify load during throttling.
- Pinning nothing and learning about a model upgrade from users. Or pinning with no auto-upgrade and suffering an outage at retirement.
- Forgetting that provisioned deployments are not auto-upgraded.
- Building on preview models or preview tiers for production.
- Using a frontier model for every step, including classification and routing.
- Assuming partner models share Azure OpenAI's data commitments, filtering and SLA.
- Using the Responses API's stored state, stored completions or files without adding them to the data map and retention policy.
- Changing embedding model without budgeting for a full re-index.
- Selecting a model from a leaderboard with no evaluation on the organization's own data.

> [!REVIEW]
> Questions to ask in a model and capacity review:
> - Which model and version, in which commercial category, and what did it score on your own evaluation set compared with a smaller model?
> - What is the written requirement for where prompts are processed, and which deployment type satisfies it?
> - Is every model, deployment type and service tier in the design GA in the chosen region or zone?
> - What are peak requests per minute and tokens per request, and how were they measured?
> - Is quota approved for that peak? If provisioned, has capacity been confirmed by deploying, and is spillover configured to a standard deployment with the same processing scope?
> - What happens on a 429: who retries, who fails over, and to where?
> - What is the fallback if the region, the model or the provider is unavailable?
> - What is the version upgrade option on each deployment, who owns model lifecycle, and what regression evaluation runs before a version change?
> - When does the chosen version retire, and is the migration budgeted?
> - Which stateful features store data, where, and for how long?
> - Is abuse monitoring acceptable as default? Does the design depend on a modified abuse monitoring or modified content filtering approval?
> - Which guardrails apply to each deployment, and what covers models with no built-in filtering?
> - What is the cost per completed task at expected volume, and which levers (caching, smaller models, batch, output caps) are already used?
> - For partner models: whose terms apply, where is data processed, and has procurement confirmed Marketplace eligibility?

## Sources

- [Microsoft Foundry Models overview](https://learn.microsoft.com/en-us/azure/foundry/concepts/foundry-models-overview)
- [Foundry Models sold by Azure](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure)
- [Region availability for Foundry Models sold by Azure](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure-region-availability)
- [Foundry Models from partners and community](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-from-partners)
- [Deploy and use Claude models in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-claude)
- [Deployment types for Microsoft Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types)
- [Deployment overview for Microsoft Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/concepts/deployments-overview)
- [Managed compute overview](https://learn.microsoft.com/en-us/azure/foundry/concepts/managed-compute-overview)
- [Azure OpenAI in Foundry Models quotas and limits](https://learn.microsoft.com/en-us/azure/foundry/openai/quotas-limits)
- [Manage Azure OpenAI quota](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/quota)
- [Provisioned throughput for Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/provisioned-throughput)
- [Determine PTU sizing for a workload](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/provisioned-throughput-sizing)
- [Provisioned throughput billing and reservations](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/provisioned-throughput-billing)
- [Manage traffic with spillover for provisioned deployments](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/spillover-traffic-management)
- [Priority processing for Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/priority-processing)
- [Flex processing (preview)](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/flex-processing)
- [Batch processing](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/batch)
- [Prompt caching](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/prompt-caching)
- [Foundry Models lifecycle and support policy](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirements)
- [Model retirement schedule](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule)
- [Model versioning in Microsoft Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/model-versions)
- [Model router](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-router)
- [Model benchmarks and leaderboards](https://learn.microsoft.com/en-us/azure/foundry/concepts/model-benchmarks)
- [Training and fine-tuning in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/fine-tuning/overview)
- [Data, privacy and security for Foundry Models sold by Azure](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/openai/data-privacy)
- [Data, privacy and security for Claude models in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/claude-models/data-privacy)
- [Data, privacy and security for partner and community models (classic)](https://learn.microsoft.com/en-us/azure/foundry-classic/how-to/concept-data-privacy)
- [Abuse monitoring](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/abuse-monitoring)
- [Default guardrail policies](https://learn.microsoft.com/en-us/azure/foundry/guardrails/default-safety-policies)
- [Guardrails and controls overview](https://learn.microsoft.com/en-us/azure/foundry/guardrails/guardrails-overview)
- [High availability and resiliency for Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/how-to/high-availability-resiliency)
- [Choose the right AI model for your workload](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/choose-ai-model)
- [Design to support foundation model life cycles](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/manage-foundation-models-lifecycle)
