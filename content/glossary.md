# Glossary

Terms and abbreviations used across the guide, with the distinctions that matter in a design review. Where a term is easy to confuse with a neighbor, the entry says how they differ.

## Reliability and recovery

| Term | Meaning | Note for reviewers |
|---|---|---|
| **SLA** (service level agreement) | A provider's contractual commitment, usually an uptime percentage, with service credits if missed | A refund policy, not a design. It says nothing about what your users experience. |
| **SLO** (service level objective) | The target your workload sets for itself, such as 99.9 percent of requests succeed over 30 days | The number a design is judged against. Set it from business impact. |
| **SLI** (service level indicator) | The measurement behind an SLO: success rate, latency at a percentile | If you cannot measure it, you cannot claim the SLO. |
| **Error budget** | The amount of failure the SLO permits (0.1 percent for a 99.9 percent SLO) | Spend it on change. When it is gone, slow down releases. |
| **Composite availability** | The combined availability of components a request depends on. Serial dependencies multiply; redundant paths combine. | Always lower than the weakest link for a serial chain. See [reliability fundamentals](#/reliability-fundamentals). |
| **RTO** (recovery time objective) | The maximum acceptable time to restore a capability after a disruption | Includes detection, decision and validation time, not only the technical failover. |
| **RPO** (recovery point objective) | The maximum acceptable amount of data loss, measured in time | Set by replication lag or backup frequency. Asynchronous replication always has a non-zero RPO. |
| **MTTR** (mean time to recover) | Average time to restore service after a failure | Reduced by automation, runbooks and practice. |
| **MTBF** (mean time between failures) | Average time between failures of a component | Mostly a property of the platform; you influence it through redundancy. |
| **High availability (HA)** | Staying up through component, node or zone failures, usually automatically | Not the same as DR. HA handles common failures inside a region. |
| **Disaster recovery (DR)** | Restoring service after a large failure such as region loss, usually with some data loss and elapsed time | Not the same as backup. DR needs somewhere to run, not only a copy of the data. |
| **Backup** | A point-in-time copy kept separately | The only protection against logical corruption, accidental deletion and ransomware. Replication copies those faithfully. |
| **Availability zone** | Physically separate datacenter groups in a region with independent power, cooling and networking | Zone numbers are logical per subscription: your zone 1 may not be another subscription's zone 1. |
| **Zone-redundant** | A resource spread across zones by the platform, surviving a zone loss without action | Often opt-in and tier-gated. Check each service. |
| **Zonal** | A resource pinned to one zone that you choose | You get isolation from other zones, not resilience, unless you deploy copies in several. |
| **Paired region** | A predefined partner region used for some platform-managed geo-replication and update sequencing | Newer regions often have no pair. Pairing does not make your workload multi-region. |
| **Active-passive** | One region serves traffic; another stands by cold, warm or hot | Cost and RTO depend on how much of the standby is running. |
| **Active-active** | More than one region serves traffic at the same time | Compute is the easy part. Multi-region writes need a conflict strategy. |
| **Failover group** | A database feature that replicates a group of databases to another region and fails over a listener endpoint | Replication is asynchronous. Automatic failover policies trade data loss for time. |
| **FMA** (failure mode analysis) | A structured walk through how each component can fail and what the system does | The core of a reliability review. |
| **Deployment stamp** | An independent copy of the whole solution serving a subset of tenants or load | A unit of both scale and blast radius. |
| **Health model** | A definition of healthy, degraded and unhealthy states built from signals across components | Lets alerts follow user impact. |

## Networking

| Term | Meaning | Note for reviewers |
|---|---|---|
| **Hub and spoke** | A central virtual network with shared services, peered to workload virtual networks | The hub is one you build and manage, unless it is a Virtual WAN hub. |
| **Virtual WAN (vWAN)** | A Microsoft-managed hub and global transit service | You cannot place your own virtual machines or arbitrary services inside a virtual hub. |
| **Routing intent** | A Virtual WAN setting that sends private traffic, internet traffic or both through a security solution in the hub | Changes how routes are advertised. Understand it before relying on custom route tables. |
| **NVA** (network virtual appliance) | A third-party network device run as virtual machines or a managed offering, such as a next-generation firewall or SD-WAN device | Deployment model (in hub, in a spoke, software as a service) drives routing and availability design. |
| **SD-WAN** | Software-defined wide area networking that steers traffic across multiple transports | Can terminate in a Virtual WAN hub or connect by IPsec or BGP. |
| **UDR** (user-defined route) | A custom route on a subnet that overrides system routes | The tool for sending traffic to a firewall, and the usual cause of asymmetric routing. |
| **BGP** (Border Gateway Protocol) | The routing protocol that exchanges routes between Azure and on-premises networks | An advertised default route (0.0.0.0/0) from on-premises is what creates forced tunneling. |
| **Forced tunneling** | Sending internet-bound traffic from Azure to another location for inspection | Breaks or degrades services that need direct access to Microsoft control planes unless exceptions are made. |
| **Hairpin** | Traffic that leaves Azure for inspection and returns | Adds latency, bandwidth cost and an availability dependency. |
| **Asymmetric routing** | Request and response take different paths, so a stateful firewall drops the flow | Common when only one direction is routed through an appliance. |
| **SNAT** (source network address translation) | Rewriting the source address of outbound traffic | SNAT port exhaustion causes intermittent outbound connection failures at scale. |
| **NAT gateway** | A managed outbound-only gateway that provides scalable SNAT with fixed public addresses | The default answer for outbound scale when no inspection is required. |
| **Private endpoint** | A private IP address in your virtual network that connects to a specific platform resource over Private Link | Needs correct DNS. Protects inbound access to the resource. |
| **Service endpoint** | A route and identity extension that lets a subnet reach a service over the backbone while the service keeps its public address | Simpler and free, but no private IP, no on-premises access, weaker exfiltration control. |
| **VNet integration** | Lets a platform service make outbound calls into your virtual network | Outbound only. Often confused with private endpoints, which are inbound. |
| **VNet injection** | Deploying a platform service's instances into your subnet | Gives both directions but adds subnet sizing and route requirements. |
| **Private DNS zone** | An Azure-hosted DNS zone resolvable only from linked virtual networks | The `privatelink` zones map platform service names to private endpoint addresses. |
| **DNS Private Resolver** | A managed service with inbound and outbound endpoints for DNS between Azure and other networks | Lives in a virtual network, not inside a Virtual WAN hub. |
| **Conditional forwarder** | A DNS rule that sends queries for a domain to a specific server | Forward the public zone name of a service, not the `privatelink` name. |
| **WAF** (web application firewall) | Layer 7 protection against web attacks, on Front Door or Application Gateway | Also the abbreviation for the Well-Architected Framework. Context tells you which. |
| **ExpressRoute** | A private connection to Azure through a connectivity provider | Private does not mean encrypted. Resiliency depends on circuit and site design. |
| **FQDN** (fully qualified domain name) | A complete DNS name | Firewall application rules filter on these. |

## Identity and security

| Term | Meaning | Note for reviewers |
|---|---|---|
| **Microsoft Entra ID** | Microsoft's cloud identity service, formerly Azure Active Directory | The identity plane for Azure, Microsoft 365 and your applications. |
| **Managed identity** | An identity for an Azure resource whose credentials the platform manages | System-assigned lives and dies with one resource. User-assigned is a standalone resource shared across several. |
| **Service principal** | The identity of an application in a tenant | With a secret or certificate you must rotate it. Prefer managed identity or federation. |
| **Workload identity federation** | Trusting tokens from another identity provider instead of storing a secret | How pipelines and Kubernetes workloads authenticate without secrets. |
| **OBO** (on-behalf-of) | An OAuth flow where a service calls a downstream API as the signed-in user | How an AI application retrieves only what the user is allowed to see. |
| **RBAC** (role-based access control) | Authorization by role assignment at a scope | Control-plane roles (manage the resource) and data-plane roles (read the data) are separate. |
| **ABAC** (attribute-based access control) | Role assignment conditions based on attributes such as tags | Reduces the number of assignments for fine-grained storage access. |
| **PIM** (Privileged Identity Management) | Just-in-time, approved, time-bound activation of privileged roles | Standing privileged access is a finding. |
| **Conditional Access** | Policies that decide access from signals such as user, device, location and risk | The enforcement point for multifactor authentication and device compliance. |
| **CAE** (continuous access evaluation) | Near-real-time token revocation on critical events | Shortens the window after an account is disabled or a location changes. |
| **Zero Trust** | Verify explicitly, use least privilege, assume breach | A set of principles, not a product. |
| **CMK** (customer-managed key) | An encryption key you hold in your own key store rather than a platform-managed key | Adds control and an availability dependency on the key store. |
| **HSM** (hardware security module) | Tamper-resistant hardware for key storage and cryptographic operations | Tenancy and certification level differ between Key Vault Premium, Managed HSM and Cloud HSM. |
| **CSPM** (cloud security posture management) | Continuous assessment of configuration against security benchmarks | Defender for Cloud provides a free foundational tier and a paid tier. |
| **TLS inspection** | Decrypting and inspecting encrypted traffic at a firewall | Needs certificate trust on clients and breaks some services. |
| **IDPS** (intrusion detection and prevention system) | Signature-based detection and blocking of malicious traffic | A feature of premium firewall tiers and next-generation firewalls. |
| **Exfiltration** | Unauthorized movement of data out of your control | The reason to pair private endpoints with egress control. |

## Compute, data and integration

| Term | Meaning | Note for reviewers |
|---|---|---|
| **IaaS, PaaS, SaaS** | Infrastructure, platform, and software as a service | The further right, the less you operate and the less you control. |
| **Scale to zero** | Running no instances when idle, and paying nothing for compute | Brings cold starts. |
| **Cold start** | Delay while a platform provisions an instance for the first request | Matters for latency targets on serverless plans. |
| **KEDA** | Kubernetes event-driven autoscaling | The scaling engine behind Container Apps and available as an AKS add-on. |
| **DTU** | A blended measure of compute, memory and I/O for Azure SQL Database | Simple to buy, hard to reason about. vCore is the alternative. |
| **vCore** | A purchasing model based on virtual cores, memory and storage chosen separately | Needed for Hyperscale, serverless and Azure Hybrid Benefit. |
| **RU** (request unit) | Azure Cosmos DB's throughput currency | Cost follows RUs consumed, which follows partition and query design. |
| **Partition key** | The property that distributes data across physical partitions | The most consequential and least reversible decision in a Cosmos DB design. |
| **Consistency level** | How current a read is guaranteed to be relative to writes | Stronger consistency costs latency, availability and throughput. |
| **LRS, ZRS, GRS, GZRS** | Storage redundancy: locally redundant, zone-redundant, geo-redundant, geo-zone-redundant | Geo options replicate asynchronously to a secondary region. The "RA" prefix adds read access to the secondary. |
| **PITR** (point-in-time restore) | Restoring a database or storage to an earlier moment | Restores to a new resource; plan for the repointing time. |
| **Command, event, stream** | An instruction to one receiver; a notification of something that happened; a continuous sequence of events | The distinction picks the messaging service. See [messaging](#/messaging). |
| **Dead-letter queue** | Where messages go when they cannot be delivered or processed | Someone must own and monitor it. |
| **Idempotent** | Safe to apply more than once with the same result | Required wherever delivery is at-least-once, which is almost everywhere. |
| **CQRS** | Command query responsibility segregation: separate models for reads and writes | Useful when read and write shapes or loads differ greatly; overkill otherwise. |
| **Saga** | A sequence of local transactions with compensating actions instead of one distributed transaction | Choose orchestration or choreography deliberately. |

## AI

| Term | Meaning | Note for reviewers |
|---|---|---|
| **Microsoft Foundry** | Microsoft's platform for building AI applications and agents, formerly Azure AI Studio and Azure AI Foundry | One Foundry resource holds projects, model deployments and agents. Older designs show hubs. |
| **Foundry IQ (Azure AI Search)** | The retrieval service formerly called Azure AI Search and Azure Cognitive Search | Renamed in November 2026. Endpoints, SDKs and role names still say Search. |
| **Foundation model** | A large pre-trained model used for many tasks | You consume it; you rarely train it. |
| **Token** | The unit models read and write, roughly a word fragment | Cost, quota and latency are all measured in tokens. |
| **TPM, RPM** | Tokens per minute and requests per minute | The quota limits on a model deployment. Exceeding them returns HTTP 429. |
| **PTU** (provisioned throughput unit) | Reserved model processing capacity bought in units | Predictable latency and cost at steady volume. Wasteful if utilization is low. |
| **Deployment type** | How and where a model deployment processes requests: global, data zone or regional; standard, provisioned or batch | Decides data processing location, latency consistency and billing. See [models and deployment types](#/ai-models). |
| **RAG** (retrieval-augmented generation) | Retrieving relevant content at request time and giving it to the model as context | The default way to ground a model in your data. |
| **Embedding** | A vector that represents the meaning of text or other content | Used for similarity search. Changing the embedding model means re-indexing. |
| **Vector store** | A database or index that searches embeddings | Many Azure data services now do this. See [vector store](#/tree/ai-vector-store). |
| **Chunking** | Splitting documents into pieces for indexing | A quality decision as much as a technical one. |
| **Hybrid search** | Combining keyword and vector search, often with a reranker | Usually better than either alone. |
| **Grounding** | Tying a model's answer to supplied source content | Groundedness is something you evaluate, not assume. |
| **Fine-tuning** | Further training a model on your examples | Changes behavior and format. A poor way to add knowledge. |
| **Agent** | A model that decides which tools to call, in a loop, to achieve a goal | Less predictable and more expensive than a workflow. Use when the path cannot be scripted. |
| **Tool calling** | A model requesting that the application run a function or API | Each tool is an authorization decision. |
| **MCP** (Model Context Protocol) | An open protocol for exposing tools and data to models and agents | An MCP server is an API. Secure and govern it as one. |
| **Prompt injection** | Input, including retrieved documents and tool output, crafted to override instructions | Treat everything the model reads as untrusted. |
| **Evaluation** | Systematically scoring model or agent output for quality and safety | The equivalent of tests. No evaluation means no basis for changing anything safely. |
| **GenAIOps** | Operational practices for generative AI: versioning prompts, evaluation, monitoring, model upgrades | An extension of DevOps, not a replacement. |

## Cost and operations

| Term | Meaning | Note for reviewers |
|---|---|---|
| **Reservation** | A one or three year commitment to a specific resource type in exchange for a discount | Best for stable, known usage. |
| **Savings plan** | A commitment to an hourly compute spend that applies across eligible compute services and regions | More flexible than a reservation, usually with a smaller discount. |
| **Spot** | Spare capacity at a deep discount that can be evicted at short notice | Only for interruptible work. |
| **Azure Hybrid Benefit** | Using existing Windows Server, SQL Server or Linux subscriptions to reduce Azure rates | Often missed on platform databases. |
| **FinOps** | The practice of managing cloud cost through shared accountability between engineering, finance and business | Inform, optimize, operate. |
| **Unit cost** | Cost per user, transaction, tenant or other unit of value | Tells you whether growth is affordable. |
| **IaC** (infrastructure as code) | Defining infrastructure in versioned, repeatable templates such as Bicep or Terraform | A prerequisite for credible DR. |
| **Blue-green, canary** | Deployment strategies that run old and new side by side, switching all traffic at once or a little at a time | See [deployment strategy](#/tree/deployment-strategy). |
| **ADR** (architecture decision record) | A short record of a significant decision, its context, alternatives and consequences | Template in [checklists](#/checklists). |
| **Landing zone** | A preconfigured environment (subscriptions, policy, networking, identity) that workloads deploy into | The platform landing zone is shared; the workload landing zone (formerly application landing zone) is yours. |
| **Azure Policy** | Rules that audit, deny or remediate resource configurations | Shapes what a workload can deploy. Find out which policies apply before designing. |
| **CAF** (Cloud Adoption Framework) | Microsoft's guidance for organization-level cloud adoption | Landing zones come from here. |
| **Well-Architected Framework** | Microsoft's guidance for workload-level design across five pillars | See [Well-Architected Framework](#/waf-overview). |

## Sources

- [Azure Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/)
- [Recommendations for defining reliability targets](https://learn.microsoft.com/en-us/azure/well-architected/reliability/metrics)
- [What are availability zones?](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-overview)
- [Azure storage redundancy](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy)
- [What is a private endpoint?](https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-overview)
- [What are managed identities for Azure resources?](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview)
- [Cloud Adoption Framework](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/)
