# What changed since AZ-305

If you last studied Azure architecture two or three years ago, a noticeable share of what you remember has been renamed, replaced or retired. This page lists the changes that alter design decisions, a decoder for old and new names, and a calendar of retirements still ahead. It was checked against Microsoft Learn in December 2026.

## The changes that matter most in a review

| Area | What changed | Why it matters |
|---|---|---|
| AI platform names | Azure AI Studio became Azure AI Foundry, then **Microsoft Foundry**. Azure OpenAI Service is now **Azure OpenAI in Foundry Models**. Azure AI services are **Foundry Tools**. Azure AI Search is **Foundry IQ (Azure AI Search)**. | Designs and documents use a mix of names for the same things. See the [naming decoder](#/ai-overview) in the AI landscape chapter. |
| AI deployment types | Model deployments are now global, data zone or regional, each as standard, provisioned or batch | The deployment type decides where data is processed, latency consistency and billing. It is a design decision, not a default. See [models and deployment types](#/ai-models). |
| Agents | The Assistants API is retired. **Foundry Agent Service**, **Microsoft Agent Framework** (successor to Semantic Kernel and AutoGen) and **Microsoft Entra Agent ID** are the current building blocks. | Agent designs based on 2024 material need rework. See [agents and orchestration](#/ai-agents). |
| Default outbound access | New virtual networks default to **private subnets** with no implicit internet access (API versions after 31 March 2026) | Every design needs an explicit egress path: NAT gateway, firewall or a routed default. See [egress design](#/tree/egress-design). |
| Basic SKUs | Basic Load Balancer and Basic public IP addresses retired on 30 September 2025. Application Gateway v1 retired on 28 April 2026. | Anything still drawn with these is out of date. |
| Azure Cache for Redis | Retiring: Enterprise tiers on 31 March 2027, Basic, Standard and Premium on 30 September 2028. **Azure Managed Redis** replaces it. | New designs should use Azure Managed Redis. See [caching strategy](#/tree/caching-strategy). |
| Kubernetes ingress and networking | Support for the managed NGINX ingress add-on ended in November 2026. Gateway API is the standard. Kubenet retires on 31 March 2028. **AKS Automatic** is the recommended starting point. | AKS designs copied from older references carry three retirements. See [containers](#/containers). |
| Functions hosting | **Flex Consumption** is the recommended serverless plan. Linux Consumption retires on 30 September 2028. The .NET in-process model is out of support. | Changes the answer to "which Functions plan". See [Functions hosting plan](#/tree/functions-hosting-plan). |
| API Management tiers | The **v2 tiers** (Basic v2, Standard v2, Premium v2) are generally available with different networking models from the classic tiers | Premium classic is no longer the only route to network isolation. See [API Management tier](#/tree/api-management-tier). |
| Messaging DR | Service Bus and Event Hubs **Geo-Replication** replicates data as well as metadata. The older Geo-Disaster Recovery replicates metadata only. | "We have Geo-DR" does not mean messages survive. See [messaging](#/messaging). |
| Virtual WAN | **Routing intent** is the standard way to put a firewall in the path. Next-generation firewall appliances and a software-as-a-service firewall can run in the hub. Forced tunnel mode is generally available. | Opens a staged path from on-premises inspection to in-Azure inspection. See [network security](#/network-security). |
| Identity | Azure Active Directory is **Microsoft Entra ID**. Azure AD B2C is closed to new customers (**External ID** replaces it). Multifactor authentication is mandatory for Azure management sign-ins, including command-line and automation tools since October 2025. | Automation that signs in as a user breaks. Use workload identities. See [identity](#/identity). |
| Mission-critical guidance | Microsoft's guidance now warns against defaulting to active-active | Supports challenging over-built designs. See [DR strategies](#/dr-strategies). |

## Naming decoder

| You may remember | It is now | Notes |
|---|---|---|
| Azure Active Directory (Azure AD) | Microsoft Entra ID | Licenses are Entra ID Free, P1, P2 and the Entra Suite |
| Azure AD B2C | Microsoft Entra External ID | B2C closed to new customers on 1 May 2025 and is supported until at least May 2030 |
| Azure Cognitive Services, then Azure AI services | Foundry Tools | Speech, Vision, Language, Translator, Document Intelligence, Content Understanding, Content Safety |
| Form Recognizer | Document Intelligence | |
| Azure Cognitive Search, then Azure AI Search | Foundry IQ (Azure AI Search) | Renamed November 2026. Resource type, endpoints, SDKs and role names still say "Search". This guide uses both names. |
| Azure AI Studio, then Azure AI Foundry | Microsoft Foundry | Hub-based projects gave way to a Foundry resource with projects |
| Azure OpenAI Service | Azure OpenAI in Foundry Models | Part of a catalog split into models sold by Azure and models from partners and community |
| Azure AI Agent Service | Foundry Agent Service | |
| Content filters | Guardrails | |
| Foundry Control Plane | Microsoft Foundry governance | |
| Semantic Kernel, AutoGen | Microsoft Agent Framework | The earlier frameworks continue but new work is directed to the successor |
| Bot Framework SDK | Microsoft 365 Agents SDK | Bot Framework support ended 31 December 2025 |
| Azure Cosmos DB for MongoDB vCore | Azure DocumentDB | Renamed November 2025 |
| Azure Data Lake Storage Gen2 | Azure Data Lake Storage | "Gen2" dropped |
| Azure Files premium and standard | Azure Files SSD and HDD | With a provisioned v2 billing model |
| Cross-region load balancer | Global load balancer | |
| Application landing zone | Workload landing zone | Cloud Adoption Framework wording |
| Microsoft Cloud for Sovereignty | Microsoft Sovereign Cloud | |
| Azure Stack HCI | Azure Local | |
| Azure Business Continuity Center | Resiliency (in the Azure portal) | |
| Azure Load Testing | Part of Azure App Testing | |
| Power BI Premium P SKUs | Microsoft Fabric F SKUs | |
| Copilot Studio "messages" | Copilot Credits | Billing unit changed 1 September 2025 |
| GitHub Advanced Security | Secret Protection and Code Security | Split into two products on 1 April 2025 |

## Foundations and governance

- **Well-Architected Framework.** Each pillar now has a five-level maturity model, and the framework has a design guides layer. The Operational Excellence checklist runs OE:01 to OE:11. Workload guidance currently covers AI, Microsoft Fabric, high-performance computing, mission-critical, software as a service and sustainability. See [Well-Architected Framework](#/waf-overview).
- **Design patterns catalog.** Idempotent Consumer is now a catalog pattern. Edge Workload Configuration was removed. The old per-category pattern pages redirect to design-pattern pages under each Well-Architected pillar. See [cloud design patterns](#/patterns).
- **Design principles.** The Architecture Center list is ten principles and includes "use an identity service". See [architecture styles](#/architecture-styles).
- **Landing zones.** The reference management group hierarchy added a Security group under Platform and a Local group under Landing zones. The deployment tooling is now an accelerator built on Azure Verified Modules; the older Terraform and Bicep landing zone repositories are deprecated. See [governance and landing zones](#/governance-landing-zones).
- **Azure Blueprints** retires on 31 January 2027. Use deployment stacks, template specs and Azure Policy.
- **Azure Policy** added effects and controls, including `denyAction`, overrides and resource selectors for staged rollout.
- **Service groups** (preview) give a grouping of resources that cuts across the subscription hierarchy.

## Compute and containers

| Change | Detail | Design impact |
|---|---|---|
| App Service | Premium v4 and Isolated v4 plans. Managed Instance on App Service for Windows workloads that need more host access. Zone redundancy can be enabled on existing plans and needs two instances. | More options before falling back to virtual machines |
| App Service sidecars | Docker Compose support retires on 31 March 2027, replaced by sidecars | Affects multi-container App Service designs |
| Functions | Flex Consumption recommended. Durable Task Scheduler is the recommended Durable Functions backend. | New default for serverless |
| Virtual machine scale sets | Flexible orchestration is the default and recommended mode | Uniform mode is legacy for new designs |
| VM sizes | Older families have retirement dates (Dv2 in 2028, Dv3 and Ev3 in 2029, others in between) | Check the family on any long-lived estimate |
| AKS | AKS Automatic. Azure CNI Overlay is the default network plugin. Network isolated clusters remove the outbound dependency. Application Gateway for Containers succeeds the Application Gateway ingress controller. Pod-managed identity is deprecated in favor of workload identity. | See [container platform](#/tree/container-platform) |
| Container Apps | Workload profiles environments are the default. Consumption-only environments are legacy. Serverless GPUs and dynamic sessions are available. | User-defined routes need a workload profiles environment |
| Container Instances | GPU support retired in July 2025 | Use Container Apps serverless GPUs or AKS |
| Container Registry | Zone redundancy is on by default in all tiers | Removes a reason to choose Premium |
| Azure Spring Apps | Retires on 31 March 2028 | Move to Container Apps or AKS |
| Cloud Services (extended support) | Retires on 31 March 2027 | |
| Static Web Apps | Dedicated plan retired in October 2025 | |

## Data, storage and analytics

| Change | Detail | Design impact |
|---|---|---|
| Azure SQL Database | Hyperscale is positioned as the default tier for new workloads, with serverless and elastic pool options. Native vector type and vector indexes. | Changes the General Purpose against Hyperscale decision. See [relational database](#/tree/relational-database). |
| SQL Managed Instance | Next-gen General Purpose is generally available | Better storage performance in the lower tier |
| PostgreSQL | Single Server retired in March 2025. Flexible server has elastic clusters. **Azure HorizonDB**, a new PostgreSQL-compatible service, became generally available in November 2026. Azure Cosmos DB for PostgreSQL is closed to new deployments. | See [databases and data stores](#/data-stores) |
| MySQL and MariaDB | MySQL Single Server retired in 2024. Azure Database for MariaDB retired in September 2025. | Flexible server only |
| Cosmos DB | The MongoDB vCore offering is Azure DocumentDB. Synapse Link is closed to new projects in favor of Fabric mirroring. | |
| Databases in Fabric | SQL database and Cosmos DB are available inside Microsoft Fabric | A new placement option for analytics-adjacent operational data |
| Blob Storage | Cold tier and smart tier are available. Legacy account kinds (general-purpose v1, BlobStorage) are retired. Customer-managed planned failover and priority replication with a service level agreement. | See [storage tier and redundancy](#/tree/storage-tier-redundancy) |
| Disks | Unmanaged disks retired in March 2026. Azure Disk Encryption retires on 15 September 2028 (use encryption at host). | |
| Synapse Analytics | No retirement date, but new work is directed to Microsoft Fabric. Synapse Data Explorer is retired. | See [analytics platform](#/tree/analytics-platform) |
| Azure Databricks | Standard tier ended; Premium only | |
| Microsoft Purview | The data governance catalog is being retired into Fabric, in maintenance mode until November 2027 | Affects governance tooling choices |

## Networking

| Change | Detail | Design impact |
|---|---|---|
| NAT gateway | A StandardV2 SKU is zone-redundant | Removes the per-zone NAT gateway pattern |
| Flow logs | NSG flow logs can no longer be created and retire on 30 September 2027. Use virtual network flow logs. | |
| VPN gateways | Non-zonal VpnGw SKUs are being consolidated into zone-redundant ones | |
| ExpressRoute | Named resiliency models (maximum, high, standard), ExpressRoute Metro, resiliency insights and validation, and a scalable gateway | Gives a vocabulary for circuit resilience. See [hybrid connectivity](#/hybrid-connectivity). |
| Virtual WAN | Routing intent, route maps, forced tunnel mode, firewall appliances and Palo Alto Networks Cloud NGFW in the hub | See [network topology](#/network-topology) |
| Virtual Network Manager | Address management, user-defined route management and security admin rules | An alternative to hand-built peering and route tables |
| Azure Firewall | Prescaling, draft and deploy for policy changes, in-place change between Standard and Premium | |
| Application Gateway | A network isolated (private-only) deployment that allows a default route to a firewall | Resolves the long-standing conflict between Application Gateway v2 and forced tunneling |
| Front Door | Front Door (classic) retires on 31 March 2027. Private Link origins now include Container Apps, API Management and Application Gateway. | |
| Content delivery | Azure CDN from Edgio is retired. Azure CDN Standard from Microsoft (classic) retires on 30 September 2027. Front Door is the content delivery network. | |
| Private connectivity | Network security perimeter is generally available | A new option beside private endpoints. See [private access](#/tree/private-access). |
| DNS | A "fallback to internet" setting for private link zones, DNS security policy with threat intelligence, and DNSSEC for public zones | Fixes a classic private endpoint failure. See [DNS design](#/dns). |
| Bastion | Developer and Premium SKUs | |

## Messaging and integration

- **Service Bus:** Geo-Replication in Premium. Availability zones are automatic in all tiers. The legacy SBMP protocol and old SDKs retired on 30 September 2026.
- **Event Grid:** Basic and Standard tiers. Namespaces add pull delivery and an MQTT broker.
- **Event Hubs:** geo-replication in Premium and Dedicated.
- **API Management:** v2 tiers, an AI gateway feature set, and the ability to expose APIs as Model Context Protocol servers. Built-in analytics retires on 15 March 2027.
- **Logic Apps:** Integration Service Environment retired in August 2024. Standard adds hybrid hosting and agent workflows.
- **BizTalk Server 2020** is the final release.
- **Azure Data Factory:** the Fabric version is positioned as the next generation.

See [messaging](#/messaging) and [integration](#/integration).

## Identity and security

- **Entra product family.** Global Secure Access (Private Access and Internet Access) is generally available. Entra Agent ID gives AI agents their own identities. Permissions Management was retired on 1 November 2025.
- **Hybrid identity.** Cloud Sync is the strategic direction. Connect Sync has a minimum version deadline in April 2027.
- **Defender for Cloud** is available in the Defender portal. The Microsoft cloud security benchmark v2 (preview) adds an AI domain.
- **Microsoft Sentinel** moves out of the Azure portal after 31 March 2027 and has a data lake tier.
- **Key management.** Dedicated HSM is retiring in favor of Azure Cloud HSM. Key Vault defaults to role-based access control for new vaults on current API versions.
- **Transport Layer Security.** TLS 1.0 and 1.1 are retired across most of the platform, with service-specific dates. App Service follows on 31 May 2027.
- **Confidential computing.** Always Encrypted with Intel SGX enclaves ends on 31 October 2027.

See [identity](#/identity), [security](#/security) and [data protection](#/data-protection).

## AI

- **Model lifecycle is short.** Under the standard lifecycle a generally available model is closed to new customers 12 months after launch and retired at 18 months. A production design needs an upgrade and re-evaluation process.
- **Capacity features.** Model router, spillover from provisioned to standard deployments, and priority processing change the capacity design options. See [AI capacity and resilience](#/tree/ai-capacity-resilience).
- **Partner models.** Anthropic Claude and other partner models are available in Foundry with their own data processing terms.
- **Retrieval.** Agentic retrieval, knowledge bases, a serverless pricing model and native document-level access control in Foundry IQ (Azure AI Search). Azure OpenAI On Your Data was retired in October 2026. See [RAG and knowledge retrieval](#/ai-rag).
- **Reference architectures.** The baseline chat architecture moved from prompt flow to Foundry Agent Service. Prompt flow retires on 20 April 2027.
- **Retired Foundry Tools.** QnA Maker, LUIS, Personalizer, Anomaly Detector and Metrics Advisor are gone. Content Moderator, Custom Vision and Image Analysis 4.0 have dates ahead.
- **Governance.** Microsoft Agent 365 and Entra Agent ID provide an inventory and identity layer for agents.
- **Copilot Studio** bills in Copilot Credits.

## Cost

- **Reservation exchanges are ending.** Reservations bought from 1 February 2027 can no longer be exchanged where a savings plan covers the service. Prefer savings plans when you need flexibility across sizes and regions. See [commitment model](#/tree/cost-commitment).
- **Savings plan for databases** now sits beside the savings plan for compute.
- **Legacy VM series reservations** cannot be bought or renewed since 1 July 2026.
- **Data transfer between availability zones is not charged.** Older cost models that add an inter-zone transfer line for zone-redundant designs overstate the cost.
- **Azure Hybrid Benefit** no longer applies to new Azure SQL Database Hyperscale databases.
- **Log Analytics** has three table plans (Analytics, Basic, Auxiliary), which changes how you size and price telemetry.
- **Emissions Impact Dashboard** retires on 31 March 2027 in favor of Carbon optimization in the Azure portal.

See [cost optimization](#/cost-optimization) and [cost levers by service](#/cost-by-service).

## Reliability, backup and operations

- **Zone redundancy by default** for Container Registry, Azure Firewall and Application Gateway v2.
- **Azure SQL failover groups:** Microsoft recommends the customer-managed failover policy.
- **Azure Backup:** soft delete is always on, immutable vaults, and vaulted backups for blobs, files, AKS, PostgreSQL and Cosmos DB.
- **Microsoft Entra Backup and Recovery** is generally available.
- **Log Analytics:** workspace replication across regions and an Auxiliary table plan for low-cost logs. The legacy Log Analytics agent retired in August 2024.
- **Application Insights:** the OpenTelemetry distro is the path forward. The classic .NET SDK retires on 31 March 2027.
- **Chaos Studio** moved to workspaces and scenarios.
- **Developer tooling:** Azure Deployment Environments retires on 22 February 2027 and Microsoft Dev Box on 18 September 2028. Managed DevOps Pools is generally available.
- **Operations agents:** Azure Copilot agents and Azure SRE Agent.

See [reliability fundamentals](#/reliability-fundamentals), [backup and recovery](#/backup-recovery) and [operations](#/operations).

## Retirement calendar

Dates still ahead as of December 2026. If a proposed design uses one of these, ask for the migration plan.

| Date | Retiring | Move to |
|---|---|---|
| 31 January 2027 | Azure Blueprints | Deployment stacks, template specs, Azure Policy |
| 22 February 2027 | Azure Deployment Environments | See the retirement guide |
| 15 March 2027 | API Management built-in analytics; Content Moderator | Azure Monitor dashboards; Content Safety |
| 31 March 2027 | Azure Cache for Redis Enterprise tiers | Azure Managed Redis |
| 31 March 2027 | Azure Front Door (classic) | Front Door Standard or Premium |
| 31 March 2027 | Cloud Services (extended support) | Scale sets, App Service, containers |
| 31 March 2027 | App Service Docker Compose | Sidecars |
| 31 March 2027 | Foundry agents (classic) | Current Foundry Agent Service |
| 31 March 2027 | Application Insights classic .NET SDK | OpenTelemetry distro |
| 31 March 2027 | Microsoft Sentinel in the Azure portal | Defender portal |
| 20 April 2027 | Prompt flow | Foundry Agent Service, Agent Framework |
| 30 April 2027 | Groundedness detection in Content Safety | Evaluators and guardrails in Foundry |
| 31 May 2027 | TLS 1.0 and 1.1 on App Service | TLS 1.2 or later |
| 1 June 2027 | AKS begins forced upgrades of unsupported clusters | Stay on a supported version or long-term support |
| 30 September 2027 | NSG flow logs | Virtual network flow logs |
| 30 September 2027 | Azure CDN Standard from Microsoft (classic) | Front Door |
| 30 September 2027 | SQL Data Sync; Automation State Configuration | See each service's guidance |
| 31 October 2027 | Always Encrypted with SGX enclaves | VBS enclaves |
| 31 March 2028 | Azure Spring Apps | Container Apps, AKS |
| 31 March 2028 | Kubenet networking in AKS | Azure CNI Overlay |
| 31 March 2028 | Netherite storage provider for Durable Functions | Durable Task Scheduler |
| 31 July 2028 | Azure Dedicated HSM (end of support) | Azure Cloud HSM |
| 15 September 2028 | Azure Disk Encryption | Encryption at host |
| 18 September 2028 | Microsoft Dev Box | Windows 365 |
| 30 September 2028 | Azure Cache for Redis Basic, Standard and Premium | Azure Managed Redis |
| 30 September 2028 | Functions Linux Consumption plan | Flex Consumption |
| 2028 to 2029 | Older VM families (Dv2, F, Fsv2, Av2, B, Dv3, Ev3) | Current generations |

> [!TIP]
> Retirement dates move and new ones are announced monthly. Azure Advisor and Azure Service Health list the retirements that affect resources you actually run. Check both before a design review and add the Microsoft Learn "what's new" page of each major service in the design to your reading.

## Sources

- [What's new in the Well-Architected Framework](https://learn.microsoft.com/en-us/azure/well-architected/whats-new)
- [Cloud design patterns](https://learn.microsoft.com/en-us/azure/architecture/patterns/)
- [What is an Azure landing zone?](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/)
- [Azure Blueprints overview and retirement](https://learn.microsoft.com/en-us/azure/governance/blueprints/overview)
- [Default outbound access in Azure](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access)
- [Azure Load Balancer SKUs](https://learn.microsoft.com/en-us/azure/load-balancer/skus)
- [Application Gateway v1 retirement](https://learn.microsoft.com/en-us/azure/application-gateway/v1-retirement)
- [Azure Front Door (classic) retirement FAQ](https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq)
- [Azure Cache for Redis retirement FAQ](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/retirement-faq)
- [Azure Functions scale and hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale)
- [Managed NGINX ingress with the application routing add-on](https://learn.microsoft.com/en-us/azure/aks/app-routing)
- [AKS legacy CNI options](https://learn.microsoft.com/en-us/azure/aks/concepts-network-legacy-cni)
- [What is AKS Automatic?](https://learn.microsoft.com/en-us/azure/aks/intro-aks-automatic)
- [API Management v2 tiers overview](https://learn.microsoft.com/en-us/azure/api-management/v2-service-tiers-overview)
- [Service Bus Geo-Replication](https://learn.microsoft.com/en-us/azure/service-bus-messaging/service-bus-geo-replication)
- [Securing internet access with routing intent in Virtual WAN](https://learn.microsoft.com/en-us/azure/virtual-wan/about-internet-routing)
- [Migrate NSG flow logs to virtual network flow logs](https://learn.microsoft.com/en-us/azure/network-watcher/nsg-flow-logs-migrate)
- [Designing ExpressRoute for resiliency](https://learn.microsoft.com/en-us/azure/expressroute/design-architecture-for-resiliency)
- [Network security perimeter concepts](https://learn.microsoft.com/en-us/azure/private-link/network-security-perimeter-concepts)
- [What is Microsoft Foundry?](https://learn.microsoft.com/en-us/azure/foundry/what-is-foundry)
- [Deployment types for Foundry Models](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types)
- [What's new in Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/whats-new)
- [Azure OpenAI model retirements](https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirements)
- [What is Microsoft Entra Agent ID?](https://learn.microsoft.com/en-us/entra/agent-id/what-is-microsoft-entra-agent-id)
- [Mandatory multifactor authentication for Azure](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-mandatory-multifactor-authentication)
- [Azure AD B2C FAQ](https://learn.microsoft.com/en-us/azure/active-directory-b2c/faq)
- [Azure DocumentDB release notes](https://learn.microsoft.com/en-us/azure/documentdb/release-notes)
- [Azure HorizonDB release notes](https://learn.microsoft.com/en-us/azure/horizondb/release-notes/release-notes)
- [Azure SQL Database vCore service tiers](https://learn.microsoft.com/en-us/azure/azure-sql/database/service-tiers-sql-database-vcore)
- [How to choose a key management solution](https://learn.microsoft.com/en-us/azure/security/fundamentals/key-management-choose)
- [Azure VM size retirements](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/lifecycle/retirements-and-capacity-restrictions)
- [What's new in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/whats-new)
- [Exchanges and refunds for Azure Reservations](https://learn.microsoft.com/en-us/azure/cost-management-billing/reservations/exchange-and-refund-azure-reservations)
- [What is Azure savings plan for compute?](https://learn.microsoft.com/en-us/azure/cost-management-billing/savings-plan/savings-plan-compute-overview)
- [Azure Spring Apps retirement announcement](https://learn.microsoft.com/en-us/azure/spring-apps/basic-standard/retirement-announcement)
