# RAG and knowledge retrieval

How to decide whether retrieval-augmented generation (RAG) is the right way to give a model your knowledge, which design choices matter at each stage of the pipeline, which Azure store should hold the vectors, and what to ask when reviewing someone else's RAG design.

## When to use RAG and when not to

RAG retrieves relevant content at request time and places it in the prompt. Use it when the gap is knowledge: private, changing, or too large to fit in a prompt. It does not change how the model behaves.

| Approach | Use when | Avoid when |
|---|---|---|
| Prompt engineering only | The model already knows enough. The gap is instructions, format or tone | Answers need facts the model does not have |
| Long-context stuffing | A small, stable set of documents fits in the context window and is the same for most requests. Combine with prompt caching | The corpus is large, changes often, differs per user, or cost per call matters |
| RAG | Large or changing corpus, answers need citations, access differs per user or tenant | The question is really a calculation over tables, or needs "all documents" aggregation |
| Structured query (text-to-SQL, data agents) | Answers are counts, sums, trends or lookups over tables | Source is prose. Schema is undocumented or permissions are loose |
| Plain search, no generation | Users want to find a document, not get an answer. Lowest cost and risk | Users need a synthesized answer across sources |
| Fine-tuning | The gap is behavior, style, format or a narrow skill, and you have good examples | The gap is knowledge. Fine-tuning is a poor and slow way to add facts, and gives no citations or access control |
| Agentic retrieval | Questions need decomposition, several sources, or follow-up searches | Simple lookups where the extra latency and cost buy nothing |

