# Security architecture

This page helps you decide which security controls a workload needs at each layer, which Microsoft Defender for Cloud plans and monitoring services to enable, and how to judge the trade-offs a proposed design makes between security and reliability, cost, performance and operations.

## Start from the Well-Architected security pillar

The Azure Well-Architected Framework security pillar is the reference to review against. Its design principles are: plan your security readiness, design to protect confidentiality, design to protect integrity, design to protect availability, and sustain and evolve your security posture. The checklist has twelve items.

| Code | Recommendation | Where this guide covers it |
| --- | --- | --- |
| SE:01 | Establish a security baseline | This page, and [Governance and landing zones](#/governance-landing-zones) |
| SE:02 | Align a secure development lifecycle throughout the software development lifecycle | Application security, below |
| SE:03 | Classify and consistently apply sensitivity and information type labels | [Data protection and key management](#/data-protection) |
| SE:04 | Create intentional segmentation and perimeters | Segmentation strategy, below |
| SE:05 | Implement strict, conditional and auditable identity and access management | [Identity with Microsoft Entra](#/identity) |
| SE:06 | Isolate, filter and control network traffic | [Network security and inspection](#/network-security), [Private connectivity to PaaS](#/private-connectivity) |
| SE:07 | Encrypt data by using modern, industry-standard methods | [Data protection and key management](#/data-protection) |
| SE:08 | Harden all workload components | Hardening and patching, below |
| SE:09 | Protect application secrets | [Data protection and key management](#/data-protection) |
| SE:10 | Implement a holistic monitoring strategy | Logging and audit design, below |
| SE:11 | Establish a comprehensive testing regimen | Application security, below |
| SE:12 | Define and test effective incident response procedures | Incident response readiness, below |

The full checklist and the other pillars are summarized in [Well-Architected Framework](#/waf-overview).

## Zero Trust in practice

Zero Trust has three principles. In a review, translate each into a concrete check.

| Principle | What it means in an Azure design | Reject when you see |
| --- | --- | --- |
| Verify explicitly | Every call is authenticated with Microsoft Entra ID and authorized with role-based access control (RBAC). Service-to-service calls use managed identities. User access goes through Conditional Access | Shared keys, connection strings with passwords, "it is on the private network so it does not need authentication" |
| Use least privilege | Narrow role scope, data plane roles, just-in-time elevation with Privileged Identity Management (PIM), separate deployment and runtime identities | Contributor or Owner for runtime identities, standing administrator access to production |
| Assume breach | Segmentation limits blast radius. Logs leave the workload. Detection and response are designed, not assumed. Secrets can be rotated quickly | One flat network, one subscription for everything, logs stored only next to the workload, no tested response plan |

A private network is a layer, not a substitute for identity. A design that removes public endpoints but keeps key-based authentication has moved the perimeter without verifying anything.

## Shared responsibility

Responsibility shifts with the service model, and three things stay with you in every model: your data, your identities, and your configuration.

- **Infrastructure as a service (IaaS):** you own the operating system, network controls and everything above.
- **Platform as a service (PaaS):** Microsoft owns the operating system and platform. Network controls and application security are shared. Most findings in PaaS designs are configuration: public endpoints left open, local authentication left on, diagnostic logs not collected.
- **Software as a service (SaaS):** you own identity, device and data governance.
- **AI workloads** add three layers: AI platform, AI application and AI usage. On a PaaS model service the platform safety system is Microsoft's job. The application's own safety system, grounding data permissions and user access are yours. See [AI workload architecture](#/ai-architecture).

## Threat modeling

Do it at design time, before the architecture is fixed, and revisit it when the design changes. The Well-Architected guidance is to make threat modeling a design discipline and to use an industry method such as STRIDE.

| STRIDE category | Question for each component and data flow | Typical Azure mitigation |
| --- | --- | --- |
| Spoofing | Can a caller pretend to be someone else? | Entra authentication, managed identities, mutual Transport Layer Security (TLS) |
| Tampering | Can data or code be changed in transit or at rest? | TLS, immutability, signed artifacts, ledger features |
| Repudiation | Can an actor deny an action? | Audit logs exported off the workload, Entra sign-in logs |
| Information disclosure | Can data leak? | Encryption, private endpoints, data plane RBAC, masking |
| Denial of service | Can the component be exhausted? | DDoS protection, rate limiting, autoscale limits, quotas |
| Elevation of privilege | Can an actor gain rights they should not have? | Least privilege, PIM, constrained role assignment, network segmentation |

**Tools:**

- **Microsoft Threat Modeling Tool.** A free Windows desktop app with STRIDE-based threat generation and Azure templates.
- **SecureDesignStudio.** An open-source, browser-based workspace that runs on Windows, macOS and Linux. It is not covered by a Microsoft product support contract.

**In a review:** ask to see the threat model. If none exists, the data flow diagram and trust boundaries are the minimum. An architecture diagram with no trust boundaries has not been threat modeled.

## Segmentation strategy

Segment on three perimeters. A good design uses all three, so that failure of one does not expose everything.

| Perimeter | Mechanism | What it limits |
| --- | --- | --- |
| Identity | Separate identities per component, role scope, Conditional Access, PIM | What a compromised credential can do |
| Network | Virtual networks, subnets, network security groups, private endpoints, firewalls, network security perimeter for PaaS | Which paths exist between components and to the internet |
| Resource | Management groups, subscriptions, resource groups, separate Key Vaults and storage accounts per workload and environment | What a mistake or a compromised administrator in one scope can reach |

- The subscription is the strongest resource boundary for policy, quota and RBAC. Production and non-production belong in different subscriptions.
- Segment by workload first, then by tier inside the workload. Do not build one shared "database subnet" for all applications.
- Network design detail is in [Network security and inspection](#/network-security) and [Private connectivity to PaaS](#/private-connectivity). Subscription design and Azure Policy are in [Governance and landing zones](#/governance-landing-zones).

## Controls by layer

| Layer | Primary Azure control | Alternatives or additions |
| --- | --- | --- |
| Identity | Microsoft Entra ID with Conditional Access, managed identities, Azure RBAC, PIM | Workload identity federation for external platforms. Microsoft Entra Domain Services or domain controllers for legacy protocols |
| Network | Private endpoints, network security groups, Azure Firewall, Azure DDoS Protection | Network virtual appliances, network security perimeter, Microsoft Entra Private Access for user access |
| Edge | Azure Web Application Firewall on Azure Front Door or Application Gateway | Application Gateway for Containers, third-party web application firewalls |
| Compute | Trusted launch, Azure Update Manager, Defender for Servers, Defender for Containers | Confidential VMs, Azure Bastion for administration, hotpatch |
| Data | Encryption at rest with platform-managed or customer-managed keys, TLS 1.2 or later, Azure Key Vault, data plane RBAC | Key Vault Managed HSM, Always Encrypted, immutability, Microsoft Purview |
| Application | Secure development lifecycle, GitHub Code Security and Secret Protection, API Management with Defender for APIs | Third-party scanning tools, Defender for Cloud DevOps security |
| Operations | Microsoft Defender for Cloud, Azure Monitor diagnostic settings, Microsoft Sentinel, Defender XDR | Third-party security information and event management through Event Hubs export |

## Microsoft cloud security benchmark and service baselines

The Microsoft cloud security benchmark (MCSB) is the control framework that Defender for Cloud assesses by default.

- **Current version:** MCSB v2 is in preview and supersedes v1. It has twelve control domains, adds an Artificial Intelligence Security domain, and ships with several hundred Azure Policy built-in definitions. It can be enabled from the regulatory compliance dashboard. Defender for Cloud still assesses v1 by default.
- **Domains in v2:** network security, identity management, privileged access, data protection, asset management, logging and threat detection, incident response, posture and vulnerability management, endpoint security, backup and recovery, DevOps security, artificial intelligence security.
- **Security baselines per service** apply the benchmark to one Azure service (for example the Azure SQL baseline). They are available for Azure only and are still written against MCSB v1. Baselines for v2 are not yet available.

**How to use them in a review:** for each PaaS service in the design, open its security baseline and check the handful of controls that are customer responsibility: network isolation, local authentication, customer-managed keys, diagnostic logs, Defender plan. This is faster and more defensible than a custom checklist.

## Microsoft Defender for Cloud

Defender for Cloud is Microsoft's cloud-native application protection platform. It has three parts: cloud security posture management (CSPM), cloud workload protection (the Defender plans) and DevOps security. It covers Azure, Amazon Web Services, Google Cloud and on-premises machines through Azure Arc.

> [!CHANGED]
> Defender for Cloud is now integrated into the Microsoft Defender portal (generally available since May 2026). Plan management from the Defender portal is in preview and introduces a different billing model based on Defender Workload Units, a single consolidated databases plan and per-node container billing. Check which billing model a subscription is on before estimating cost. The Azure portal experience remains for onboarding other clouds.

### Foundational CSPM or Defender CSPM?

| | Foundational CSPM | Defender CSPM |
| --- | --- | --- |
| Cost | Free | Paid, per billable resource |
| Secure score, recommendations, asset inventory, MCSB assessment | Yes | Yes |
| Attack path analysis and cloud security explorer | No | Yes |
| Agentless VM, container and secrets scanning | No | Yes |
| Regulatory compliance standards beyond MCSB, governance rules, custom recommendations | No | Yes |
| Data security posture management (sensitive data discovery) | No | Yes |
| AI security posture management, API security posture | No | Yes |
| External attack surface insights, internet exposure analysis | No | Yes |

- **Choose foundational** for sandboxes and low-value subscriptions. It is always on.
- **Choose Defender CSPM** for subscriptions that hold production or sensitive data. Attack path analysis is the feature that turns thousands of recommendations into a short list that matters.
- **Cost model:** billed per billable resource: VMs and scale set instances, storage accounts, database servers, and since 2026 web apps, function apps, container apps and container instances. Deallocated VMs are excluded. The billable set has grown over time, so re-check estimates made before 2026.

### Workload protection plans

Billing units below are the classic per-plan units. Confirm against the pricing page, because the Defender portal model differs.

| Plan | What it adds | Billing unit | Enable when |
| --- | --- | --- | --- |
| Defender for Servers Plan 1 | Microsoft Defender for Endpoint integration (endpoint detection and response), software inventory, agent-based vulnerability scanning | Per server per hour | Every server needs endpoint detection and you have no other tool |
| Defender for Servers Plan 2 | Plan 1 plus agentless vulnerability, malware and secrets scanning, file integrity monitoring, just-in-time VM access, DNS and network threat alerts, premium vulnerability management, a daily free log ingestion allowance per node | Per server per hour | Production servers, regulated workloads, or when you need file integrity monitoring or just-in-time access |
| Defender for Containers | Registry image vulnerability assessment, Kubernetes posture, runtime threat detection through a sensor, binary drift detection, gated deployment | Per vCPU of cluster nodes (classic model). Per node in the Defender portal model | Any production Kubernetes cluster or registry feeding one |
| Defender for Azure SQL Databases | Vulnerability assessment and advanced threat protection | See pricing page. The Defender portal model has one consolidated databases plan billed per instance | Production Azure SQL |
| Defender for SQL servers on machines | The same for SQL Server on VMs and Arc-enabled machines | See pricing page | SQL Server on IaaS |
| Defender for open-source relational databases | Threat detection for Azure Database for PostgreSQL and MySQL flexible servers | See pricing page | Production PostgreSQL or MySQL |
| Defender for Azure Cosmos DB | Threat detection for Azure Cosmos DB for NoSQL | See pricing page | Internet-reachable or sensitive Cosmos DB for NoSQL accounts |
| Defender for Storage | Activity anomaly detection, sensitive data threat detection, optional malware scanning on upload and on demand | Per storage account. Malware scanning is an add-on per GB scanned, with a configurable monthly cap | Accounts that accept uploads from outside the trust boundary or hold sensitive data |
| Defender for App Service | Threat detection for apps and the platform, dangling DNS detection | Per compute instance | Internet-facing App Service apps |
| Defender for Key Vault | Detects unusual access to vaults | Per vault (fixed pricing model) | All production vaults. Low cost for high signal |
| Defender for Resource Manager | Detects suspicious management operations | Per subscription (fixed pricing model) | All production subscriptions |
| Defender for APIs | Inventory, posture and threat detection for APIs published in Azure API Management | Subscription-level plan tiers by API call volume | APIs exposed to partners or the internet |
| Defender for AI Services | Threat protection for AI services: jailbreak attempts, data leakage, credential theft, using Prompt Shields signals | Token-based, text tokens only. See pricing page | Production generative AI applications |
| Defender for DNS | Suspicious DNS activity alerts | Not available as a new standalone plan | New subscriptions get these alerts through Defender for Servers Plan 2 |

> [!NOTE]
> Legacy plans for Azure Kubernetes Service (AKS), Azure Container Registry, DNS, and the per-transaction versions of the Key Vault and Resource Manager plans can no longer be newly enabled (since July 2026). Adaptive application controls and adaptive network hardening are deprecated. Defender for Servers no longer depends on the Log Analytics agent, which was retired in August 2024.

### Which plans for which workload

| Workload shape | Minimum to expect | Add for sensitive or regulated workloads |
| --- | --- | --- |
| Any production subscription | Foundational CSPM, Defender for Resource Manager, Defender for Key Vault | Defender CSPM |
| Web app on App Service with Azure SQL | Defender for App Service, Defender for Azure SQL Databases | Defender for Storage with malware scanning if users upload files |
| VM-based application | Defender for Servers Plan 1 | Plan 2 for agentless scanning, file integrity monitoring and just-in-time access |
| Kubernetes platform | Defender for Containers | Gated deployment in deny mode, Defender CSPM for attack paths across cluster and cloud |
| API platform | Defender for APIs on externally exposed APIs | Defender CSPM API posture |
| Data platform | Defender for Storage, database plans for each engine | Defender CSPM data security posture, Microsoft Purview |
| Generative AI application | Defender for AI Services, Defender for Storage on grounding data | Defender CSPM AI security posture |

### Servers Plan 1 or Plan 2?

Plan 1 is endpoint detection and response. Plan 2 adds the cloud-specific features. Choose Plan 2 when you need any of: agentless scanning (no agent performance impact, covers machines where the agent is broken), file integrity monitoring for a compliance regime, just-in-time VM access, or the free ingestion allowance to offset security event logging. Plan 2 also waives the Azure Update Manager charge for Arc-enabled servers. Plan 1 can be enabled per resource. Plan 2 cannot.

- **Cost model:** every plan is priced by resource count or volume, so cost scales with the estate, not with incidents. The common overspend is enabling every plan at management group level, including on development subscriptions with many short-lived VMs and storage accounts.
- **Field experience:** enable plans with Azure Policy so that new subscriptions are covered, and exclude sandboxes deliberately instead of forgetting them.

## Microsoft Sentinel and Defender XDR

| | Microsoft Defender XDR | Microsoft Sentinel |
| --- | --- | --- |
| What it is | Extended detection and response across Microsoft security products | Cloud-native security information and event management (SIEM) with automation |
| Signals | Defender for Endpoint, Office 365, Identity, Cloud Apps, Defender for Cloud, Entra ID Protection and other Microsoft sources you have licensed | Any source: Azure, Microsoft 365, other clouds, firewalls, custom applications, through connectors |
| Strength | Built-in correlation and automatic attack disruption with no rule writing | Custom analytics rules, long retention, hunting across all sources, playbooks |
| Retention | Advanced hunting over a short window of raw data (30 days as documented) | Analytics tier up to two years, data lake tier up to twelve years |
| Cost model | Included with the Defender product licenses | Per GB ingested, pay-as-you-go or commitment tiers, plus data lake meters |

**They are not alternatives.** Defender XDR correlates Microsoft's own signals. Sentinel adds everything else, long retention and custom detection. Once a Sentinel workspace is onboarded to the Defender portal, incidents are created by the Defender XDR correlation engine and both products share one queue.

> [!CHANGED]
> - Microsoft Sentinel will no longer be supported in the Azure portal after March 31, 2027 and will be available only in the Microsoft Defender portal. The date was moved from July 2026. New customers since July 2025 are onboarded to the Defender portal directly.
> - Sentinel does not require Defender XDR or a Microsoft 365 E5 license to run in the Defender portal.
> - The **Microsoft Sentinel data lake** is generally available. It adds a low-cost data lake tier alongside the analytics tier.

### Sentinel tiers and cost model

- **Analytics tier:** full query performance, analytics rules and alerts. Billed per GB ingested. Pay-as-you-go is the default and commitment tiers start at 100 GB per day. Retention is extensible up to two years.
- **Data lake tier:** cheap storage for high-volume, low-signal logs and long retention, up to twelve years. Billed on separate meters: ingestion and processing per GB, storage per GB per month, queries per GB scanned, and compute hours for advanced analytics such as notebooks. Analytics tier data is mirrored to the lake tier as a single copy of the data. Auxiliary logs are folded into this tier after onboarding.
- **Free sources:** Azure activity logs, Office 365 audit logs and alerts from Defender products are free to ingest. Raw logs from those products are charged.

**Design decisions:**

- Send high-value security logs (sign-ins, audit, alerts, firewall denies) to the analytics tier. Send verbose logs (network flow, storage read logs, verbose firewall allows) to the data lake tier and promote data with scheduled query jobs when needed.
- Field experience: prefer one Sentinel workspace per tenant, separate from operational Log Analytics workspaces, unless data residency or billing separation forces more.
- Customer-managed keys are not fully supported for the data lake. Check this against regulatory requirements before committing.
- If Log Analytics query access is restricted to private endpoints, some Defender portal experiences cannot query the data.

## Logging and audit design

| Log source | Platform retention | Where to send it | Notes |
| --- | --- | --- | --- |
| Azure activity log (control plane) | 90 days | Log Analytics workspace through a subscription diagnostic setting | Free to ingest. It is not an authentication log |
| Resource logs (data plane) | Not collected by default | Diagnostic settings to Log Analytics, Storage, Event Hubs or a partner | Up to five diagnostic settings per resource. This is the gap most designs leave |
| Microsoft Entra sign-in and audit logs | 7 days with Free, 30 days with P1 or P2 | Diagnostic settings to Log Analytics or Sentinel | Include non-interactive, service principal and managed identity sign-in logs |
| Microsoft Graph activity logs | Not retained unless exported | Diagnostic settings | Needs Entra ID P1 or P2 |
| Guest operating system and application logs | None | Azure Monitor Agent with data collection rules, Application Insights | Scrub secrets and personal data before logging |

**Log Analytics retention:** tables default to 30 days of interactive retention (90 days for Microsoft Sentinel and Application Insights tables), extensible to 730 days, with total retention up to twelve years using long-term retention. Table plans (Analytics, Basic, Auxiliary or Lake) trade query capability for ingestion cost.

**Design rules:**

- Enforce diagnostic settings with Azure Policy. A design that relies on teams remembering to enable them will have gaps.
- Store security logs outside the workload's blast radius: a separate subscription, with access the workload team does not administer.
- Decide retention from the regulation or the incident investigation window, then pick the cheapest tier that meets it.
- Log Key Vault, storage and database data plane operations for any sensitive workload. Without them you cannot answer "what did the attacker read".
- Monitoring strategy and tooling are covered further in [Operational excellence](#/operations).

## Application security

### Edge and API protection

- **Azure Web Application Firewall (WAF)** runs on Azure Front Door, Application Gateway and Application Gateway for Containers. Use the current Default Rule Set (DRS 2.2 is the recommended version on Application Gateway). On Front Door, managed rule sets need the Premium tier. Standard supports custom rules only. Application Gateway for Containers supports a narrower set of managed rules.
- Start in detection mode, tune exclusions, then switch to prevention. A WAF left in detection mode is a logging device.
- **Azure DDoS Protection** has two tiers. IP Protection is billed per protected public IP. Network Protection is billed per block of protected IPs and adds rapid response support, cost protection and a WAF discount.
- **APIs:** put API Management in front of APIs for authentication, throttling and schema validation, and enable Defender for APIs on externally exposed ones.
- Choosing between edge services is covered in [Load balancing and application delivery](#/load-balancing) and the [edge protection tree](#/tree/edge-protection).

> [!CHANGED]
> Application Gateway V1 was retired on April 28, 2026. Older Core Rule Set versions are labeled legacy.

### Secure development lifecycle

SE:02 asks for security at every stage: threat modeling in design, secure coding, security testing in the pipeline, hardened build infrastructure and protection of code in production.

- **GitHub Advanced Security** has been sold as two products since April 1, 2025: **GitHub Secret Protection** (secret scanning and push protection) and **GitHub Code Security** (code scanning with CodeQL, dependency review). Both are billed per active committer. The same two products exist for Azure DevOps Services.
- **Defender for Cloud DevOps security** gives a single view across GitHub, Azure DevOps and GitLab. Code-to-cloud mapping and pull request annotations need Defender CSPM.
- **Minimum pipeline gates:** secret scanning with push protection, dependency scanning, static analysis on pull requests, infrastructure as code scanning, and no long-lived deployment secrets (use workload identity federation, see [Identity with Microsoft Entra](#/identity)).
- **Testing (SE:11):** penetration tests and simulated attacks on a schedule and after major changes, not only before the first release.

### Software supply chain and container images

- Build from a private registry with pinned base images. Rebuild on base image updates.
- **Scan:** Defender for Containers assesses images in Azure Container Registry and rescans recently pushed or pulled images daily.
- **Sign:** use Notary Project signatures (Notation) with keys in Key Vault or with Azure Artifact Signing (formerly Trusted Signing). Docker Content Trust is deprecated in Azure Container Registry: it cannot be enabled on new registries since May 31, 2026 and is removed on March 31, 2028.
- **Admit:** enforce at deployment with Defender for Containers gated deployment or Azure Policy for Kubernetes. Image Integrity on Azure Kubernetes Service is still in preview and supports audit only.
- Container Registry continuous patching and quarantine are in preview. Do not make a production control depend on them.
- More in [Containers: AKS, Container Apps and more](#/containers).

## Secrets management

Prefer no secret at all (managed identity). Where one must exist, it lives in Key Vault, is read at run time with a managed identity, and has an owner and a rotation process. Details are in [Data protection and key management](#/data-protection).

## Hardening and patching

- **Trusted launch** (secure boot and virtual trusted platform module) is the default for new generation 2 VMs and scale sets and costs nothing extra. Do not turn it off without a reason.
- **Azure Update Manager** assesses and schedules operating system updates for Azure VMs and Arc-enabled servers, with maintenance configurations, dynamic scopes and pre and post events. It has no dependency on Log Analytics or Azure Automation. It is free for Azure VMs. Arc-enabled servers are charged per server unless covered by Defender for Servers Plan 2, Extended Security Updates or certain Windows Server licensing.
- **Hotpatch** installs security updates without a reboot in most months. It is available on Windows Server Datacenter: Azure Edition (2022 and 2025) and on Arc-connected Windows Server 2025 Standard and Datacenter. Since May 19, 2026 the Arc-enabled option carries no additional charge.
- **Platform services:** choose PaaS and let Microsoft patch the operating system. For AKS, enable node image auto-upgrade and plan Kubernetes version upgrades.
- **Remove what is not needed:** disable local authentication, public network access, legacy protocols and unused endpoints on every PaaS resource. The service security baseline lists them.

## Privileged access

| Need | Control | Notes |
| --- | --- | --- |
| Elevation to Azure or Entra roles | Privileged Identity Management | Needs Entra ID P2 or ID Governance. Eligible, time-bound, with approval for the highest roles |
| Shell access to VMs without public IPs | Azure Bastion | Developer (free, shared, one connection), Basic, Standard (native client, scaling) and Premium (session recording, private-only deployment) |
| Close management ports until needed | Just-in-time VM access | Needs Defender for Servers Plan 2. Works with network security groups and Azure Firewall classic rules, not Firewall Policy |
| Sign in to VMs with corporate identity | Microsoft Entra login for Windows and Linux VMs | Uses Azure roles (Virtual Machine Administrator Login or User Login). Removes local account sprawl |
| Administer from a trusted device | Conditional Access device compliance, privileged access workstations | See [Identity with Microsoft Entra](#/identity) |

**Field experience:** in a PaaS-first design, most privileged access is to the control plane, not to servers. PIM plus Conditional Access matters more than Bastion.

## Confidential computing options

Confidential computing protects data while it is being processed, using hardware-based trusted execution environments. Use it when the threat model includes the cloud operator or a compromised host, or when a regulation requires it.

| Option | Status | Use for |
| --- | --- | --- |
| Confidential VMs (AMD SEV-SNP, Intel TDX) | Generally available | Lift-and-shift of whole VMs with no code change |
| Confidential GPU VMs | Generally available | Protected AI inferencing and training |
| Confidential containers on Azure Container Instances | Generally available | Container-level isolation with attested policies |
| Confidential VM node pools on AKS | Generally available | Kubernetes workloads on confidential nodes |
| Confidential containers on AKS | Preview | Pod-level isolation. Do not plan production on it |
| Application enclaves (Intel SGX) | Specialized and winding down | Existing enclave applications only. Older SGX VM series are retired or have retirement dates |
| Always Encrypted with secure enclaves, Azure confidential ledger, Managed HSM | Generally available | Data services that use confidential computing internally |

Selection guidance and limitations are in [Data protection and key management](#/data-protection).

## Incident response readiness

SE:12 asks for response procedures that are defined and tested. In a design review, check readiness, not the plan document.

- A named owner and an on-call route for security alerts from this workload.
- Alerts from Defender for Cloud and Sentinel reach that route, with severity mapped to confidentiality, integrity and availability impact.
- Containment actions are prepared: revoke sessions, rotate keys and secrets, isolate a subnet or VM, disable an identity, block an IP at the WAF.
- Logs needed for investigation exist, are retained long enough and are readable by responders.
- Recovery uses the same mechanisms as disaster recovery (DR), with a check that backups are clean before restore. See [Backup and recovery](#/backup-recovery).
- Communication and regulatory notification deadlines are known.
- The procedure has been rehearsed.

## Security for AI workloads

AI applications add prompt injection, data leakage through grounding, model and agent identity, and content safety to the threat model. The controls are in [AI workload architecture](#/ai-architecture) and the [AI security and isolation tree](#/tree/ai-security-isolation). From this page, the relevant pieces are Defender for AI Services, Defender CSPM AI security posture, the AI domain in MCSB v2, and identity passthrough in [Identity with Microsoft Entra](#/identity).

## Security trade-offs

Every control costs something in another pillar. A design that claims no trade-off has not looked.

| Pillar | What security costs | Concrete example | How to reduce the cost |
| --- | --- | --- | --- |
| Reliability | New critical dependencies and more ways to misconfigure | Forced tunneling through one firewall: a rule error or source network address translation port exhaustion takes down every workload behind it | Zone-redundant firewall, change control with testing, health probes excluded from inspection |
| Reliability | Key and identity dependencies | Customer-managed key vault unreachable or key disabled: the database becomes inaccessible | Purge protection, vault per region, alerts on key access failures, see [Data protection and key management](#/data-protection) |
| Reliability | Rotation events | Certificate or secret rotation causes transient failures in clients that cache | Versionless references, overlap periods, clients that reload |
| Cost | Premium tiers and dedicated resources | Private endpoints, WAF, Premium Front Door, Defender plans and hardware security modules across every environment | Tier controls by classification. Use the [security controls tree](#/tree/security-controls) |
| Cost | Log volume | Verbose resource logs in the analytics tier for years | Data lake tier for high-volume logs, sampling, shorter interactive retention |
| Cost | Lower density | A subscription, network and cluster per workload | Segment by risk, share platform services where the blast radius is acceptable |
| Performance | Inspection latency | TLS inspection and WAF add latency to every request. Content safety filters add latency to every model call | Inspect at one layer, not three. Exclude trusted internal paths deliberately |
| Performance | Encryption overhead | Always Encrypted limits query types. Double encryption adds compute | Encrypt selectively by column sensitivity |
| Performance | Extra hops | Private endpoint plus firewall plus proxy on a chatty path | Co-locate chatty tiers, review which hops add value |
| Operations | Slower emergency access | Just-in-time activation with approval at night during an incident | Emergency access procedure, tested break-glass path |
| Operations | Reduced observability | Data masking and strict log scrubbing hide what engineers need to debug | Structured logging with correlation IDs, controlled access to unmasked data |
| Operations | Slower delivery | Mandatory security gates and change approval on every deployment | Automate gates in the pipeline, risk-tier the approvals |

> [!TRADEOFF]
> The most common over-correction is applying the highest control tier to every workload. It multiplies cost and operational friction, and teams respond with exceptions that are less safe than a proportionate baseline would have been. Tier the controls by data sensitivity and exposure.

{{tree:security-controls}}

## Common mistakes

- Private endpoints added while key-based or local authentication stays enabled on the same service.
- Public network access left enabled "temporarily" on storage, Key Vault or databases.
- No resource logs. Only the activity log is collected, so data access cannot be investigated.
- Logs stored in the workload's own subscription under the workload team's control.
- WAF deployed and left in detection mode.
- Defender for Cloud enabled on production but not on the subscription that holds shared services, registries or identity infrastructure.
- Every Defender plan enabled everywhere with no cost estimate, then disabled wholesale when the bill arrives.
- Sentinel fed every log at analytics tier with no retention design.
- A single hub firewall as the only control, with flat networks behind it.
- Bastion or just-in-time access missing, with management ports opened by a network security group rule to "office IPs".
- Pipeline with Owner rights and stored secrets.
- Container images pulled from public registries at deploy time, unsigned and unscanned.
- Threat model absent, or written after the design was approved.
- Designs that still name retired or legacy items: the Log Analytics agent, Application Gateway V1, Docker Content Trust, Sentinel in the Azure portal as a long-term plan.
- Incident response delegated to "the security team" with no workload contact and no rehearsal.

> [!REVIEW]
> Questions to ask when reviewing security in a design:
> - What is the data classification, and which control tier follows from it?
> - Where are the trust boundaries, and what is the threat model for each crossing?
> - How does each component authenticate to each other component? Where is local or key-based authentication still enabled, and why?
> - Which endpoints are reachable from the internet? What sits in front of each?
> - What limits the blast radius if this identity, this subnet or this subscription is compromised?
> - Which Defender for Cloud plans are enabled on which subscriptions, and who triages the alerts?
> - Which logs are collected, where do they go, how long are they kept, and who can delete them?
> - How are operating systems, node images and base container images patched, and how fast?
> - How do administrators get privileged access, and how is it time-limited and recorded?
> - What does the pipeline scan for, and what identity does it deploy with?
> - Which security controls are on the request path, and what happens to the workload when each one fails?
> - What is the containment action if a secret or key leaks, and how long does rotation take?
> - Has the incident response procedure for this workload been exercised?

## Sources

- [Well-Architected Framework: security design principles](https://learn.microsoft.com/en-us/azure/well-architected/security/principles)
- [Well-Architected Framework: design review checklist for security](https://learn.microsoft.com/en-us/azure/well-architected/security/checklist)
- [Well-Architected Framework: security trade-offs](https://learn.microsoft.com/en-us/azure/well-architected/security/tradeoffs)
- [Well-Architected Framework: securing a development lifecycle](https://learn.microsoft.com/en-us/azure/well-architected/security/secure-development-lifecycle)
- [Well-Architected Framework: monitoring and threat detection](https://learn.microsoft.com/en-us/azure/well-architected/security/monitor-threats)
- [Well-Architected Framework: incident response](https://learn.microsoft.com/en-us/azure/well-architected/security/incident-response)
- [Zero Trust overview](https://learn.microsoft.com/en-us/security/zero-trust/zero-trust-overview)
- [Shared responsibility in the cloud](https://learn.microsoft.com/en-us/azure/security/fundamentals/shared-responsibility)
- [AI shared responsibility model](https://learn.microsoft.com/en-us/azure/security/fundamentals/shared-responsibility-ai)
- [Microsoft threat modeling tools](https://learn.microsoft.com/en-us/azure/security/develop/threat-modeling-tool)
- [Microsoft cloud security benchmark v2 (preview) overview](https://learn.microsoft.com/en-us/security/benchmark/azure/overview)
- [Security baselines for Azure overview](https://learn.microsoft.com/en-us/security/benchmark/azure/security-baselines-overview)
- [What is Microsoft Defender for Cloud?](https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-cloud-introduction)
- [Cloud security posture management](https://learn.microsoft.com/en-us/azure/defender-for-cloud/concept-cloud-security-posture-management)
- [Defender for Servers overview](https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-servers-overview)
- [Defender for Containers overview](https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-containers-introduction)
- [Defender for Storage overview](https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-storage-introduction)
- [Defender for APIs overview](https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-apis-introduction)
- [Threat protection for AI services](https://learn.microsoft.com/en-us/azure/defender-for-cloud/ai-threat-protection)
- [Defender for DNS overview](https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-dns-introduction)
- [Defender for Cloud in the Defender portal](https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-portal/defender-for-cloud-defender-portal)
- [Plan management changes in the Defender portal](https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-portal/plan-management-changes-defender-portal)
- [What's new in Defender for Cloud](https://learn.microsoft.com/en-us/azure/defender-for-cloud/release-notes)
- [Just-in-time machine access](https://learn.microsoft.com/en-us/azure/defender-for-cloud/just-in-time-access-overview)
- [What is Microsoft Sentinel?](https://learn.microsoft.com/en-us/azure/sentinel/overview)
- [Microsoft Sentinel in the Microsoft Defender portal](https://learn.microsoft.com/en-us/azure/sentinel/microsoft-sentinel-defender-portal)
- [Microsoft Sentinel data lake overview](https://learn.microsoft.com/en-us/azure/sentinel/datalake/sentinel-lake-overview)
- [Plan costs and understand Microsoft Sentinel pricing and billing](https://learn.microsoft.com/en-us/azure/sentinel/billing)
- [What is Microsoft Defender XDR?](https://learn.microsoft.com/en-us/defender-xdr/microsoft-365-defender)
- [Azure activity log](https://learn.microsoft.com/en-us/azure/azure-monitor/platform/activity-log)
- [Diagnostic settings in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/data-collection/diagnostic-settings)
- [Manage data retention in a Log Analytics workspace](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-retention-configure)
- [Microsoft Entra data retention](https://learn.microsoft.com/en-us/entra/identity/monitoring-health/reference-reports-data-retention)
- [What is Azure Web Application Firewall?](https://learn.microsoft.com/en-us/azure/web-application-firewall/overview)
- [Azure DDoS Protection tier comparison](https://learn.microsoft.com/en-us/azure/ddos-protection/ddos-protection-sku-comparison)
- [Configure GitHub Advanced Security for Azure DevOps](https://learn.microsoft.com/en-us/azure/devops/repos/security/configure-github-advanced-security-features)
- [Sign and verify container images in Azure Container Registry](https://learn.microsoft.com/en-us/azure/container-registry/overview-sign-verify-artifacts)
- [Docker Content Trust deprecation in Azure Container Registry](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-content-trust-deprecation)
- [About Azure Update Manager](https://learn.microsoft.com/en-us/azure/update-manager/overview)
- [Hotpatch for Windows Server](https://learn.microsoft.com/en-us/windows-server/get-started/hotpatch)
- [Hotpatching on Azure Arc-enabled machines](https://learn.microsoft.com/en-us/azure/update-manager/manage-hot-patching-arc-machines)
- [Trusted launch for Azure virtual machines](https://learn.microsoft.com/en-us/azure/virtual-machines/trusted-launch)
- [Azure Bastion SKU comparison](https://learn.microsoft.com/en-us/azure/bastion/bastion-sku-comparison)
- [Azure confidential computing products](https://learn.microsoft.com/en-us/azure/confidential-computing/overview-azure-products)
