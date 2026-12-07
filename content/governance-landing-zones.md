# Governance and landing zones

Use this page to work out where a workload should land in an Azure estate, which platform guardrails will shape its design, and who owns what between the platform team and the workload team. It covers the Cloud Adoption Framework (CAF), Azure landing zones, subscription design, Azure Policy, role-based access control (RBAC) scoping and resource organization.

## Why a workload architect needs this

Most rejected designs in an enterprise are not wrong on architecture. They are wrong for the estate: they assume a public endpoint that policy denies, an address range nobody allocated, a region that is not on the allowlist, or a private DNS zone the team has no rights to edit. The Well-Architected Framework (WAF) treats these as platform constraints that a workload must design within, and names typical ones: resource allowlists, configuration mandates, region allowlists, limited platform support outside business hours, patching requirements, a fixed hub-and-spoke implementation that dictates DNS and private endpoint design, and supply chain controls.

The practical rule: read the landing zone before you draw the workload. The questions in "What to ask the platform team before designing" below are the fastest way to do that.

| Layer | Question it answers | Owner |
|---|---|---|
| Cloud Adoption Framework | How does the organization adopt and govern Azure? | Central IT, cloud center of excellence (CCoE) |
| Azure landing zone | What does the shared estate look like and what are the guardrails? | Platform team |
| Workload landing zone | Which subscriptions does this workload get, with what network and policy? | Platform team vends, workload team uses |
| Well-Architected Framework | Is this workload designed well inside those guardrails? See [Well-Architected Framework](#/waf-overview) | Workload team |

## The Cloud Adoption Framework today

CAF is now organized in two parts.

- **Azure foundation**: Strategy, Planning, Architecture (Ready), Governance, Security and Management. Landing zone guidance sits in Architecture (Ready).
- **Common scenarios**: Agents, AI, Azure VMware Solution, Cloud-native, Migration, Modernization, Sovereignty and Unified data platform.

For a workload design or review, the parts that matter are the landing zone design areas (resource organization, network topology and connectivity, identity and access, security, management, governance, platform automation) and the scenario guidance that matches the workload, for example AI or cloud-native.

> [!CHANGED]
> If you learned CAF as "Strategy, Plan, Ready, Adopt, Govern, Manage", the content has been regrouped into an Azure foundation plus scenario guides. Landing zone URLs still sit under `/ready/landing-zone/`. Microsoft's landing zone FAQ also states that you do not need a separate AI landing zone: AI workloads go into normal workload landing zones.

## Azure landing zones: platform and workload

An Azure landing zone is the standard, policy-governed estate that workloads deploy into. Microsoft's current definition splits it into two parts.

- **Platform landing zone**: the management group hierarchy, the centralized shared services (connectivity, security monitoring, identity services, management tooling) and the process that hands out workload landing zones. Most organizations run one platform landing zone per Microsoft Entra tenant.
- **Workload landing zone**: the subscriptions vended to one workload. A workload has a single workload landing zone that contains all its environments (development, test, production), and each environment is one or more subscriptions.

> [!CHANGED]
> "Workload landing zone" is the current Microsoft term for what AZ-305 era material called an "application landing zone". Both terms still appear on Microsoft Learn and mean the same thing. "Enterprise-scale" is the older name for the Azure landing zone reference architecture and survives in some URLs.

### Landing zone design principles

Microsoft's five design principles explain most platform team behavior. Knowing them makes negotiations shorter.

| Principle | What it means for your workload |
|---|---|
| Subscription democratization | Subscriptions, not resource groups, are the unit of management and scale. Expect one or more subscriptions per workload, obtained by self-service vending. |
| Policy-driven governance | Guardrails are Azure Policy assignments inherited from management groups. You cannot edit them and you should not design around them. |
| Single control and management plane | One consistent way to manage everything, through Azure Resource Manager, RBAC and policy. No bespoke side doors. |
| Application-centric service model | The hierarchy is organized by workload archetype, not by org chart, and the workload team operates its own landing zone. |
| Alignment with Azure-native design and roadmaps | Prefer native platform services and stay current with them, so the estate does not drift from where Azure is going. |

### Reference management group hierarchy

```mermaid
flowchart TD
  root["Tenant root group"] --> int["Intermediate root (organization name)"]
  int --> plat["Platform"]
  int --> lz["Landing zones"]
  int --> sbx["Sandboxes"]
  int --> dec["Decommissioned"]
  plat --> sec["Security"]
  plat --> mgmt["Management"]
  plat --> conn["Connectivity"]
  plat --> idn["Identity"]
  lz --> corp["Corp"]
  lz --> online["Online"]
  lz --> local["Local"]
```

| Management group | Holds | Notes for workload teams |
|---|---|---|
| Intermediate root | Everything | Estate-wide policy lives here, for example the Microsoft cloud security benchmark in audit mode and Microsoft Defender for Cloud configuration. Keeps assignments off the tenant root group. |
| Platform, Security | Subscription for security operations tooling such as Microsoft Sentinel | Your logs may be collected here. Ask what is mandatory. |
| Platform, Management | Central Log Analytics workspace and management tooling | Platform diagnostics usually flow here by policy. |
| Platform, Connectivity | Hub virtual network or Azure Virtual WAN, Azure Firewall, ExpressRoute and VPN gateways, central private DNS zones | You consume these. You normally have no write access. |
| Platform, Identity | Active Directory Domain Services domain controllers or Microsoft Entra Domain Services | Only relevant if the workload needs domain join or legacy authentication. |
| Landing zones, Corp | Workloads that need connectivity to the corporate network through the hub | Private by default. Strictest network policy. |
| Landing zones, Online | Workloads that may need direct internet inbound or outbound, or that do not need a virtual network | Not peered to the hub in the typical design. |
| Landing zones, Local | Azure Local clusters and the workloads that run on them | Only for Azure Local. |
| Sandboxes | Experimentation subscriptions | Isolated from corp and online, lighter policy. Never production. |
| Decommissioned | Canceled subscriptions waiting for deletion | Nothing should be deployed here. |

Microsoft's guidance on the hierarchy is worth knowing because reviewers often see it violated:

- Keep it flat, ideally no more than three to four levels. Azure allows six levels of depth below the root, but depth multiplies inheritance confusion.
- Do not mirror the org chart, and do not create management groups per environment (dev, test, prod) or per region. Environments of one workload sit in the same archetype management group so they get the same guardrails.
- Add a new archetype management group under Landing zones only when a class of workloads truly needs a different policy set, for example a regulated archetype.
- Do not give workload teams role assignments at management group scope. Assign at subscription or resource group scope through vending. Platform team access at management group scope should be just in time through Microsoft Entra Privileged Identity Management (PIM).
- Set a default management group for new subscriptions (the sandbox group is a good candidate) and require RBAC authorization to create management groups. By default any principal in the tenant can create one.

> [!CHANGED]
> Two changes since about 2023: a dedicated **Security** management group under Platform is now part of the default architecture, and a **Local** management group under Landing zones was added for Azure Local. Older diagrams show only Management, Connectivity and Identity under Platform, and only Corp and Online under Landing zones.

## Corp, online, local or sandbox

This is the first placement decision and it changes the network and security design of the workload.

| Archetype | Use for | Network model | Default guardrails in the reference implementation | Design consequence |
|---|---|---|---|---|
| **Corp** | Internal-facing workloads, or anything that needs hybrid or hub connectivity | Virtual network vended by the platform team, peered to the hub or Virtual WAN, addresses from central IP address management (IPAM) | Deny public network access on platform as a service (PaaS) resources, deny network interfaces with a public IP, deny deployment of VPN, ExpressRoute and Virtual WAN gateways, deploy private DNS zone groups for private endpoints, audit creation of private link DNS zones | Private endpoints everywhere, egress through the central firewall, ingress through a reverse proxy such as Application Gateway if exposure is needed |
| **Online** | Internet-facing and cloud-native workloads with no need for the corporate network | Workload team owns the network design, typically not peered to the hub | The policies common to all landing zones, nothing archetype-specific | Most freedom. You own edge protection, egress and DNS. See [Network security and inspection](#/network-security) |
| **Local** | Azure Local clusters and workloads on them | Depends on the Azure Local deployment | As tailored by the platform team | Only choose with the platform team |
| **Sandbox** | Proofs of concept, learning, spikes | Isolated, no peering, hybrid connectivity denied | Sandbox guardrails in deny mode | Requester usually holds Owner. No production data, often time or budget limited |

Policies that apply to every workload landing zone in the reference implementation include: deny management ports open to the internet, require a network security group on every subnet, enforce TLS on PaaS services, audit or deny subnets that are not private, deploy backup and monitoring configuration, and guardrails for Azure Kubernetes Service (AKS) and Azure Key Vault. Your platform team may have added, removed or changed any of these, so ask for the real list.

**Corp**

- **Best fit:** line-of-business applications used by employees, workloads that call on-premises systems, anything that needs domain services or a private-only posture.
- **Avoid when:** the only reason is habit. Corp consumes private address space, ties you to hub routing and central firewall change cycles, and removes network autonomy.
- **Pros:** private connectivity, central inspection and DNS already solved, consistent with internal audit expectations.
- **Cons and trade-offs:** slower change for anything that touches firewall rules, routing or DNS. Address space is finite. Some PaaS features that assume public reachability need extra work.
- **Gotchas:** corp does not mean "never on the internet". A corp workload can still be published through a reverse proxy. The platform team usually vends the virtual network but not the subnets, so subnet design is yours.

**Online**

- **Best fit:** public APIs and sites, software as a service (SaaS) products, workloads built entirely on PaaS with identity-based access.
- **Avoid when:** the workload needs line of sight to on-premises systems or private access to shared corporate services.
- **Pros:** full networking autonomy, no private address consumption from the corporate plan, fits zero trust designs where identity and PaaS network controls do the isolation.
- **Cons and trade-offs:** you own edge security, egress control and resilience of your own network components. No inherited central firewall unless you build an equivalent.
- **Gotchas:** teams sometimes pick online and then ask for hub peering "just for one integration". That is a corp workload. Decide up front.

> [!NOTE]
> Microsoft's position is to use the corp-connected model only when the workload needs it, and to prefer the online, cloud-native model where possible. It also suggests online when private address space is scarce. Field experience: many platform teams default everything to corp because it feels safer, which exhausts address space and slows delivery. A reviewer should ask for the specific dependency that justifies corp.

{{tree:landing-zone-placement}}

## Subscriptions: democratization and vending

### What a subscription is for

A subscription is a boundary for scale, quota, cost, governance, security and identity. It is not tied to a region. Consequences:

- You do not need a subscription per region. A primary and a disaster recovery region for the same environment can share one subscription.
- Quotas are per subscription and per region, and a quota is not a capacity guarantee. For large or scarce compute, ask about quota and capacity early. Quota groups let an organization share quota across subscriptions. See [Reliability fundamentals](#/reliability-fundamentals).
- Cost reporting is simplest at subscription scope. Resource groups and tags refine it. See [Cost optimization](#/cost-optimization).

### Subscription vending

Vending is the platform process that creates a subscription, places it in the right management group, attaches networking, applies role assignments and budgets, and hands it to the workload team. Microsoft describes three parties: a governance function (often the CCoE) that defines the approval logic, the workload team that requests, and the platform team that automates creation and hand-off.

Expect the request form to ask for: budget, owners, environment, expected network connectivity (corp or online, address space size, regions), business criticality and data classification. Have those answers ready before the design review, because they determine placement.

Microsoft publishes vending modules as Azure Verified Modules: the Bicep pattern module `avm/ptn/lz/sub-vending` and the Terraform module `Azure/lz-vending/azurerm`.

### Vending product lines

Microsoft recommends that platform teams offer a small catalog rather than one subscription shape.

| Product line | What you get | Best fit | Watch for |
|---|---|---|---|
| Corp connected | Subscription in Corp with a hub-peered virtual network from IPAM | Internal and hybrid workloads | Subnets, network security groups and routes inside the spoke are usually yours, inherited policy is not editable |
| Online | Subscription in Online with full network autonomy | Cloud-native and internet-facing workloads | You own ingress, egress and DNS |
| Tech platform | A shared platform run by a specialist team, for example AKS, App Service Environment, Azure Virtual Desktop or Azure VMware Solution, consumed by many workloads | Teams that want to own only the application | Your isolation unit becomes a namespace or plan, not a subscription. Check noisy neighbor, quota and upgrade policy |
| Shared application portfolio | One subscription, or a few, holding several small related applications owned by the same team | Many small apps with a common owner | Not for unrelated teams. Resource group level delegation weakens isolation, quota and cost separation |
| Sandbox | Isolated, lightly governed subscription | Experiments and proofs of concept | Time or budget limits. Not a path to production |

### One subscription per environment or shared

Microsoft's recommendation is one subscription per application environment, all in the same archetype management group. A single subscription for several environments is acceptable only when all of these hold: the environments cannot be isolated in separate subscriptions, the same teams hold the functional roles in each, and the same policies can apply to each.

| Option | Pros | Cons and trade-offs |
|---|---|---|
| Subscription per environment (recommended) | Clean RBAC and policy boundary, separate quotas and limits, production cost visible on its own, safe place to test policy and platform changes first | More subscriptions and more spoke networks to vend, more address space in corp |
| Production and non-production pair | Fewer subscriptions while still isolating production | Dev and test share quota and blast radius, test data controls need care |
| One subscription, environments as resource groups | Cheapest to administer for small, low-risk apps | Shared subscription limits and quotas, a subscription Owner or Contributor reaches production, subscription-level policy and tags can be changed by privileged users |

> [!WARNING]
> If environments share a subscription and you differentiate policy by tag or by subscription-level assignment, anyone with elevated rights in that subscription can change the tag, the assignment or an exemption. Microsoft advises against using tags in security-focused policy and against standing permissions over policy assignments, definitions and exemptions. Use PIM for those actions.

Field experience: split a single workload across more than one production subscription only for a hard reason, such as a subscription limit, a regulatory isolation requirement, a separately billed tenant, or a deployment stamp design at high scale. See multitenancy in [Architecture styles and design principles](#/architecture-styles).

## Azure Policy

Azure Policy evaluates resource properties against rules at create or update time and on a recurring compliance scan. RBAC controls who can perform an action. Policy controls what the result is allowed to look like. A user with Contributor still cannot create a resource that a deny policy blocks.

### Building blocks

| Object | What it is | Review note |
|---|---|---|
| Policy definition | One rule with an effect | Built-in definitions cover most needs. Custom definitions are a maintenance cost. |
| Initiative (policy set) | A group of definitions assigned together | Microsoft recommends assigning initiatives even for a single policy so you can add to them later. |
| Assignment | A definition or initiative applied to a scope: management group, subscription, resource group or resource | Inherited by everything below. Supports excluded scopes, parameters, overrides and resource selectors. |
| Exemption | A recorded exception for a scope or resource | Category is Waiver (risk accepted) or Mitigated (intent met another way), with an optional expiry date. |
| Remediation task | A run that fixes existing non-compliant resources for deployIfNotExists or modify | Needs the assignment's managed identity to hold the right roles. |

### Effects

| Effect | What it does | Use it for |
|---|---|---|
| `deny` | Blocks the create or update request | Hard guardrails: allowed regions, no public IPs, no public network access |
| `audit` | Allows the request and records non-compliance | Visibility, and the first stage of any new guardrail |
| `auditIfNotExists` | Flags a resource when a related resource or setting is missing | For example a virtual machine without backup or an agent |
| `deployIfNotExists` | After a successful deployment, deploys a related resource or setting if it is missing | Diagnostic settings, Defender plans, private DNS zone groups, agents |
| `modify` | Adds, replaces or removes properties or tags on the request, and can remediate existing resources | Tag inheritance, forcing a setting such as disabling public network access |
| `append` | Adds fields to the request | Legacy. Microsoft steers tag scenarios to modify |
| `denyAction` | Blocks a specific action on a resource. Currently supports the delete action only | Protecting critical resources from deletion |
| `manual` | Compliance is attested by a person | Controls that cannot be evaluated automatically |
| `disabled` | Turns a definition off | Switching off one policy inside an initiative |
| `mutate` | Changes Kubernetes objects at admission | Azure Policy for Kubernetes only |
| `addToNetworkGroup` | Adds virtual networks to an Azure Virtual Network Manager network group | Dynamic network group membership |
| `auditAction` | The audit form of denyAction: the request succeeds and an entry is written to the activity log | Seeing what a denyAction policy would block before enforcing it. Results appear in the activity log, not the compliance view |

Evaluation order matters when policies overlap: disabled is checked first, then append and modify (which can change the request so that a later deny no longer fires), then deny, then audit. After the resource provider returns success, auditIfNotExists and deployIfNotExists evaluate. When several assignments apply, the result is cumulative and the most restrictive wins: a resource is created only if no applicable deny policy blocks it.

### Deny, audit or automatic remediation

| Approach | Pros | Cons and trade-offs | Best fit |
|---|---|---|---|
| Deny | Prevents the problem. Clear, immediate feedback in the deployment error | Breaks pipelines that were written without knowing the rule. Needs exemptions for justified cases. Can block Microsoft-managed or marketplace deployments that create non-compliant resources | Non-negotiable controls with a known compliant alternative |
| Audit | No delivery impact. Good for measuring before enforcing | Nothing is prevented. Compliance dashboards become noise if nobody acts | New controls, low-risk hygiene, estates with a lot of legacy |
| deployIfNotExists and modify | Compliance without asking every team to remember. Removes toil at scale | Changes resources outside your infrastructure as code (IaC), which shows up as drift. Runs after deployment, so there is a window of non-compliance. Existing resources need remediation tasks | Platform plumbing: logging, Defender, DNS registration, agents, tags |

> [!TRADEOFF]
> Automatic remediation trades IaC purity for estate-wide consistency. If policy adds a diagnostic setting or a private DNS zone group that your Bicep or Terraform does not declare, your next deployment may report drift or try to remove it. Either declare the same configuration in your templates or configure the tool to ignore policy-managed properties. Agree which approach with the platform team. Microsoft also states that Azure Policy should not be used to deploy workloads.

### Rolling out and relaxing policy safely

- **Enforcement mode.** An assignment can be Default (enforced), DoNotEnforce (the effect is not applied at create or update, so a deny does not block and nothing is written to the activity log, while compliance is still evaluated and deployIfNotExists remediation tasks can still be started), or Enroll, where the effect is enforced only for resources or scopes that have been enrolled. The enrollment resource currently uses a preview API version, so treat Enroll as a newer capability and confirm its status before relying on it.
- **Resource selectors** narrow an assignment to a subset, for example certain regions or resource types, which supports ring-based rollout.
- **Overrides** change the effect, or the definition version, for some or all policies in an assignment without editing the initiative.
- **Excluded scopes** (`notScopes`) remove a child scope from an assignment entirely. Resources there are not evaluated.
- **Exemptions** keep the resource in the assignment but stop it counting against compliance. They carry a category and can expire. After the expiry date the exemption object remains but is no longer honored.

Prefer an exemption with an expiry over an exclusion: it is visible, attributable and temporary. A design that needs a permanent exemption from a security guardrail should be treated as a risk acceptance and recorded as one.

### How policy shapes workload design

| Common guardrail | What it forces in the design | Where to read more |
|---|---|---|
| Deny public network access on PaaS | Private endpoints or virtual network integration for every data and platform service, plus private build agents and private access for operators | [Private connectivity to PaaS](#/private-connectivity) |
| deployIfNotExists for private DNS zone groups | Do not create your own `privatelink` zones. Let policy register records in the central zones. Templates must not fight it | [DNS design](#/dns) |
| Deny public IP addresses on network interfaces | No direct virtual machine exposure. Ingress through Application Gateway, Azure Front Door with Private Link, or the central firewall | [Load balancing and application delivery](#/load-balancing) |
| Allowed regions | Region pair or multi-region choices limited to the list. Check that every service and SKU you need exists in the allowed regions, including the secondary | [Disaster recovery strategies](#/dr-strategies) |
| Allowed resource types or SKUs | Service selection restricted. A preferred service may need an onboarding request | [Compute services](#/compute) |
| Private subnets and no default outbound access | Explicit egress for every subnet: firewall through a route table, or NAT gateway | [Network security and inspection](#/network-security) |
| Deny gateways in landing zones | No workload-owned VPN or ExpressRoute. Hybrid connectivity only through the hub | [Hybrid connectivity](#/hybrid-connectivity) |
| Required tags, inherited by modify | Deployments fail or are altered if tags are missing. Add them in IaC | [Cost optimization](#/cost-optimization) |
| Local authentication disabled, customer-managed keys required | Microsoft Entra authentication and managed identities only. Key Vault or Managed HSM design becomes part of the workload | [Identity with Microsoft Entra](#/identity), [Data protection and key management](#/data-protection) |
| Diagnostic settings by deployIfNotExists | Platform logs go to the central workspace. Decide whether the workload also needs its own workspace | [Operational excellence](#/operations) |
| Zone resilience audit | Non-zonal deployments appear as non-compliant even when not blocked | [Reliability fundamentals](#/reliability-fundamentals) |

> [!CHANGED]
> For API versions released after March 31, 2026, new virtual networks default to private subnets, so new virtual machines have no default outbound internet access. Explicit egress (NAT gateway, firewall through a user-defined route, load balancer outbound rules or a public IP) is now a design requirement, not just a landing zone policy. See [choose an egress design](#/tree/egress-design).

## Azure RBAC scoping

Azure RBAC role assignments apply at four scopes: management group, subscription, resource group and resource. Assignments inherit downward. Detailed identity design is in [Identity with Microsoft Entra](#/identity). For governance, the points that matter are:

- **Workload teams** get roles at subscription or resource group scope, assigned to Microsoft Entra groups, set up by vending. Standing Owner on production is a finding. Use PIM for elevation.
- **Platform teams** hold management group scope access, eligible rather than permanent.
- **Deployment identities** (workload identities or managed identities used by pipelines) need Contributor-like rights plus the ability to create role assignments for managed identities. That second need is where designs stall: ask whether the pipeline identity may assign roles, and whether conditions restrict which roles it can assign.
- **Cross-subscription rights** are the usual gap. Linking a private endpoint to a central DNS zone, peering to the hub, or joining a central firewall policy all need rights in a platform subscription the workload team does not have. Those steps are done by policy or by the platform team.
- **Data plane access** is separate from control plane access for many services. Design both. See [choose a workload identity](#/tree/workload-identity).

## Resource organization

| Construct | Purpose | Inherits policy and RBAC | Typical mistake |
|---|---|---|---|
| Management group | Governance hierarchy for subscriptions | Yes, to all children | Modeling the org chart or environments |
| Subscription | Boundary for scale, quota, cost, governance and access | Yes, to resource groups and resources | One giant subscription shared by unrelated teams |
| Resource group | Lifecycle container: things deployed, updated and deleted together | Yes, to resources | Grouping by resource type instead of by lifecycle |
| Tags | Metadata for cost, ownership, classification and automation | No. Tags are not a security boundary | Using tags to drive security policy |
| Service group (preview) | Flexible tenant-level grouping across subscriptions for views such as monitoring and inventory | No inheritance to members | Expecting it to replace management groups |

**Resource groups.** Group by lifecycle and by owner. Shared components with a different change cadence (for example a workload's networking or its Key Vault) usually deserve their own resource group so that deployment stacks or clean-up operations do not touch them by accident.

**Tags.** CAF groups tags into functional, classification, accounting, purpose and ownership. Tag names are case insensitive and tag values are case sensitive, so fix the casing in your standard. Enforce the minimum set with policy and let modify policies inherit values where that is the platform convention.

**Naming.** Most resource names cannot be changed after creation, and name uniqueness scope varies (global, resource group or parent resource). CAF's recommended components are resource type abbreviation, workload, environment, region and instance, for example `rg-workload1-prod-001`. Ask for the platform naming standard before writing IaC, and check length and character limits for globally unique names such as storage accounts.

**Service groups (preview).** Service groups are a newer construct, in public preview, for grouping resources, resource groups or subscriptions across the tenant without changing where they live. A member can belong to several service groups and groups can nest. They do not pass policy or role assignments down to their members, so they complement management groups (governance), resource groups (lifecycle) and tags (metadata) and do not replace them. Useful for cross-subscription views of one application or one product line. Do not build a governance design on a preview feature.

## Deploying and maintaining the platform

You rarely deploy the platform landing zone yourself, but you should recognize what the platform team runs, because it tells you how current the guardrails are.

| Option | What it is | Notes |
|---|---|---|
| Azure landing zones IaC accelerator | Microsoft's recommended path. Bootstraps a repository and pipelines in Azure DevOps or GitHub and deploys the platform with Azure Verified Modules, in Bicep or Terraform | The Bicep option deploys through deployment stacks |
| Portal accelerator | Portal-driven deployment of the reference architecture | For teams without IaC skills. Less flexible to maintain |
| Enterprise Policy as Code (EPAC) | Alternative way to deploy and operate Azure Policy across the estate | Replaces the standard policy management of the platform options. Microsoft suggests evaluating the native approach first. Best suited to teams with strong IaC practice |
| Subscription vending modules | Bicep and Terraform modules for workload landing zones | See vending above |

**Azure Verified Modules (AVM)** are Microsoft's standard library of IaC modules, in Bicep and Terraform, in two classes: resource modules (one resource type with Well-Architected defaults) and pattern modules (a multi-resource solution). They are owned and supported by Microsoft. For workload teams they are the lowest-effort way to produce IaC that already matches common guardrails such as private endpoints, diagnostic settings and managed identities.

Microsoft also publishes workload landing zone reference architectures that show a workload inside the guardrails, including Azure API Management, Azure Data Factory, a Microsoft Foundry chat workload, the virtual machines baseline, Azure VMware Solution and mission-critical workloads. Start from one of those when it matches.

> [!CHANGED]
> Tooling changes since about 2023:
> - The Terraform `caf-enterprise-scale` module is deprecated and receives no further updates. The replacement is the Azure Verified Modules for platform landing zones.
> - The original ALZ-Bicep repository is now "Bicep (Classic)". It was removed from the accelerator on February 16, 2026 and its repository is scheduled to be archived on February 16, 2027.
> - Azure Blueprints (preview) is being retired on January 31, 2027, with a phased retirement that began July 31, 2026. Microsoft directs users to deployment stacks (recommended) and template specs.
>
> If a platform still runs on any of these, expect a migration and ask how it affects your subscriptions.

Platform landing zones drift from the reference as Microsoft replaces custom policies with built-in ones and adds features. Microsoft recommends a regular update cycle. A platform that has not been updated in years is a signal to verify guardrails by testing, not by reading old documentation.

## Sovereign landing zone and Microsoft Sovereign Cloud

Microsoft Sovereign Cloud is the current umbrella (formerly Microsoft Cloud for Sovereignty). It has three parts: Sovereign Public Cloud (sovereignty controls in the public Azure regions), Sovereign Private Cloud (Azure Local and Microsoft 365 Local) and National Partner Clouds.

The **Sovereign Landing Zone (SLZ)** is a variant of the Azure landing zone platform for organizations with sovereignty requirements. It adds management groups for public and confidential workloads (Public, Confidential Corp, Confidential Online) and extra policy sets. Its controls come in levels:

| Level | Control | Design effect on a workload |
|---|---|---|
| 1 | Data residency through allowed regions | Region choice and service availability are restricted |
| 2 | Encryption at rest and in transit with customer-managed keys | Key management design becomes mandatory. See [choose a key management approach](#/tree/key-management) |
| 3 | Encryption in use through confidential computing | Only confidential compute SKUs and services that support them, which narrows service and region choice and affects cost and performance |

Related Sovereign Public Cloud capabilities include the EU Data Boundary, Azure Managed HSM, external key management, Customer Lockbox and operator access transparency features. Microsoft's advice is to adopt the sovereign variant only when you have sovereignty requirements. A confidential placement is a strong constraint: check service support before promising a design.

## Regulatory compliance reporting

Azure Policy is the enforcement engine. Microsoft Defender for Cloud is where compliance posture is reported. Its regulatory compliance dashboard maps policy results to standards. The Microsoft cloud security benchmark (MCSB) is on by default when Defender for Cloud is enabled on a subscription, and additional standards can be added when at least one paid Defender plan is enabled. Compliance data also integrates with Microsoft Purview Compliance Manager. A newer version of the benchmark, MCSB v2, is in preview.

For a workload review, ask which standards are assigned to the target subscription and look at the benchmark recommendations for the services in the design. Details are in [Security architecture](#/security) and the [security controls decision tree](#/tree/security-controls).

## What to ask the platform team before designing

Ask these before the first diagram. Each answer removes a class of rework.

**Placement and subscriptions**

1. Which management group will the subscriptions sit in, and which product line is this (corp, online, tech platform, shared portfolio, sandbox)?
2. How many subscriptions will we get, and is it one per environment?
3. What is the vending lead time, and what does the request need (budget, owners, criticality, data classification)?
4. Which regions are allowed, and is a second region available for disaster recovery with the same guardrails and connectivity?
5. What quotas apply, and how do we request increases or reserve capacity for scarce SKUs?

**Policy**

6. Can we have the list of deny, modify and deployIfNotExists policies that apply at our scope, exported from the estate and not from a slide?
7. Which services and SKUs are on the allowlist, and what is the onboarding process for a new service?
8. What is the exemption process, who approves, and how long does it take?
9. Which settings will policy change on our resources after deployment (diagnostic settings, tags, DNS zone groups, agents), so that our IaC does not fight them?
10. Is there a non-production place where upcoming policy changes are applied first?

**Network**

11. What address space is allocated, can it grow, and who designs subnets?
12. Hub and spoke or Virtual WAN? Is spoke-to-spoke traffic routed through the firewall? See [Network topology](#/network-topology).
13. How does egress work: forced tunneling to the central firewall, allowed destinations, who raises rule changes and how long they take? Do we get stable outbound IP addresses for partner allowlists?
14. How is inbound traffic published: central Application Gateway or Azure Front Door, or workload-owned? Who owns the web application firewall policy and certificates?
15. How is DNS resolved, who creates records, and how are private endpoint records registered? See [DNS design](#/dns).
16. Is distributed denial of service (DDoS) protection provided centrally?

**Identity and access**

17. Which roles will the team and the pipeline identity hold, at which scope, and can the pipeline create role assignments?
18. Who can create app registrations, service principals and Microsoft Entra groups, and how long does it take?
19. Are domain services available if the workload needs them?

**Operations and security**

20. Which logs are collected centrally, what is the retention, and can we query our own data there? Should we deploy our own workspace as well?
21. Which Defender for Cloud plans are enabled, and who triages alerts for our resources?
22. What support hours and service-level objectives does the platform team offer for the hub, firewall, DNS and vending, and how do we reach them during an incident?
23. Are backup, patching and update management centrally provided or workload-owned?
24. How are shared platform costs charged back or shown back?

> [!TIP]
> Turn the answers into a one-page "platform constraints" appendix in the design document. In a review, the absence of that appendix is itself a finding: it usually means the constraints have not been checked.

## Shared responsibility between platform and workload teams

The split below is the typical one in the Azure landing zone reference architecture. Every organization adjusts it, so confirm each row. The failure mode to look for is a row that nobody owns.

| Area | Platform team typically owns | Workload team typically owns | Common friction |
|---|---|---|---|
| Management groups and policy | Hierarchy, assignments, exemption process | Compliance of own resources, raising exemptions with justification | Policy changes landing in production without notice |
| Subscriptions | Vending, placement, budgets and baseline role assignments | Everything inside the subscription | Quota requests and who files them |
| Virtual network | Hub or Virtual WAN, peering, address allocation, the spoke network in corp | Subnets, network security groups, application security groups, private endpoints. In online, the whole network | Address space too small for scale-out or private endpoints |
| Firewall rules and egress | Central firewall, base rule collections, forced tunneling routes | Requesting application rules with exact destinations, designing for the egress path, own NAT in online | Lead time for rule changes, undocumented outbound dependencies of PaaS services |
| DNS | Central private DNS zones, resolvers, forwarding to and from on-premises, public zone delegation | Requesting or automating records for the workload, custom domain validation | Workload-created `privatelink` zones that break resolution estate-wide |
| Private endpoint DNS registration | deployIfNotExists policy that creates the zone group and A record in the central zone | Creating the private endpoint in an approved subnet and not declaring a conflicting zone configuration | IaC that removes the policy-created zone group on the next run |
| Ingress | Shared edge where one exists, DDoS protection, sometimes certificates | Application Gateway or Front Door configuration for the workload, web application firewall tuning, health probes | Shared Application Gateway becoming a change bottleneck and shared failure point |
| Hybrid connectivity | ExpressRoute and VPN circuits and gateways | Declaring on-premises dependencies and bandwidth needs | Workloads assuming latency or throughput the circuit cannot give |
| Identity | Microsoft Entra tenant, Conditional Access, PIM, domain controllers, central RBAC model | Managed identities, app registrations (where allowed), workload role assignments, data plane access | Service principal and group creation lead times, pipeline unable to assign roles |
| Logging and monitoring | Central workspace, activity log and platform diagnostics, Microsoft Sentinel | Application telemetry, health model, alerts, dashboards, workload workspace if used | Workload team cannot query its own logs in the central workspace |
| Security posture | Defender for Cloud enablement, benchmark assignment, security operations | Remediating findings on own resources, secrets and key management, threat model | Alerts with no owner on the workload side |
| Backup and disaster recovery | Policy that enforces backup, shared vault standards, regional platform components | Recovery point objective (RPO) and recovery time objective (RTO), restore tests, failover design and runbooks | Workload fails over to a region where the hub, firewall rules or DNS are not ready |
| Cost | Platform cost, chargeback or showback model, budgets at vending | Workload cost, rightsizing, reservations requests | Shared services cost that nobody forecasts |
| Patching | Baseline and tooling where centrally provided | Operating systems and runtimes the workload deploys, AKS upgrades | Assumed-central patching that is actually workload-owned |

> [!WARNING]
> Disaster recovery is where the split fails most often. A workload can be perfectly designed for a second region and still not fail over, because the platform has no hub, firewall rules, DNS resolution or ExpressRoute path there. Ask for the platform's regional footprint and its own recovery objectives, and test failover with the platform team. See [Disaster recovery strategies](#/dr-strategies).

Shared responsibility is not only constraint. The Well-Architected Framework points out that platform teams bring specialist skills and fund expensive shared components, such as central firewalls, ExpressRoute and security operations, that a single workload could not justify. It also puts obligations on both sides: workload teams tell the platform team about requirement changes that affect shared services, and platform teams involve workload teams before changing them.

## Common mistakes

- **Designing first, asking later.** The design assumes public endpoints, its own DNS zones or a region outside the allowlist, and is rewritten after the first failed deployment.
- **Corp by default.** Internet-facing, PaaS-only workloads placed in corp, consuming private address space and waiting on firewall changes they do not need.
- **Online with a tunnel.** An online workload that later asks for hub peering. That is a re-placement, with new policy and network implications.
- **Environments as resource groups without checking the three conditions.** Production shares quota, limits and privileged roles with development.
- **Management groups per environment or per business unit.** Guardrails diverge between test and production, so testing no longer predicts production.
- **Treating deny errors as bugs.** Teams ask for broad exclusions instead of fixing the design or requesting a scoped, expiring exemption.
- **IaC that fights policy.** Templates that delete policy-added diagnostic settings, tags or DNS zone groups on every run.
- **Tags as a security control.** Policy keyed on a tag that a Contributor can change.
- **Workload-owned private DNS zones in corp.** Works in the spoke, breaks name resolution for everyone else.
- **Sandbox promoted to production.** No vended network, no guardrails, owner-level access, no cost ownership.
- **Ignoring the platform in recovery planning.** Workload RTO shorter than the platform can deliver in the secondary region.
- **Building on retiring tooling.** New work on Azure Blueprints or deprecated landing zone modules.

> [!REVIEW]
> Questions to ask when reviewing a design:
> - Which management group and product line does this workload land in, and what specific dependency justifies corp if it is corp?
> - How many subscriptions, and is each environment isolated? If not, do Microsoft's three conditions for sharing hold?
> - Has the team listed the deny, modify and deployIfNotExists policies in scope, and does the design comply without exemptions? If exemptions are needed, are they scoped, justified and time limited?
> - Are all regions, services and SKUs in the design on the allowlist, including the secondary region?
> - Who creates DNS records and firewall rules, and are those lead times in the delivery plan?
> - Is egress explicit for every subnet, and is the outbound IP stable where partners need it?
> - Does the IaC tolerate properties that policy adds after deployment?
> - What roles does the pipeline identity hold, and can it create the role assignments the design needs?
> - Is there a named owner on each side for every row of the shared responsibility table?
> - Does the platform exist in the recovery region with the same connectivity and guardrails, and has a joint failover been tested?
> - Does anything depend on a preview feature (for example service groups) or on tooling with a retirement date?

## Sources

- [Cloud Adoption Framework for Azure](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/overview)
- [What is an Azure landing zone?](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/)
- [Azure landing zone design principles](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-principles)
- [Azure landing zone design areas](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-areas)
- [Management groups in Azure landing zones](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-area/resource-org-management-groups)
- [Subscription considerations and recommendations](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-area/resource-org-subscriptions)
- [Subscription vending](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-area/subscription-vending)
- [Establish common subscription vending product lines](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-area/subscription-vending-product-lines)
- [Subscription vending implementation guidance](https://learn.microsoft.com/en-us/azure/architecture/landing-zones/subscription-vending)
- [Manage application development environments in Azure landing zones](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-area/management-application-environments)
- [Landing zone sandbox environments](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/considerations/sandbox-environments)
- [Tailor the Azure landing zone architecture](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/tailoring-alz)
- [Network topology and connectivity design area](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-area/network-topology-and-connectivity)
- [Private Link and DNS integration at scale](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/private-link-and-dns-integration-at-scale)
- [Adopt policy-driven guardrails](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/enterprise-scale/dine-guidance)
- [Azure landing zone frequently asked questions](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/enterprise-scale/faq)
- [Platform landing zone implementation options](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/implementation-options)
- [Deploy Azure landing zones](https://learn.microsoft.com/en-us/azure/architecture/landing-zones/landing-zone-deploy)
- [Keep your Azure landing zone up to date](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/landing-zone/design-area/keep-azure-landing-zone-up-to-date)
- [Define your naming convention](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/resource-naming)
- [Define your tagging strategy](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/resource-tagging)
- [Overview of Azure Policy](https://learn.microsoft.com/en-us/azure/governance/policy/overview)
- [Azure Policy definitions effect basics](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/effect-basics)
- [Azure Policy assignment structure](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/assignment-structure)
- [Azure Policy exemption structure](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/exemption-structure)
- [Azure Policy enrollment structure](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/enrollment-structure)
- [Azure Policy deployIfNotExists effect](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/effect-deploy-if-not-exists)
- [Azure Policy denyAction effect](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/effect-deny-action)
- [Azure Policy mutate effect](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/effect-mutate)
- [What are Azure management groups?](https://learn.microsoft.com/en-us/azure/governance/management-groups/overview)
- [Get started with service groups](https://learn.microsoft.com/en-us/azure/governance/service-groups/overview)
- [Understand scope for Azure RBAC](https://learn.microsoft.com/en-us/azure/role-based-access-control/scope-overview)
- [Azure Blueprints overview and retirement notice](https://learn.microsoft.com/en-us/azure/governance/blueprints/overview)
- [Deployment stacks](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deployment-stacks)
- [Default outbound access in Azure](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access)
- [What is Microsoft Sovereign Cloud?](https://learn.microsoft.com/en-us/azure/azure-sovereign-clouds/microsoft-sovereign-cloud)
- [Sovereign Public Cloud](https://learn.microsoft.com/en-us/azure/azure-sovereign-clouds/public/overview-sovereign-public-cloud)
- [Sovereign Landing Zone overview](https://learn.microsoft.com/en-us/azure/azure-sovereign-clouds/public/overview-sovereign-landing-zone)
- [Controls and principles in Sovereign Landing Zone](https://learn.microsoft.com/en-us/azure/azure-sovereign-clouds/public/overview-controls-principles)
- [Regulatory compliance in Defender for Cloud](https://learn.microsoft.com/en-us/azure/defender-for-cloud/regulatory-compliance-dashboard)
- [Microsoft cloud security benchmark overview](https://learn.microsoft.com/en-us/security/benchmark/azure/overview)
- [Well-Architected Framework workloads and shared responsibility](https://learn.microsoft.com/en-us/azure/well-architected/workloads)
- [Azure landing zones default policy assignments (Azure landing zones documentation site)](https://azure.github.io/Azure-Landing-Zones/policy/policyassignments/)
- [Azure Verified Modules](https://azure.github.io/Azure-Verified-Modules/)