These combine. A common production shape is RAG for knowledge, a small fine-tuned or carefully prompted model for format, and a structured tool for numbers. Fine-tuning itself is covered in [Models, deployment types and capacity](#/ai-models).

{{tree:ai-customization}}

> [!CHANGED]
> Azure OpenAI On Your Data was retired on 14 October 2026. The documented replacement is a Foundry IQ knowledge base. A proposal that still relies on the `data_sources` extension needs redesign.

## The pipeline, phase by phase

Microsoft's RAG design guide in the Azure Architecture Center splits the work into phases and asks for an experimental approach: change one thing, measure, record the result. The standard pipeline is a fixed sequence. The orchestrator does not decide whether to search or how many times, which is what separates it from agentic RAG.

```mermaid
flowchart LR
  src["Source documents"] --> chunk["Load and chunk"]
  chunk --> enrich["Enrich"]
  enrich --> embed["Embed"]
  embed --> idx["Search index"]
  q["User query"] --> orch["Orchestrator"]
  orch --> idx
  idx --> orch
  orch --> llm["Language model"]
  llm --> ans["Grounded answer with citations"]
```

### Preparation

Decisions made here limit everything after.

- **Define the domain.** What questions are in scope, and which are not. This drives the embedding model choice and the test set.
- **Analyze the content.** Formats, structure, languages, tables, images, what to ignore (headers, footers, tables of contents, disclaimers), and the security constraints on each source. If access differs per user, the chunking solution has to carry permissions with every chunk from the start.
- **Gather test documents.** Real documents, at least two per variant and format, with personal data removed.
- **Gather test queries.** Each with the query, the supporting context and the expected answer. Take real questions from help desk tickets and FAQs. Where you generate them with a model, have a subject matter expert verify them.
- **Include queries the corpus cannot answer.** The correct behavior is to say so. A system never tested on these will make things up.

### Chunking

Chunking is, in Microsoft's words, a semipermanent choice: changing it means reprocessing and re-embedding everything.

| Approach | Effort | Processing cost | Use for |
|---|---|---|---|
| Fixed size with overlap | Low | Low | Unstructured text, or too many document types to treat individually. Count tokens, not characters |
| Sentence-based | Low | Low | A fallback. Chunks may lack context |
| Custom code (for example regular expressions on known structure) | Medium | Low | Documents with inferable structure: policies, patents, papers |
| Document layout analysis (Azure Document Intelligence layout model) | Medium | Medium | Semi-structured content: reports, articles, web pages |
| Prebuilt models (Document Intelligence, Azure Content Understanding) | Low | Medium to high | Structured documents where a prebuilt model exists: invoices, forms |
| Custom extraction model | High | Medium to high | Structured documents with no prebuilt model |
| Azure Content Understanding | Low to medium | Medium | Mixed documents, images, audio and video through one API |
| Language model augmentation | Medium | High | Describing images and tables, cleaning transcripts. Combined with another approach |
| Semantic chunking | High | High | Topics that overlap across sections |
| Graph-based (GraphRAG) | High | High | Questions that span the whole corpus |

Guidance by structure: structured documents suit prebuilt or custom models, semi-structured suit layout analysis, inferable structure suits custom code, unstructured suits fixed-size or sentence-based with overlap.

> [!TRADEOFF]
> Smaller chunks retrieve more precisely but lose surrounding context. Larger chunks keep context but dilute the embedding and cost more prompt tokens. No size is right in general. The evaluation phase tells you: high context use with incomplete answers points to too few or too small chunks.

Cost is driven by the number of distinct chunking implementations you maintain, cost per document, the initial load and the ongoing change rate. Language model calls per page or image dominate quickly, so classify images cheaply first and cache results by content hash.

### Enrichment

Clean each chunk and add fields that improve retrieval. Keep the original text in a separate field for the prompt and for citations.

- **Cleaning:** normalize casing, spelling, abbreviations and localized formats in the text you embed. Test each step, because removing a word like "not" changes meaning.
- **Fields to add:** title, summary, keywords, entities, the questions the chunk can answer, source, language, and access metadata. They serve as filter fields, as extra searchable text, or as additional vectors.
- **Cost:** each model-generated field is one call per chunk, repeated on every reprocess. Add a field only when testing shows it improves retrieval.

Retrieved text is also an attack surface. A document can carry instructions aimed at the model. Screening at ingestion helps, but the reliable control is at query time (see [AI workload architecture](#/ai-architecture)).

### Embedding

| Decision | Guidance |
|---|---|
| General or domain model | Start with a strong general model. Move to a domain-specific or fine-tuned embedding model only if retrieval tests on your vocabulary are poor |
| Dimensions | More dimensions cost more storage, memory and query time across every chunk. Models that support shortened embeddings let you trade a small recall loss for a large size saving |
| Languages | Confirm the model covers every language in the corpus and in user queries |
| What to embed | Chunk text, and optionally titles, summaries or generated questions as separate vectors. Images need a multimodal model or conversion to text first |
| Model consistency | Queries must use the same model and dimensions as the index |

> [!WARNING]
> Changing the embedding model means re-embedding the whole corpus and running two indexes side by side during the switch. Embedding models retire like any other model. Plan the re-embedding cost and duration as a recurring event, and check that embedding quota can absorb it.

Evaluate embedding models by retrieval results on your test queries. Public leaderboards rank on other people's data.

### Retrieval

Hybrid search with reranking is the sensible starting point for document RAG. Start there and remove parts only if measurement shows they do not help.

| Technique | What it adds | Cost |
|---|---|---|
| Vector search | Matches meaning when wording differs | Embedding call per query, vector index memory |
| Full-text (keyword) search | Exact terms: product codes, names, error numbers. Vector search is weak here | Little |
| Hybrid | Runs both and merges with Reciprocal Rank Fusion | Little beyond running both |
| Semantic ranker | A cross-encoder reranks the top results by relevance to the query | Billed per query beyond a free allowance, adds latency |
| Filters | Restrict by metadata: tenant, security group, date, document type | Fields must be marked filterable at index design time |
| Query rewriting | Fixes vague or conversational queries. Variants: augmentation, decomposition into sub-queries, rewriting, hypothetical document embeddings | An extra model call and its latency |
| Scoring profiles | Boost by freshness or field | Tuning effort |

The pattern Microsoft recommends: retrieve broadly, merge with rank fusion, rerank with a model, then keep only the top few for the prompt. Send the fewest chunks that preserve answer quality. Every extra chunk is paid for on every call.

In a multi-turn chat, rewrite the latest message into a standalone query before searching. Searching on "what about the second one?" returns noise.

### Generation

- Put instructions first, retrieved context next with labeled sources, and the question last. A stable prefix also improves prompt cache hits.
- Tell the model to answer only from the context, to cite sources, and to say when the context does not contain the answer.
- Treat retrieved text as data. State that in the system message and enable indirect attack detection.
- Budget tokens: system message, top-k chunks and history all compete for the window. Summarize or truncate history.

## Agentic retrieval and Foundry IQ

Agentic retrieval puts a model in charge of the search step. It plans sub-queries, runs them in parallel across one or more sources, reranks, and either returns the merged passages or a synthesized answer with citations.

In Azure AI Search this is exposed as a **knowledge base** that draws on **knowledge sources**:

| Element | Detail |
|---|---|
| Knowledge base | The query-time object. Formerly "knowledge agent". Also reachable as an MCP endpoint |
| Indexed knowledge sources | An existing search index, Blob Storage and Azure Data Lake Storage Gen2, Azure SQL, OneLake, indexed SharePoint, uploaded files. Chunking and vectorization are generated for you |
| Remote knowledge sources | Web grounding. In preview: remote SharePoint, Fabric data agent, Fabric ontology, MCP server, Work IQ |
| Reasoning effort | Minimal: no model, query all sources. Low and medium: a model plans sub-queries and picks sources. Medium adds a follow-up iteration |
| Status | Generally available in the 2026-10-01 API for knowledge bases, query planning and answer synthesis. Several features remain in preview |
| Billing | Token-based for retrieval and ranking, plus the model tokens used for planning and synthesis |

> [!CHANGED]
> "Foundry IQ" first named the knowledge base layer (2025). In November 2026 Microsoft renamed the whole Azure AI Search service to Foundry IQ, shown in documentation as "Foundry IQ (Azure AI Search)". Resource type `Microsoft.Search/searchServices`, `*.search.windows.net` endpoints, SDKs, role names and billing meters are unchanged. Expect both names in diagrams for some time. Fabric IQ (a semantic layer over Fabric data, preview) and Work IQ (Microsoft 365 work context) are separate services that share the branding.

**Best fit:** complex questions over several sources, teams that want managed chunking and query planning, agents built in Foundry Agent Service.

**Avoid when:** latency must be low and predictable, questions are simple lookups, or you need full control of the query sent to the index. Microsoft's own comparison puts a standard pipeline at about 2 to 3 seconds and an agent making three to five tool calls at 8 to 15 seconds.

**Gotchas:** available in selected regions. A knowledge base has a cap on the number of sources. Planning tokens are an extra model bill. Query planning is non-deterministic, so evaluate it as you would an agent.

Microsoft's guidance for agentic RAG built in your own code is to set an iteration limit, a token budget, explicit stop rules and a small tool set. Agent design is covered in [Agents and orchestration](#/ai-agents).

## Azure AI Search for architects

### Tiers and capacity

| Tier | Position |
|---|---|
| Free | Evaluation only. No private endpoint, managed identity, customer-managed keys or SLA |
| Basic | Small production workloads. Supports availability zones |
| Standard S1, S2, S3 | The usual production range. Each step raises storage and vector quota per partition |
| S3 High Density | Many small indexes, for multitenant software vendors. No shared private link |
| Storage Optimized L1, L2 | Very large, less frequently queried indexes at lower cost per terabyte and higher query latency |
| Serverless | Consumption-based, generally available since November 2026. No migration to or from the dedicated tiers, no shared private link |

What determines capacity:

- **Replicas** carry query load and availability. **Partitions** carry storage and indexing throughput. Billing is in search units: replicas multiplied by partitions.
- **Vector index size** has its own quota per partition, separate from total storage. HNSW indexes are held in memory. In vector workloads this limit is usually reached first.
- **Semantic ranker and agentic retrieval** are billed on usage on top of search units.
- You can now change tier in place between Basic, S1, S2 and S3. Other moves need a new service and a reindex.

Reliability rules:

- Two replicas for the read-only SLA, three for the read-write SLA.
- Zone redundancy is automatic on Basic and above with two or more replicas in a supporting region.
- No built-in backup or restore. The index is a derived store. Keep the source of truth and the pipeline to rebuild it.

> [!NOTE]
> The baseline chat reference architecture specifies Standard tier with three replicas for zone redundancy, while the service reliability documentation says Basic or higher with two or more replicas. Three replicas is what the read-write SLA requires, so it remains the right production number.

### Vector options

| Option | Effect | Trade-off |
|---|---|---|
| HNSW (default) | Approximate nearest neighbor, fast at scale | Uses vector quota, held in memory |
| Exhaustive KNN | Exact results | Slow on large indexes. For small sets or ground-truth testing |
| Scalar quantization | Roughly four times smaller vectors | Small recall loss, recoverable with oversampling and rescoring |
| Binary quantization | Up to 28 times smaller. Suits high-dimension embeddings | Larger recall loss, rescoring matters more |
| Truncated dimensions | Uses shortened embeddings from models that support it | Small quality loss |
| Not storing retrievable vectors | Substantial disk saving | Vectors cannot be returned in results |
| Multi-vector fields (preview) | Several vectors per document | Preview limits apply |

Apply quantization with rescoring by default on any index of meaningful size. It is the cheapest way to avoid moving up a tier.

### Indexing: pull, push and integrated vectorization

| Model | How | Best fit | Limits |
|---|---|---|---|
| Pull (indexers) | The service crawls a supported source on a schedule and runs a skillset | Supported sources with built-in change detection, little custom logic | Minimum schedule interval of 5 minutes. Bounded run time. Outbound access to private sources needs shared private link |
| Push (API) | Your pipeline writes documents in batches | Custom chunking and enrichment, near-real-time updates, unsupported sources | You build change detection, retries and deletion |

- Indexer sources include Blob Storage, Data Lake Storage Gen2, Azure SQL, Cosmos DB for NoSQL, Table Storage, OneLake and SharePoint, with others in preview.
- **Integrated vectorization** runs chunking and embedding inside the indexer through skills: text split, document layout, Azure OpenAI embedding, Content Understanding and a generative prompt skill for model-based enrichment. It removes pipeline code at the price of less control.
- Skillsets call models. Every reindex is billed for those calls again unless enrichment caching applies.

### Security

- **Authentication:** role-based access with Entra ID. Disable API keys.
- **Inbound:** private endpoint, IP firewall, or network security perimeter.
- **Outbound from indexers:** shared private link to reach sources behind private endpoints. This requires the private execution environment. The multitenant environment cannot use it, and the symptom is an indexer that runs but produces an empty index.
- **Encryption:** customer-managed keys on Basic and above. Microsoft notes a possible latency cost for indexing and queries.
- **Document-level access control:** two mechanisms.

| Mechanism | How it works | Status and caveats |
|---|---|---|
| Security filters | You store group or user identifiers in a filterable field and add a filter to every query | Generally available, works everywhere. Enforcement depends entirely on the application building the filter correctly |
| Native permission enforcement | The indexer ingests access control lists and role scope from the source, and the query passes the user's Entra token so the service trims results | Generally available in the 2026-10-01 API for Data Lake Storage Gen2 ACLs and role scope, Blob container role scope, SharePoint ACLs and pushed ACLs. Microsoft Purview sensitivity labels and OneLake permissions are in preview |

> [!WARNING]
> Indexed permissions are a snapshot. Revoking access at the source does not take effect in search results until permissions are re-ingested, which Microsoft describes as roughly daily for Data Lake Storage ACLs. If immediate revocation is a requirement, query the source permission at request time or use a remote knowledge source that enforces access live.

### Multi-region

AI Search is a single-region service. It does not replicate indexes or fail over.

- **Indexer per region:** two services, each with an indexer on the same source. Simple, eventually consistent.
- **Push to both:** the ingestion pipeline writes to each service. More control, more failure handling.
- **Routing:** the application or a global load balancer chooses the service. See [AI workload architecture](#/ai-architecture) and the [Service resiliency matrix](#/service-resiliency-matrix).
- A second service doubles the search bill and the embedding cost if each region vectorizes independently.

## Vector store choices

Microsoft's own decision guide starts from one question: do you already have a store that can hold the vectors? If yes, the bar for adding a separate search service is a concrete need, not preference.

| Store | Vector index | Hybrid and reranking | Best fit | Avoid when |
|---|---|---|---|---|
| Azure AI Search (Foundry IQ) | HNSW, exhaustive KNN, quantization | Built-in hybrid, semantic ranker, agentic retrieval | Document RAG over several sources, relevance tuning, permission trimming from source ACLs, Foundry agent integration | Vectors change many times a second with the operational record, or cost of a separate service is not justified |
| Azure Cosmos DB for NoSQL | DiskANN, quantized flat, flat | Full-text and hybrid with rank fusion. Reranker in preview | Operational data and vectors in one globally distributed store. Chat history, agent memory, per-tenant partitions | Rich relevance tuning or document cracking is needed |
| Azure Database for PostgreSQL | pgvector (HNSW, IVFFlat), DiskANN extension | Full-text exists. Hybrid is assembled in SQL, not built in | Relational applications already on PostgreSQL. Joins and filters with vectors in one transaction | The team wants managed ranking and ingestion rather than SQL to maintain |
| Azure SQL Database | Native vector type, DiskANN index | Full-text exists. Hybrid assembled in T-SQL | SQL Server estates. Row-level security and vectors together | Embeddings exceed the supported dimension limit |
| Azure DocumentDB | DiskANN, HNSW, IVF | Hybrid with rank fusion. Full-text in preview | MongoDB-compatible workloads | No MongoDB requirement |
| Azure Managed Redis | HNSW, flat | Vector search with attribute filters | Semantic cache, session memory, very low latency lookups | It would be the durable system of record for a large corpus |
| Microsoft Fabric | Eventhouse similarity functions. OneLake as a source for AI Search | Query-language based | Analytics data already in Fabric. Similarity over event and log data | Low-latency application retrieval |
| Foundry Agent Service file search | Managed vector store | Managed chunking, hybrid search and reranking | Files attached to an agent or conversation, prototypes | You need per-document security, custom chunking or tenant isolation |

{{tree:ai-vector-store}}

### Azure AI Search

- **Best fit:** a dedicated retrieval layer over documents from several systems.
- **Pros:** the most complete retrieval feature set on Azure: hybrid, semantic ranking, quantization, integrated vectorization, native ACL enforcement, knowledge bases.
- **Cons and trade-offs:** a second copy of the data with ingestion lag. A fixed cost floor from search units. No built-in geo-replication.
- **Gotchas:** vector quota per partition, private indexer execution, tier choice affecting features.
- **Cost model:** search units per hour (or serverless consumption), plus per-use semantic ranking and agentic retrieval.
- **Reliability:** zone redundant with enough replicas. Multi-region is do-it-yourself.

### Azure Cosmos DB for NoSQL

- **Best fit:** applications whose operational data is already in Cosmos DB, and conversational state for agents.
- **Pros:** vectors live with the item, so there is no synchronization pipeline. Multi-region writes and partition-level tenant isolation carry over to the vectors.
- **Cons and trade-offs:** no document cracking or enrichment pipeline. Relevance features are fewer than AI Search.
- **Gotchas:** flat indexes support far fewer dimensions than DiskANN. Vector search cannot be turned off once enabled on a container, and shared-throughput databases are not supported.
- **Cost model:** request units. Vector queries cost more than point reads, so test with realistic load.
- **Reliability:** inherits Cosmos DB zone and multi-region options.

### Azure Database for PostgreSQL

- **Best fit:** relational systems on PostgreSQL where retrieval must join to business tables.
- **Pros:** transactional consistency between records and vectors. The DiskANN extension scales beyond what in-memory HNSW handles economically. The Azure AI extension can generate embeddings in the database. Apache AGE adds graph queries.
- **Cons and trade-offs:** hybrid search, reranking and chunking are your code. Vector workloads compete with transactional load for the same compute.
- **Gotchas:** indexed dimension limits differ by index type. Some AI functions are in preview. Azure HorizonDB, a newer PostgreSQL-compatible service that became generally available in November 2026, offers the same vector options and is covered in [Databases and data stores](#/data-stores).
- **Cost model:** server compute and storage. No per-query fee.

### Azure SQL Database

- **Best fit:** SQL Server-based applications that want similarity search with the existing security model.
- **Pros:** native vector type and distance functions. DiskANN vector index generally available in Azure SQL Database. Row-level security applies to the same query.
- **Cons and trade-offs:** lower maximum dimensions than the other stores. Hybrid ranking is hand-built.
- **Gotchas:** the vector index is generally available in Azure SQL Database but still in preview in SQL Server 2025. Microsoft's Architecture Center comparison still lists it as preview, so check the SQL documentation.

### Azure DocumentDB

Formerly the vCore-based Azure Cosmos DB for MongoDB. Choose it for the MongoDB API, not for vectors alone. Index types depend on the cluster tier, with DiskANN the recommended option on larger tiers.

### Azure Managed Redis

The successor to Azure Cache for Redis, whose Enterprise tiers retire on 31 March 2027 and Basic, Standard and Premium tiers on 30 September 2028. Vector search comes from the RediSearch module, must be enabled at creation, and is not available on the Flash Optimized tier. Use it for semantic caching (including the API Management semantic cache policies) and short-lived memory.

### Fabric and file search

- **Fabric:** Eventhouse stores embeddings and computes similarity in the query language without an approximate index, which suits analytical exploration more than interactive retrieval. For RAG over files in OneLake, index them with AI Search (the OneLake indexer and knowledge source cover files, not Delta tables).
- **File search in Foundry Agent Service:** the service parses, chunks, embeds and indexes uploaded files. In the basic agent setup the store is Microsoft-managed. In the standard setup it lives in your Storage account and AI Search service. No document-level security is documented, so anyone who can use the agent can retrieve from every file in its store.

### Keep vectors next to the data, or use a dedicated search service?

| Keep vectors in the operational database when | Use a dedicated search service when |
|---|---|
| The content is the operational records themselves (products, tickets, cases) | The content is documents from several systems |
| Vectors must change in the same transaction as the record | Minutes of indexing lag is acceptable |
| Retrieval joins or filters heavily on business columns | Relevance quality depends on hybrid search and reranking |
| The existing database has headroom and the team knows it | Query load would compete with transactional load |
| Database security (row-level security, partitions) already models access | Access follows document ACLs from file systems or SharePoint |
| One less service to run and pay for matters | Several applications and agents will share the index |

Field experience: teams that start in the database for simplicity often add a search service later for ranking quality, and teams that start with a search service for five hundred documents pay a fixed cost they did not need. Decide on corpus type and relevance needs, not on which is newer.

## GraphRAG

Vector retrieval finds passages similar to the question. It is weak on questions about the corpus as a whole ("what are the main themes across these reports?") and on multi-hop relationships. GraphRAG extracts entities and relationships into a graph, builds summaries of communities in that graph, and retrieves from those. On Azure it is a pattern and a set of accelerators, not a managed service: the open-source GraphRAG library, a PostgreSQL accelerator using Apache AGE, and knowledge graph retrieval in AI Search knowledge bases (preview). The trade-off is indexing cost. Graph extraction calls a model over every chunk, and Microsoft rates both engineering effort and processing cost as high. Use it only when test queries show vector and hybrid retrieval failing on global or relationship questions.

## Data freshness and ingestion architecture

| Concern | Options | Review point |
|---|---|---|
| Trigger | Scheduled indexer, event-driven (storage events to a queue and function), or change feed | Does the freshness target match the trigger? A 5-minute indexer floor is not real time |
| Change detection | Built in for blobs. SQL change tracking or a high-water-mark column. Change feed for Cosmos DB | Without it, every run reprocesses and re-embeds everything |
| Deletion | Soft-delete markers or native blob soft delete for indexers. Explicit delete calls for push | The most common gap. Deleted or withdrawn documents stay retrievable until removed from the index |
| Permission changes | Re-ingest ACLs, or check at query time | Stale permissions are a data leak |
| Reprocessing | Version the chunking and embedding configuration. Build a new index and swap with an alias | In-place changes to a live index are hard to roll back |
| Failure handling | Dead-letter queue for documents that fail cracking or embedding | Silent skips create missing-knowledge bugs that look like model errors |
| Throughput | Embedding quota, batch sizes, partitions | The initial load and any re-embedding are the peak. Do not share that quota with production chat |

Use a separate embedding deployment for ingestion so that a bulk load cannot throttle user queries. Messaging choices for event-driven ingestion are in [Messaging and eventing](#/messaging).

## Multitenant RAG and per-user trimming

Microsoft's secure multitenant RAG guidance makes one structural recommendation: no orchestrator or agent queries the stores directly. A data access API sits in front. It receives the user's identity, resolves the tenant, routes to the right store, applies filters, and logs access. Authorization is enforced before data reaches the model, because the model cannot be trusted to withhold what it has been given.

| Isolation model | Pros | Cons | Fits |
|---|---|---|---|
| Store or index per tenant | Strong data and performance isolation, simple cost attribution, per-tenant keys and region | Service limits on index counts, higher cost and operations | Fewer, larger tenants. Regulated tenants |
| Shared store with a tenant filter | Lowest cost, scales to many tenants | Every query must carry the tenant filter. One missed filter is a cross-tenant leak. Noisy neighbors | Many small tenants |
| Hybrid | Large tenants isolated, long tail shared | Two code paths | Mixed customer base |

Per-user trimming is a second filter inside the tenant boundary:

- Pass the user's identity through every hop with the on-behalf-of flow. See [Identity with Microsoft Entra](#/identity).
- Apply it on every retrieval, including each iteration of an agent loop and every tool.
- Caches must be keyed by tenant and permission scope. A semantic cache shared across users undoes trimming.
- Test it: run the same query as two users with different access and compare the results.

The Responses API file search and agent file stores give less control over indexing, routing and authorization. Microsoft's guidance treats them as a single-tenant option.

## Grounding on structured data

Do not chunk and embed tables in order to answer numeric questions. Let the model generate a query.

| Option | What it is | Check |
|---|---|---|
| Text-to-SQL in your own code | The model writes SQL against a described schema. Your code validates and runs it | Read-only identity. Row-level security under the user's identity, not a service account. Curated views or a semantic layer, not raw tables. Query validation, row limits and timeouts |
| Fabric data agent | A managed natural-language interface over lakehouses, warehouses, Eventhouse databases, semantic models and ontologies. Read-only, runs as the user | A limited number of sources per agent. No unstructured data. Answer quality depends on the instructions and example queries you supply |
| Fabric IQ tool in Foundry (preview) | Connects Foundry agents to Fabric data agents and ontologies over MCP | Replaces the earlier Fabric data agent tool in Foundry, which was deprecated in November 2026. Private networking support varies by Fabric item type |

Generated SQL is model output and must be handled as untrusted input to the database. Platform choices are in [Analytics platforms](#/analytics).

## Evaluation

Evaluate retrieval and generation separately, then end to end. A poor answer from poor retrieval is fixed in a different place from a poor answer generated from good context.

**Retrieval metrics**

| Metric | Question it answers |
|---|---|
| Precision at K | Of the top K chunks, how many are relevant? |
| Recall at K | Of all relevant chunks, how many are in the top K? |
| Mean reciprocal rank | How high does the first relevant chunk rank? |

**Generation metrics**

| Metric | Question it answers | Low score points to |
|---|---|---|
| Groundedness | Is every claim supported by the retrieved context? | Prompt allowing outside knowledge, or context too weak |
| Relevance | Does the answer address the question? | Query understanding, prompt |
| Completeness | Does it cover all parts of the question? | Too few chunks, chunks too small |
| Utilization | How much of the supplied context was used? | Low: retrieving noise. High with low completeness: return more chunks |
| Correctness | Is it factually right against the expected answer? | High groundedness with low correctness means the source itself is wrong or out of date |

Foundry provides built-in RAG evaluators for retrieval, document retrieval, groundedness, relevance and response completeness (preview), which run in pipelines and on sampled production traffic.

**Building the test set**

- Start from the queries gathered in preparation: real questions with verified answers and the passages that support them.
- Cover every document type, every user role, multi-turn follow-ups, and questions the corpus cannot answer.
- Generate synthetic queries to fill gaps, then have a subject matter expert review them.
- Version the set. Add every confirmed production failure to it.
- Score with ranges, not exact matches. Model-judged metrics vary between runs.

Record chunking, embedding, retrieval and prompt settings with every result. Without that record you cannot tell which change helped.

## Cost drivers

| Driver | Scales with | Lever |
|---|---|---|
| Search service | Replicas multiplied by partitions, all day | Quantization, right tier, fewer stored fields |
| Embedding at ingestion | Corpus size multiplied by reprocessing frequency | Change detection, batch embedding for bulk loads, avoid needless re-chunking |
| Enrichment | Model calls per chunk | Only fields that proved their value |
| Document cracking | Pages and images processed | Cheap classification first, cache by hash |
| Generation input tokens | Chunks per query multiplied by chunk size multiplied by queries | Fewer and better chunks, reranking, prompt caching |
| Query-side model calls | Query rewriting, planning, agentic iterations | Use them only for query types that need them |
| Semantic ranker and agentic retrieval | Queries | Apply to user-facing queries, not background jobs |
| Second region | Everything above, twice | Decide from the RTO, not by default |

## Common failure modes

| Symptom | Likely cause | Fix |
|---|---|---|
| Right document exists, answer says "not found" | Chunk never retrieved: vector-only search missing exact terms, or query too conversational | Hybrid search, query rewriting, check recall at K |
| Answer mixes up similar products or versions | Chunks lack identifying context | Add title, product and version to each chunk and as filters |
| Tables answered wrongly | Table flattened or split across chunks | Layout-aware extraction, keep tables whole with headers repeated |
| Confident answer not in any source | No instruction to refuse, or retrieval returned nothing and the model filled in | Grounding instruction, refuse on empty retrieval, groundedness evaluation |
| Answers cite withdrawn content | Deletions not propagated | Deletion detection, freshness metadata, date filters |
| User sees content they should not | Missing or stale security filter, shared cache | Enforce trimming in a data access layer, refresh ACLs, key caches by scope |
| Good in test, poor in production | Test set not representative of real queries | Rebuild the test set from production logs |
| Slow first token | Too many chunks, sequential rewriting and reranking, undersized search service | Cut context, parallelize, add replicas, measure each stage |
| Costs climb month on month | History and context growth, full reprocessing on each run | Trim history, incremental indexing |
| Quality drops after a model or embedding change | Prompt tuned to the old model, or mixed embeddings in one index | Re-run evaluation, never mix embedding models in an index |
| Empty index after enabling private networking | Indexer running in the multitenant environment | Set private execution and shared private links |
| Retrieved document hijacks the answer | Indirect prompt injection in content | Indirect attack detection, treat context as data, restrict tools |
| Aggregate questions wrong ("how many contracts mention X") | RAG retrieves a sample, not the whole set | Structured query, or a graph or map-reduce approach |

## Common mistakes in proposed designs

- RAG chosen for questions that are really reporting. They need a query engine.
- A vector-only index with no keyword search, for a corpus full of part numbers and codes.
- Chunk size and top-k taken from a tutorial with no evaluation.
- No test set, or one written by the developers from the documents they already indexed.
- One application identity for retrieval, with access control "handled in the prompt".
- An index treated as a system of record with no rebuild pipeline or measured rebuild time.
- No deletion handling.
- A dedicated search service at production tier for a corpus that fits in the existing database, or the reverse: a transactional database running heavy vector queries beside its main workload.
- Embedding model changes not planned for.
- Ingestion sharing an embedding deployment with live queries.
- File search vector stores used for content that needs per-user security.

> [!REVIEW]
> **Fit**
> - What kinds of question must it answer? Which are lookups, which are synthesis, which are aggregation? Is RAG right for each?
> - What should happen when the corpus has no answer?
>
> **Pipeline**
> - How were chunking strategy, chunk size and top-k chosen, and what evidence supports them?
> - Which enrichment fields exist, and what did each improve?
> - Which embedding model and dimensions? What is the plan and cost for re-embedding when it retires?
> - Is retrieval hybrid? Is reranking used? Are queries rewritten in multi-turn conversations?
>
> **Store**
> - Why this store? Where does the source data live, and what is the indexing lag?
> - What limits apply first: vector quota, partitions, request units, dimensions?
> - Is quantization configured?
>
> **Freshness**
> - How do creates, updates, deletes and permission changes reach the index, and how quickly?
> - What happens to documents that fail processing?
>
> **Security**
> - How is the user's identity carried to retrieval? Where exactly is trimming enforced?
> - For multitenancy: which isolation model, and what prevents a query without a tenant filter?
> - Are indexers reaching private sources through shared private link in the private execution environment?
> - Are caches partitioned by tenant and permission scope?
>
> **Reliability**
> - How many replicas? What is the rebuild time from source? Is there a second-region index, and how is it kept in step?
>
> **Evaluation and cost**
> - Where is the test set, who owns it, and does it include unanswerable and adversarial queries?
> - Which retrieval and generation metrics gate a release? Are they run on production samples?
> - What is the token cost per query and the monthly ingestion cost? What happens on a full reindex?

## Sources

- [Design and develop a RAG solution](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-solution-design-and-evaluation-guide)
- [RAG preparation phase](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-preparation-phase)
- [RAG chunking phase](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-chunking-phase)
- [RAG chunk enrichment phase](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-enrichment-phase)
- [RAG generate embeddings phase](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-generate-embeddings)
- [RAG information retrieval phase](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-information-retrieval)
- [RAG prompt engineering](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-prompt-engineering)
- [Large language model end-to-end evaluation phase](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-llm-evaluation-phase)
- [Develop an agentic RAG solution](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/rag/rag-agentic)
- [Design a secure multitenant RAG inferencing solution](https://learn.microsoft.com/en-us/azure/architecture/ai-ml/guide/secure-multitenant-rag)
- [Choose an Azure service for vector search](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/vector-search)
- [What's new in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/whats-new)
- [What is Foundry IQ?](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/what-is-foundry-iq)
- [Agentic retrieval overview](https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview)
- [Choose a service tier for Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-sku-tier)
- [Service limits in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity)
- [Choose an approach for optimizing vector storage and processing](https://learn.microsoft.com/en-us/azure/search/vector-search-how-to-configure-compression-storage)
- [Hybrid search](https://learn.microsoft.com/en-us/azure/search/hybrid-search-overview)
- [Semantic ranking](https://learn.microsoft.com/en-us/azure/search/semantic-search-overview)
- [Indexer overview](https://learn.microsoft.com/en-us/azure/search/search-indexer-overview)
- [Integrated vectorization](https://learn.microsoft.com/en-us/azure/search/vector-search-integrated-vectorization)
- [Document-level access control](https://learn.microsoft.com/en-us/azure/search/search-document-level-access-overview)
- [Indexer access to content protected by Azure network security](https://learn.microsoft.com/en-us/azure/search/search-indexer-securing-resources)
- [Multi-region deployments in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-multi-region)
- [Reliability in Azure AI Search](https://learn.microsoft.com/en-us/azure/reliability/reliability-ai-search)
- [Vector search in Azure Cosmos DB for NoSQL](https://learn.microsoft.com/en-us/azure/cosmos-db/vector-search)
- [Vector search in Azure DocumentDB](https://learn.microsoft.com/en-us/azure/documentdb/vector-search)
- [DiskANN extension for Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/extensions/how-to-use-pgdiskann)
- [Vector search and vector indexes in the SQL Database Engine](https://learn.microsoft.com/en-us/sql/sql-server/ai/vectors)
- [Vector similarity search in Azure Managed Redis](https://learn.microsoft.com/en-us/azure/redis/overview-vector-similarity)
- [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/retirement-faq)
- [Vector databases in Fabric Real-Time Intelligence](https://learn.microsoft.com/en-us/fabric/real-time-intelligence/vector-database)
- [Fabric data agent concepts](https://learn.microsoft.com/en-us/fabric/data-science/concept-data-agent)
- [Vector stores for file search in Foundry Agent Service](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/vector-stores)
- [Azure OpenAI On Your Data (retired)](https://learn.microsoft.com/en-us/azure/foundry-classic/openai/concepts/use-your-data)
- [Evaluators in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/concepts/built-in-evaluators)
