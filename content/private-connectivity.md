# Private connectivity to PaaS

This page helps you choose how a workload reaches a platform as a service (PaaS) dependency without using its public endpoint: private endpoints, service endpoints, virtual network integration, virtual network injection, network security perimeter, or firewall rules. It also covers the design details that decide whether a private endpoint deployment works at scale: DNS, routing through a firewall, approval, cost, and what stops working when public access is turned off.

## The decision in one minute

Seven mechanisms get called "private access". They solve different problems, and most designs need two or three of them together.

1. **Direction first.** Inbound to a PaaS resource (clients reaching the service) and outbound from a PaaS resource (the service reaching your network) are separate configurations. A private endpoint on an App Service app does nothing for the app's outbound calls. Virtual network integration does nothing for inbound.
2. **Default to private endpoints** for inbound access to data services that hold anything sensitive, that must be reached from on-premises, or that sit behind forced tunneling.
3. **Use virtual network injection** when the service only offers that model, or when it must both receive and initiate traffic on private addresses (Azure SQL Managed Instance, Azure Kubernetes Service, App Service Environment, Container Apps environments, API Management).
4. **Add a network security perimeter** to control PaaS-to-PaaS traffic that never touches a virtual network, for the services that support it.
5. **Keep service endpoints** for low-sensitivity, high-volume, Azure-only access where the per-GB cost of Private Link matters and exfiltration is handled another way.
6. **IP firewall rules** are for the public clients you cannot bring onto a private path. They are not a private access mechanism.

## At a glance

| Mechanism | Direction | Traffic path | DNS change | Reachable from on-premises | Limits data exfiltration | Cost | Coverage |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Private endpoint (Azure Private Link) | Inbound to the PaaS resource | Private IP address in your virtual network, then the Microsoft backbone to one specific resource | Yes, required | Yes, over ExpressRoute private peering or VPN | Yes. The endpoint maps to one resource instance, not the whole service | Per endpoint-hour plus per GB processed | Most PaaS services. Microsoft's comparison cites more than 70 |
| Service endpoint | Inbound to the PaaS resource, from a subnet | Service public IP address over the backbone, with the subnet's identity attached | No | No | No. The route covers the whole service. Service endpoint policies add an allow list for Azure Storage only | Free | About ten services |
| Virtual network injection | Both | The service's compute sits in your delegated subnet with private addresses | Often, for private names | Yes | Depends on your egress controls | No networking fee. You pay in subnet space and operations | Services built for it |
| Virtual network integration (outbound) | Outbound from a multitenant PaaS app | App traffic enters your virtual network through a delegated subnet | Uses virtual network DNS | Yes, the app can call on-premises | Depends on your egress controls | Included in the plan | App Service, Functions, Container Apps, API Management v2 tiers and others |
| Managed virtual network with managed private endpoints | Outbound from a managed service | A Microsoft-managed network creates private endpoints to your resources | Handled by the service | Not directly | Yes when the service offers an approved-outbound-only mode | Varies by service | Data Factory, Synapse, Fabric, Azure Machine Learning, Managed Grafana and others |
| Network security perimeter | Both, for PaaS outside virtual networks | Public endpoints, with access evaluated against perimeter rules | No | Only through inbound IP rules | Yes for supported services: outbound is limited to perimeter members and allowed fully qualified domain names (FQDNs) | See pricing page | A growing list. See below |
| IP firewall rules | Inbound | Public internet or Microsoft network to the public endpoint | No | Yes, through your public network address translation (NAT) addresses | No | Free | Almost every service |
| Resource instance rules and trusted services | Inbound from specific Azure services | Microsoft backbone to the public endpoint | No | Not applicable | Partly. Scoped to named resources or a trusted list | Free | Storage and a handful of others |

## The options

### Private endpoints (Azure Private Link)

A private endpoint is a network interface in your subnet with a private IP address that connects to one sub-resource of one PaaS resource. Clients connect to the private address. Connections are always initiated by the client: the PaaS service cannot open connections into your network through it.

- **Best fit:** Sensitive data services. Access from on-premises or from other regions and tenants. Environments where the default route sends internet-bound traffic through a firewall. Regulated workloads that must show there is no public data path.
- **Avoid when:** The service does not support it on your tier. The volume is very high and the data is low sensitivity, where the per-GB charge is hard to justify. You cannot commit to getting DNS right everywhere clients run.
- **Pros:** Works from any network that can route to the address, including peered virtual networks and on-premises. Built-in exfiltration protection because the endpoint targets one resource. Lets you disable the public endpoint entirely. The target can be in another region or another Microsoft Entra tenant.
- **Cons and trade-offs:** DNS becomes part of the data path design. Every sub-resource needs its own endpoint. There is a charge per endpoint and per GB. Routing and network security group (NSG) behavior differs from ordinary network interfaces. Operational load grows with endpoint count.
- **Gotchas:**
  - Creating a private endpoint does not close the public endpoint. You must set public network access to disabled, or configure the resource firewall, separately.
  - One endpoint per sub-resource: a storage account that serves blobs and files privately needs two endpoints, and Data Lake Storage clients usually need both `blob` and `dfs`.
  - NSGs and user-defined routes (UDRs) do not apply to private endpoints until you enable network policies on the subnet.
  - NSG flow logs are not available for traffic to a private endpoint, and effective routes are not shown for its network interface.
  - Some services restrict private endpoints to higher tiers. Examples: Service Bus needs Premium, Container Registry needs Premium, Event Hubs excludes Basic.
- **Cost model:** An hourly charge per endpoint plus a charge per GB processed in each direction. Many small endpoints make the hourly part dominate. Analytics and backup flows make the per-GB part dominate. Private DNS zones add a small per-zone and per-query cost.
- **Reliability:** Private endpoints are zone-agnostic and survive an availability zone failure. A region failure takes down the endpoints in that region, even when the target resource is elsewhere, so deploy endpoints in each region that has clients.

### Service endpoints

A service endpoint extends a subnet's identity to a service over the Microsoft backbone. The PaaS resource's firewall then allows that subnet with a virtual network rule. The client still connects to the service's public IP address.

- **Best fit:** Azure-only clients, low-sensitivity data, high volume. Quick hardening of an existing workload without a DNS project. Deliberately keeping bulk storage traffic off a central firewall.
- **Avoid when:** On-premises clients need access (service endpoints do not extend past the virtual network). Exfiltration is a concern. The design requires all traffic to be inspected.
- **Pros:** Free. No DNS changes. No address consumption. Simple to enable.
- **Cons and trade-offs:** The route covers the entire service, so a compromised workload can reach any account of that service, including one an attacker owns. Microsoft recommends Private Link over service endpoints for secure private access.
- **Gotchas:**
  - Service endpoint routes take precedence over Border Gateway Protocol (BGP) routes and UDRs for the service's prefixes. Traffic to the service bypasses your firewall and any forced tunnel. That can be a feature or a finding, depending on whether it was intended.
  - Enabling a service endpoint on a subnet switches the source address the service sees from public to private and can reset open connections. Existing IP firewall rules for that subnet stop matching.
  - Supported services include Storage, SQL Database, Synapse dedicated SQL pools, Cosmos DB, Key Vault, Service Bus, Event Hubs, App Service, Azure AI services and Container Registry. Check the current list before assuming a service is there.
  - Azure SQL virtual network rules apply within the server's region. Storage has a regional endpoint and a cross-region (`Microsoft.Storage.Global`) variant.
- **Cost model:** No charge.
- **Reliability:** Nothing to deploy, so nothing to fail separately from the service.

**Service endpoint policies** let you allow only named storage accounts, resource groups or subscriptions over the service endpoint. They are generally available for Azure Storage only. This closes the exfiltration gap for Storage, at the cost of maintaining the allow list.

**Standard service endpoints.** Microsoft now documents a newer "standard" service endpoint model alongside the original "basic" one. It ties the subnet to a public IP-based network identifier and uses network security perimeter inbound rules on the target, and it is a paid feature. The Learn pages disagree on its release status at the time of writing (one lists general availability for Storage, Key Vault, SQL Database and Cosmos DB, another still lists it as preview), so confirm status before designing around it.

### Virtual network injection

The service's compute is deployed into a subnet you own, usually a delegated one. It gets private addresses, follows your routes and NSGs, and can both receive and start connections.

- **Best fit:** Services that only work this way (Azure SQL Managed Instance, Azure Kubernetes Service nodes, App Service Environment, Azure Databricks, Azure NetApp Files, Application Gateway, Azure Firewall). Services that must call private and on-premises systems as well as be called.
- **Avoid when:** The same service offers a private endpoint and you only need inbound access. Injection costs subnet space and brings routing responsibility.
- **Pros:** Full network control in both directions. No per-GB Private Link charge. Natural fit for hub-and-spoke routing and inspection.
- **Cons and trade-offs:** You must size subnets for scale-out and upgrades. Many injected services need specific outbound dependencies, so a deny-by-default firewall needs rules for the service's management traffic. Some services cannot change networking mode after creation.
- **Gotchas:** A subnet delegated to one service cannot host other resource types. Changing the virtual network's DNS servers often needs a restart of the injected service. Azure Database for PostgreSQL flexible server makes you choose at creation between virtual network integration (injection) and public access with private endpoints: a server created with virtual network integration cannot add private endpoints.
- **Cost model:** No networking meter, but the tiers that support injection are often the expensive ones (API Management Premium, App Service Isolated).
- **Reliability:** Follows the service. Check that the subnet has room for zone-redundant scale-out.

### Virtual network integration (outbound)

Lets a multitenant PaaS app send its outbound traffic into your virtual network through a delegated subnet. It does not give the app a private inbound address.

- **Best fit:** App Service, Functions and Container Apps that call private endpoints, injected databases or on-premises systems. Forcing an app's egress through a NAT gateway or firewall for a stable outbound address.
- **Avoid when:** You expected it to make the app private. Pair it with a private endpoint or access restrictions for inbound.
- **Gotchas:** Details are in "The outbound side" below.

### Network security perimeter

A logical boundary around PaaS resources that live outside your virtual networks. Resources in the same perimeter can talk to each other. Everything else is denied unless an inbound or outbound access rule allows it. It is generally available in all Azure public regions.

- **Best fit:** Locking down PaaS-to-PaaS flows that private endpoints do not cover well, such as a search service reading storage, a monitoring workspace receiving data, or a key vault used by another PaaS service. Getting one access log for all public endpoint traffic across services. A stepping stone: transition mode shows what would be blocked before you enforce.
- **Avoid when:** The services you need are not onboarded, or are only in preview and you need a supported production control. You need private connectivity from on-premises, which is still a private endpoint job.
- **Pros:** One place to manage public network access for many resources. Outbound rules by FQDN give exfiltration control for PaaS-originated traffic, which private endpoints cannot do. Works alongside private endpoints: traffic arriving through a private endpoint is allowed without a perimeter rule.
- **Cons and trade-offs:** Coverage is partial and varies by service. In enforced mode, it overrides the resource's own firewall settings, so teams must learn a new place to look. Shared access signature (SAS) tokens are rejected for intra-perimeter and subscription-rule access.
- **Gotchas:**
  - Access modes: **Transition** (formerly Learning) falls back to the resource's existing firewall when no perimeter rule matches. **Enforced** denies everything not allowed by perimeter rules.
  - Inbound rules can use subscriptions, IP ranges and service tags. Outbound rules use FQDNs.
  - Documented limits include up to 100 perimeters per subscription (recommended), 200 profiles, 200 rule elements per profile in each direction, and 1,000 resources per perimeter.
  - Documented limitations include: Log Analytics workspaces with Microsoft Sentinel enabled cannot be associated, and Azure Backup is not supported for storage accounts in a perimeter. Read the limitations list for each service you add.
- **Cost model:** Check the Private Link pricing page for current perimeter meters.
- **Reliability:** A control-plane feature. No data path component to deploy.

**Onboarded services (verify before relying on this list).**

| Status | Services |
| --- | --- |
| Generally available | Azure Monitor (Log Analytics workspaces, Application Insights, alerts), Foundry IQ (Azure AI Search), Event Hubs, Key Vault, Storage, Service Bus, Microsoft Foundry resources |
| Public preview | App Configuration, Cosmos DB, SQL Database, Azure OpenAI resources (kind `OpenAI`), Event Grid |

### IP firewall rules

Allow listed public IPv4 ranges on the PaaS resource's own firewall.

- **Best fit:** Partner or software as a service (SaaS) callers with fixed addresses. Administrator access from a known office or jump host range during a transition. Services with no better option.
- **Avoid when:** The callers are in Azure in the same region as the resource. Depending on the service, traffic between Azure services in the same region may not present a public address that IP rules can match, which is one of the reasons service endpoints and resource instance rules exist.
- **Cons and trade-offs:** Addresses are not identity. Shared NAT addresses allow everyone behind them. Lists rot. No exfiltration protection.
- **Gotchas:** Storage accounts allow up to 400 IP rules and up to 400 virtual network rules. On-premises clients that arrive over ExpressRoute Microsoft peering or the internet appear with your public NAT addresses.

### Resource instance rules and trusted services

Two exceptions on a resource firewall for Azure services that have no fixed address and are not in your virtual network.

- **Resource instance rules** allow specific Azure resource instances (for example one named Data Factory or one search service) to reach a storage account. They grant network access only: the caller's managed identity still needs a role assignment.
- **Trusted service exceptions** ("Allow trusted Microsoft services") allow a Microsoft-defined list of services. Some entries cover any instance in your tenant, others apply only when the instance authenticates with a managed identity.
- **Best fit:** Platform features that write to or read from your resource and cannot use a private endpoint: diagnostic exports, backup, Event Grid delivery, some indexers.
- **Avoid when:** A managed private endpoint or shared private link exists for the same flow. Prefer the narrower, named mechanism.
- **Gotchas:** The trusted list differs per target service. "Trusted" does not mean "any Microsoft service".

## Head-to-head

### Private endpoint or service endpoint?

| Question | Private endpoint | Service endpoint |
| --- | --- | --- |
| On-premises or cross-region clients | Yes | No |
| Public endpoint can be fully disabled | Yes | No. The public endpoint stays, filtered by subnet |
| Exfiltration protection | Per resource, built in | None, except service endpoint policies for Storage |
| Behavior with forced tunneling | Stays on the backbone if DNS returns the private address | Stays on the backbone and bypasses the firewall |
| Firewall inspection possible | Yes, with routing and source NAT (SNAT) | No |
| DNS work | Significant | None |
| Cost | Per endpoint and per GB | Free |
| Setup effort | High | Low |

Choose private endpoints unless you can state why the weaker isolation is acceptable. A reasonable exception: very high-volume, low-sensitivity storage traffic from Azure-only compute, with a service endpoint policy restricting the accounts.

> [!TRADEOFF]
> Both can be enabled on the same resource. That is common during migration, but it leaves two paths with different inspection and logging. If private endpoints are the target, plan the date when virtual network rules are removed.

### Private endpoint or network security perimeter?

They are complementary. Private endpoints bring your virtual network and on-premises clients to the service on a private path. A perimeter governs what is left: the public endpoint and PaaS-to-PaaS calls. For a retrieval-augmented generation workload, for example, application compute reaches the search service through a private endpoint, while a perimeter containing the search service, storage account and key vault controls how those services reach each other and blocks other outbound destinations.

### Private endpoint or injection?

When a service offers both, ask what the service must initiate. A private endpoint is inbound only. If the service also needs to call private systems, you need injection or outbound integration as well. API Management shows the full range: inbound private endpoint on most tiers, outbound integration on the v2 tiers, and full injection on Developer, Premium and Premium v2. See [APIs, workflows and integration](#/integration).

## Private endpoint design details

### Sub-resources and counts

Each endpoint connects to one sub-resource (group ID). Plan the count before estimating cost or address space.

- Storage: `blob`, `file`, `queue`, `table`, `dfs`, `web`, each separate. Read access to the geo-secondary needs its own endpoint for the secondary instance. A failover does not need one: the primary endpoint follows the account.
- App Service: one endpoint per app, and deployment slots are separate. The Kudu (`scm`) site uses the same endpoint but needs its own DNS record.
- Microsoft Foundry and Azure OpenAI: one endpoint can require records in several zones (`privatelink.cognitiveservices.azure.com`, `privatelink.openai.azure.com`, `privatelink.services.ai.azure.com`).
- Container Registry: the endpoint takes one address for the registry and one for each regional data endpoint.

### DNS is the design

A private endpoint only works when the client resolves the service's normal FQDN to the endpoint's private address. Clients must keep using the public name (for example `account.blob.core.windows.net`), because the certificate and the service's routing depend on it. Everything about zones, forwarders and hybrid resolution is in [DNS design](#/dns). Review the two pages together.

### Network policies: NSGs and UDRs

Network policies for private endpoints are off by default on a subnet. The subnet property `privateEndpointNetworkPolicies` accepts `Disabled`, `NetworkSecurityGroupEnabled`, `RouteTableEnabled` or `Enabled` (both).

- Enable NSG support to restrict which sources can reach an endpoint. Without it, anything that can route to the address can connect, and the only control is the service's own authentication.
- Enable UDR support if traffic to endpoints must go through a firewall. See below.

### Routing private endpoint traffic through a firewall

Each private endpoint adds a /32 system route to its virtual network and to directly peered virtual networks. That route is more specific than anything you would normally write, which has three consequences:

1. A `0.0.0.0/0` route to a firewall does not capture private endpoint traffic. Clients in the same or peered virtual networks go straight to the endpoint.
2. To send that traffic through a firewall, enable the UDR network policy on the private endpoint subnet, then use a UDR on the client subnets with a prefix that covers the endpoint subnet (for example the endpoint subnet or virtual network range). With the policy enabled, a route equal to or more specific than the virtual network address space overrides the /32.
3. Without the policy, you need one /32 UDR per endpoint. A route table holds up to 400 routes, so this does not scale. Putting private endpoints in a dedicated subnet or virtual network makes the single-prefix approach clean.

**SNAT is required for symmetric return.** Microsoft recommends source NAT at the firewall for traffic to private endpoints so return traffic comes back through the same device. Azure Firewall always applies SNAT for application rules, which is why application rules are preferred here. With network rules, configure the firewall to always SNAT. Third-party appliances have an equivalent setting or tag.

In a Virtual WAN secured hub, the same rule applies: enable network policies (at least for UDR) on private endpoint subnets so traffic does not bypass the hub firewall. See [Network topology: hub-spoke and Virtual WAN](#/network-topology) and [Network security and inspection](#/network-security).

> [!TRADEOFF]
> Inspecting private endpoint traffic adds firewall processing cost, a throughput ceiling and a failure dependency to every database and storage call. Field experience: inspect on-premises-to-endpoint and cross-workload flows, and let a workload reach its own endpoints directly, controlled by NSGs on the endpoint subnet. Microsoft's guidance describes both models and leaves the choice to your security requirements.

### Cross-region endpoints and disaster recovery

- An endpoint must be in the same region and subscription as its virtual network. The target can be in any region.
- An endpoint in region A for a resource in region B is supported and useful, but every call then depends on region A's network as well as region B's service.
- For multi-region workloads, deploy an endpoint in each region's virtual network for each shared dependency. The secondary region's compute should not depend on endpoints in the primary region.
- Two endpoints for the same resource create two candidate A records for the same name. Which one clients get is a DNS design decision, covered in [DNS design](#/dns).
- For services with their own failover (storage account failover, SQL failover groups, Cosmos DB multi-region), check per service which endpoints and records must already exist in the secondary region. Create them before the disaster, not during it. Recovery planning is in [Disaster recovery strategies](#/dr-strategies).

### Private endpoints from on-premises

Private endpoints are reachable over ExpressRoute private peering or site-to-site VPN. Microsoft peering is not needed. Three things must be true:

1. On-premises DNS forwards the service's public zone name to a resolver in Azure that can see the private DNS zones.
2. On-premises routing and firewalls allow the endpoint subnet ranges.
3. If a hub firewall is in the path, the SNAT rule above is in place.

See [Hybrid connectivity](#/hybrid-connectivity).

### Scale limits

Documented limits to keep in view (confirm on the limits page before a large rollout):

| Limit | Value |
| --- | --- |
| Private endpoints per virtual network | 1,000 |
| Private endpoints per subscription | 64,000 |
| Private endpoints per storage account | 200 |
| Private endpoints per key vault | 64 |
| Private endpoints per SQL logical server | 250 |
| Private endpoints per App Service app | 100 |
| Private DNS zone groups per endpoint | 1, with up to 5 zones in the group |
| Routes per route table | 400 |

Subnet address space is the practical limit long before these. Give private endpoints a dedicated subnet per spoke, sized for the sub-resource count plus growth.

### Azure Policy for DNS at scale

The Cloud Adoption Framework pattern for many workload teams:

- Private DNS zones for Private Link live centrally in the connectivity subscription.
- A `DeployIfNotExists` policy creates the private DNS zone group on every new private endpoint, which writes and later removes the A record in the central zone. Built-in "Configure ... to use private DNS zones" policies exist per service.
- A deny policy stops workload teams creating their own `privatelink.*` zones.
- Deny or audit policies require public network access to be disabled per service.

With this in place, a workload team needs no permissions on the central zones. Without it, expect manual records, orphaned records after endpoint deletion, and local zones that shadow the central ones. See [Governance and landing zones](#/governance-landing-zones).

### Approval workflow

- **Automatic approval:** the requester has permission on the target resource. Typical inside one team or subscription.
- **Manual approval:** the requester knows the resource ID or alias but lacks permission. The connection stays `Pending` until the resource owner approves or rejects it. Cross-tenant connections always work this way.
- Connection states are `Pending`, `Approved`, `Rejected` and `Disconnected`.

Review points: who is allowed to approve inbound connections on shared data services, and whether anyone audits pending and approved connections from unknown subscriptions.

> [!WARNING]
> Field experience: private endpoints can also be an exfiltration path. Anyone who can create a private endpoint in your virtual network can request a connection to a resource in another tenant that they control, and approve it there. Restrict who can create private endpoints, and use Azure Policy to limit target resources to your own subscriptions or tenant where the built-in or custom policies allow it.

## Private Link service: publishing your own service

Private Link service lets you offer your own application to consumers in other virtual networks or tenants through private endpoints, without peering or overlapping address concerns.

- It sits in front of a Standard Load Balancer with a network interface-based backend pool, in the same region as the load balancer.
- Consumers create a private endpoint using the service's resource ID or alias. Traffic is source-NATed to addresses from a NAT subnet in the provider network (up to eight NAT IP addresses per service), so the provider never sees the consumer's address space. Enable TCP Proxy v2 if the application needs the consumer's source information.
- Visibility can be limited to role-based access, to listed subscriptions, or opened to anyone with the alias. Auto-approval can be limited to listed subscriptions.
- IPv4 only for the service's frontend. The documented limits are eight Private Link services per Standard Load Balancer and 800 per subscription.
- Private Link service Direct Connect (preview) can target any privately routable IP address without a load balancer.

**Best fit:** SaaS providers, shared platform services consumed by many business units, and connecting networks with overlapping address ranges. It is also what Azure Front Door Premium uses to reach origins behind an internal load balancer.

## Managed private endpoints and managed virtual networks

Some services run their compute in a Microsoft-managed virtual network and create private endpoints from there to your resources. You approve each one on the target resource. Your own virtual network is not involved, so your routes, NSGs and firewall do not see this traffic.

| Service | What is managed | Exfiltration control | Notes |
| --- | --- | --- | --- |
| Azure Data Factory | Managed virtual network integration runtime with managed private endpoints | Yes, outbound only through approved endpoints when configured that way | Chosen per integration runtime. An existing runtime cannot be switched. Use a self-hosted runtime for sources that Private Link cannot reach |
| Azure Synapse Analytics | Managed workspace virtual network with managed private endpoints | Optional data exfiltration protection, set at workspace creation | Endpoints to the workspace's own SQL pools are created automatically |
| Microsoft Fabric | Managed private endpoints for Spark-based workloads (and Eventstream in preview), plus tenant-level and workspace-level private links for inbound | Outbound access protection features vary by workload | Blocking public internet access disables several Fabric features. Read the limitation list first |
| Azure Machine Learning and hub-based Foundry projects | Managed virtual network for compute, with outbound modes "allow internet outbound" and "allow only approved outbound" | Yes in approved-outbound mode | FQDN outbound rules deploy a managed firewall and add cost. Mode changes are restricted |
| Microsoft Foundry (current resource model) | Inbound private endpoint on the Foundry resource. Agent Service can inject into a delegated subnet you provide | Your egress controls on that subnet | Bring your own Storage, Azure AI Search and Cosmos DB behind private endpoints for the standard agent setup. See [AI workload architecture](#/ai-architecture) |
| Azure AI Search | Shared private links: outbound connections from indexers and skillsets to your data sources | Not applicable | Billed per shared private link. Tier restrictions apply. The target owner must approve |
| Azure Managed Grafana | Managed private endpoints to data sources and Private Link services | Not applicable | Standard tier |
| Azure Front Door Premium | Private Link origins from Front Door's managed regional network | Not applicable | See [Load balancing and application delivery](#/load-balancing) |
| API Management | Inbound private endpoint on the gateway. Outbound through integration or injection | Your egress controls | Tier dependent |
| Azure Container Apps | Private endpoint on a workload profiles environment for inbound | Your egress controls | Requires public network access disabled on the environment and adds a platform charge |

> [!NOTE]
> Managed private endpoints approve in the same place as ordinary ones: the target resource's private endpoint connections list. They appear with the managed service's subscription, not yours. Make sure resource owners know which pending requests to expect.

## Disabling public network access: what breaks

Turning off public access is the point of the exercise, and it has predictable side effects. Check each before the change, not after.

| What breaks | Why | Fix |
| --- | --- | --- |
| Portal data-plane views: storage browser, Key Vault secret listing, registry repository listing, database query editors | The browser calls the data plane from the user's machine, which is on the internet | Access from a network that resolves and routes to the private endpoint (corporate network, VPN, Azure Bastion to a jump host) |
| Microsoft-hosted CI/CD agents | Hosted agents run on public networks | Self-hosted or virtual network-injected agents and runners. Remember the App Service `scm` endpoint is private too |
| Infrastructure as code state and artifact storage | Pipelines read state files, templates and packages from storage accounts | Same as above, or keep those accounts outside the restriction with strong identity controls |
| Azure AI Search indexers and skillsets | They run outside your network | Shared private links, or the private execution environment where applicable |
| Data Factory, Synapse and Fabric pipelines | Default runtimes use public networks | Managed virtual network runtimes with managed private endpoints, or self-hosted runtimes |
| Diagnostic settings, flow logs and other platform exports to storage | The platform service writes from outside your network | Trusted service exception or resource instance rules on the target account |
| Azure Monitor ingestion and query | Agents and users reach public Monitor endpoints | Azure Monitor Private Link Scope with a private endpoint, and decide the access modes deliberately |
| Backup, replication and import or export features | Service-to-service flows on public endpoints | Check per service. Trusted service exceptions or private endpoints for the vault |
| Event Grid delivery, Logic Apps connectors, Power Platform connectors | The delivering service is multitenant | Trusted service exceptions where available, private delivery options, or a relay through a component inside the network |
| Business intelligence and reporting tools | The SaaS service queries from Microsoft's network | Virtual network data gateway or equivalent |
| Developers on laptops | Not on a network that can resolve the private name | VPN with correct DNS, cloud development environments, or a jump host |
| Partner and cross-tenant access | The partner resolves the public name and is blocked | A private endpoint in the partner's network (cross-tenant approval), or an IP rule exception |

> [!TIP]
> For Storage and Key Vault, try the change in an audit-first way: enable diagnostic logging, look at which callers still arrive on the public endpoint over a full business cycle (month end included), then disable. A network security perimeter in transition mode gives the same view for supported services.

## The outbound side: virtual network integration and delegated subnets

Inbound private endpoints are half the picture. The compute that calls them must send traffic into the virtual network.

**App Service and Functions**

- Regional virtual network integration is outbound only. It needs a dedicated subnet delegated to the service in the same region as the app. Microsoft recommends a /26 so a plan can reach maximum scale and still perform upgrades.
- Choose whether all outbound traffic or only private-range traffic is routed into the virtual network. Route all traffic if the app must resolve and reach private endpoints consistently and you want NSGs, UDRs and NAT gateway to apply to everything.
- Hosting plan matters for Functions: Flex Consumption, Elastic Premium and Dedicated plans support both virtual network integration and inbound private endpoints. The Consumption plan supports neither.
- Inbound private endpoints for apps need Basic tier or higher.

**Container Apps**

- A workload profiles environment in a custom virtual network supports UDRs and NAT gateway on its subnet, so egress can go through a firewall. The minimum subnet size is /27.
- An internal environment exposes apps on an internal load balancer address. A private endpoint on the environment is the alternative when the consumers are in other networks.

**API Management**

- Standard v2 and Premium v2 support outbound virtual network integration. Premium v2 and the classic Developer and Premium tiers support injection.

**Delegated subnets in general**

- One delegation per subnet, and usually one service instance or plan per subnet.
- Size for maximum scale-out plus upgrade headroom. Running out of addresses shows up as failed scale operations, not as a clear error.
- When the default route points at a firewall, the firewall needs rules for the platform dependencies of each injected or integrated service. Collect these per service before go-live. See the [egress design tree](#/tree/egress-design).

> [!CHANGED]
> New virtual networks created with API versions released after March 31, 2026 default to private subnets with no default outbound access. Integrated and injected compute needs an explicit outbound path (NAT gateway, firewall or load balancer outbound rules) for anything that is not reached through a private endpoint.

## Why private endpoints matter more with forced tunneling

In many enterprise networks, the default route (`0.0.0.0/0`) in every spoke points to a central firewall, or is advertised from on-premises so that all internet-bound traffic leaves through an on-premises perimeter. In that topology, a call to a PaaS public endpoint is internet-bound traffic. It goes to the firewall, or across the WAN to on-premises and back to Azure over the internet. The result is added latency, WAN bandwidth use, a dependency on the on-premises perimeter for an Azure-to-Azure call, and a firewall rule for every service FQDN. If the perimeter does not allow the destination, the call fails.

A private endpoint changes the path. Its /32 route is more specific than the default route, so traffic to it stays inside the virtual network and on the Azure backbone. This holds only when DNS returns the private address. If the client resolves the public address instead, the traffic silently takes the default route: it either hairpins through the firewall or on-premises and arrives at the service's public endpoint, where it is rejected if public access is disabled, or accepted if it is not, in which case the private endpoint is being bypassed and nobody notices.

```mermaid
flowchart LR
  app["Workload in spoke"] --> dns{"DNS answer for the service name"}
  dns -->|"Private IP"| pe["Private endpoint (stays on Azure backbone)"]
  dns -->|"Public IP"| fw["Default route to central or on-premises firewall"]
  pe --> svc["PaaS resource"]
  fw --> pub["Public endpoint: blocked, or reached by the long path"]
```

Review consequences:

- In a forced-tunnel environment, treat private endpoints (or injection) as the default for every PaaS dependency, including the less obvious ones: Key Vault, Container Registry, Azure Monitor, App Configuration and storage accounts used by the platform itself.
- Test resolution from the actual compute, not from a jump host with different DNS settings.
- Service endpoints also keep traffic on the backbone and bypass the tunnel, with the weaker isolation described above.
- Some dependencies have no private option, such as Microsoft Entra ID token endpoints and some management and telemetry endpoints. These must be allowed through the firewall. List them explicitly.

## Per-service quick reference

"PE" means inbound private endpoint. Tier notes are the ones most often missed. Always confirm on the service's own networking page.

| Service | Private model | Notes |
| --- | --- | --- |
| Azure Storage (Blob, Files, Queue, Table, Data Lake Storage) | PE per sub-resource. Service endpoints. Network security perimeter | Separate endpoints for `blob` and `dfs`. Resource instance rules and trusted services for platform flows |
| Azure SQL Database | PE on the logical server. Service endpoints | Perimeter support is in preview |
| Azure SQL Managed Instance | Injection into a delegated subnet. Optional PE | The PE covers port 1433 only and needs manually managed DNS. Public endpoint is optional and off by default |
| Azure Cosmos DB | PE per API sub-resource. Service endpoints | Multi-region accounts add an address per region to the endpoint |
| Azure Database for PostgreSQL flexible server | Injection or PE, chosen at creation | A server created with virtual network integration cannot add private endpoints |
| Azure Database for MySQL flexible server | Injection or PE | Check the current rules for combining or switching |
| Azure Managed Redis | PE | Zone `privatelink.redis.azure.net` |
| Azure Key Vault | PE. Service endpoints. Network security perimeter | Trusted service exception needed for several platform integrations |
| App Service and Functions | Inbound PE. Outbound virtual network integration. Injection with App Service Environment | Basic tier or higher for PE. Functions Consumption plan has neither |
| Azure Container Apps | Environment in a custom virtual network (internal or external). PE on workload profiles environments | Internal environments need a private DNS zone for the environment domain |
| Azure Kubernetes Service | Nodes injected. API server private through API Server VNet Integration or a Private Link-based private cluster | See [DNS design](#/dns) for private cluster zones |
| Azure Container Registry | PE (Premium tier) | Disabling public access blocks hosted build agents and portal browsing from outside |
| Azure Service Bus | PE (Premium tier). Service endpoints. Network security perimeter | |
| Azure Event Hubs | PE (not Basic tier). Service endpoints. Network security perimeter | |
| Azure Event Grid | PE for publishing to topics, domains and namespaces | Delivery to private destinations needs a separate design. See [Messaging and eventing](#/messaging) |
| API Management | Inbound PE on most tiers. Outbound integration (v2 tiers). Injection (Developer, Premium, Premium v2) | PE is not available on classic instances already injected into a virtual network |
| Azure AI Search | Inbound PE. Shared private links outbound. Network security perimeter | Shared private links have tier restrictions |
| Microsoft Foundry and Azure OpenAI | Inbound PE on the resource. Agent subnet injection | Several DNS zones per endpoint. See [AI workload architecture](#/ai-architecture) |
| Azure Monitor | Azure Monitor Private Link Scope with one PE. Network security perimeter | The scope affects all monitored resources that share the DNS, so plan it centrally |
| Azure Databricks | Injection, plus Private Link for front-end and back-end connections | See [Analytics platforms](#/analytics) |
| Data Factory, Synapse, Fabric | Managed virtual networks and managed private endpoints, plus inbound private links | See the managed private endpoints table above |

## Common mistakes

- **Private endpoint created, public access left enabled.** The resource is reachable both ways and nobody can tell which path clients use.
- **DNS treated as someone else's problem.** The endpoint exists, the name still resolves to the public address, and traffic takes the default route.
- **Private DNS zone created per workload** in each spoke, shadowing or conflicting with the central zone.
- **Service endpoint and private endpoint both enabled indefinitely**, so firewall bypass and inspected paths coexist.
- **Assuming service endpoints work from on-premises.** They do not.
- **Assuming a private endpoint makes outbound calls private.** App Service, Functions and Logic Apps need virtual network integration for outbound.
- **UDR to the firewall without enabling the network policy on the endpoint subnet.** The /32 route wins and traffic bypasses the firewall.
- **Firewall inspection without SNAT**, producing asymmetric flows that fail intermittently.
- **One endpoint for a storage account** when clients use blob, file and Data Lake endpoints.
- **Endpoints only in the primary region.** The secondary region's compute cannot reach shared dependencies when the primary is down.
- **Wrong tier.** Private endpoints designed for Service Bus Standard, Container Registry Basic or Standard, or a Functions Consumption plan.
- **Public access disabled without an inventory of platform callers.** Indexers, pipelines, diagnostics and backups stop silently.
- **Hosted pipeline agents left in the design** after the deployment targets went private.
- **Subnets too small** for delegated services or for the real sub-resource count.
- **No control over who can create or approve private endpoints**, including to resources in other tenants.
- **Network security perimeter left in transition mode permanently**, which logs but does not enforce.

> [!REVIEW]
> Questions to ask about private access:
> - For each PaaS dependency, which mechanism is used inbound and which outbound? Is public network access disabled, and how is that enforced by policy?
> - Does every client location (each spoke, each region, on-premises, developer machines, build agents) resolve the service name to the private address? How was it tested?
> - Where do the private DNS zones live, and what creates and removes the records?
> - Is private endpoint traffic meant to be inspected? If yes, show the network policy setting, the route and the SNAT configuration.
> - Is there a default route to a firewall or to on-premises? Which dependencies still use public endpoints and are they allowed there?
> - Which platform services (indexers, pipelines, monitoring, backup, eventing) call this resource, and how do they get in after public access is disabled?
> - What exists in the secondary region before a failover: endpoints, DNS records, approvals?
> - Do the chosen tiers support the private features the design assumes?
> - Who can approve private endpoint connections on shared resources? Who can create endpoints to external resources?
> - How many endpoints will there be in a year, and are the subnets, the cost estimate and the automation sized for that?
> - Where service endpoints remain, what limits the accounts a workload can reach?

## Decision tree

{{tree:private-access}}

For AI workloads specifically, see the [AI security and isolation tree](#/tree/ai-security-isolation). All trees are listed in [all decision trees](#/trees).

## Sources

- [What is Azure Private Link?](https://learn.microsoft.com/en-us/azure/private-link/private-link-overview)
- [What is a private endpoint?](https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-overview)
- [Azure Private Link availability](https://learn.microsoft.com/en-us/azure/private-link/availability)
- [Manage network policies for private endpoints](https://learn.microsoft.com/en-us/azure/private-link/disable-private-endpoint-network-policy)
- [Use Azure Firewall to inspect traffic destined to a private endpoint](https://learn.microsoft.com/en-us/azure/private-link/inspect-traffic-with-azure-firewall)
- [Secure traffic destined to private endpoints in Azure Virtual WAN](https://learn.microsoft.com/en-us/azure/firewall-manager/private-link-inspection-secure-virtual-hub)
- [Manage Azure private endpoints](https://learn.microsoft.com/en-us/azure/private-link/manage-private-endpoint)
- [What is Azure Private Link service?](https://learn.microsoft.com/en-us/azure/private-link/private-link-service-overview)
- [Azure Private Link frequently asked questions](https://learn.microsoft.com/en-us/azure/private-link/private-link-faq)
- [Azure private endpoint DNS configuration](https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-dns)
- [Private Link and DNS integration at scale](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/private-link-and-dns-integration-at-scale)
- [What is a network security perimeter?](https://learn.microsoft.com/en-us/azure/private-link/network-security-perimeter-concepts)
- [Virtual network service endpoints](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-service-endpoints-overview)
- [Virtual network service endpoint policies for Azure Storage](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-service-endpoint-policies-overview)
- [Standard service endpoints overview](https://learn.microsoft.com/en-us/azure/private-link/service-endpoint-standard-overview)
- [Deploy dedicated Azure services into virtual networks](https://learn.microsoft.com/en-us/azure/virtual-network/vnet-integration-for-azure-services)
- [What is subnet delegation?](https://learn.microsoft.com/en-us/azure/virtual-network/subnet-delegation-overview)
- [Virtual network traffic routing](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-udr-overview)
- [Default outbound access in Azure](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access)
- [Azure subscription and service limits, quotas, and constraints](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Azure Storage firewall and virtual network rules](https://learn.microsoft.com/en-us/azure/storage/common/storage-network-security)
- [Trusted Azure services for Azure Storage](https://learn.microsoft.com/en-us/azure/storage/common/storage-network-security-trusted-azure-services)
- [Resource instance rules for Azure Storage](https://learn.microsoft.com/en-us/azure/storage/common/storage-network-security-resource-instances)
- [Use private endpoints for Azure Storage](https://learn.microsoft.com/en-us/azure/storage/common/storage-private-endpoints)
- [Integrate your app with an Azure virtual network](https://learn.microsoft.com/en-us/azure/app-service/overview-vnet-integration)
- [App Service networking features](https://learn.microsoft.com/en-us/azure/app-service/networking-features)
- [Use private endpoints for App Service apps](https://learn.microsoft.com/en-us/azure/app-service/overview-private-endpoint)
- [Azure Functions networking options](https://learn.microsoft.com/en-us/azure/azure-functions/functions-networking-options)
- [Networking in Azure Container Apps environment](https://learn.microsoft.com/en-us/azure/container-apps/networking)
- [Use a private endpoint with an Azure Container Apps environment](https://learn.microsoft.com/en-us/azure/container-apps/how-to-use-private-endpoint)
- [Virtual network concepts for API Management](https://learn.microsoft.com/en-us/azure/api-management/virtual-network-concepts)
- [Use a private endpoint with API Management](https://learn.microsoft.com/en-us/azure/api-management/private-endpoint)
- [Azure Data Factory managed virtual network](https://learn.microsoft.com/en-us/azure/data-factory/managed-virtual-network-private-endpoint)
- [Azure Synapse Analytics managed private endpoints](https://learn.microsoft.com/en-us/azure/synapse-analytics/security/synapse-workspace-managed-private-endpoints)
- [Managed private endpoints in Microsoft Fabric](https://learn.microsoft.com/en-us/fabric/security/security-managed-private-endpoints-overview)
- [Private links in Microsoft Fabric](https://learn.microsoft.com/en-us/fabric/security/security-private-links-overview)
- [Workspace managed virtual network isolation in Azure Machine Learning](https://learn.microsoft.com/en-us/azure/machine-learning/how-to-managed-network)
- [Configure private link for Microsoft Foundry](https://learn.microsoft.com/en-us/azure/ai-foundry/how-to/configure-private-link)
- [Make outbound connections through a shared private link in Azure AI Search](https://learn.microsoft.com/en-us/azure/search/search-indexer-howto-access-private)
- [Connect Azure Managed Grafana to data sources privately](https://learn.microsoft.com/en-us/azure/managed-grafana/how-to-connect-to-data-source-privately)
- [Secure your origin with Private Link in Azure Front Door Premium](https://learn.microsoft.com/en-us/azure/frontdoor/private-link)
- [Connectivity architecture for Azure SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/connectivity-architecture-overview)
- [Azure Private Link for Azure SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/private-endpoint-overview)
- [Azure Private Link for Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/private-endpoint-overview)
- [Integrate Key Vault with Azure Private Link](https://learn.microsoft.com/en-us/azure/key-vault/general/private-link-service)
- [Allow access to Azure Service Bus namespaces via private endpoints](https://learn.microsoft.com/en-us/azure/service-bus-messaging/private-link-service)
- [Allow access to Azure Event Hubs namespaces via private endpoints](https://learn.microsoft.com/en-us/azure/event-hubs/private-link-service)
- [Connect privately to an Azure container registry using Azure Private Link](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-private-link)
- [Private endpoints for Azure Database for PostgreSQL flexible server](https://learn.microsoft.com/en-us/azure/postgresql/flexible-server/concepts-networking-private-link)
- [Private Link for Azure Database for MySQL flexible server](https://learn.microsoft.com/en-us/azure/mysql/flexible-server/concepts-networking-private-link)
- [Azure Managed Redis with Azure Private Link](https://learn.microsoft.com/en-us/azure/redis/private-link)
- [Configure private endpoints for Azure Event Grid](https://learn.microsoft.com/en-us/azure/event-grid/configure-private-endpoints)
- [Use Azure Private Link to connect networks to Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/private-link-security)
- [Private clusters in Azure Kubernetes Service](https://learn.microsoft.com/en-us/azure/aks/private-clusters)
- [API Server VNet Integration in Azure Kubernetes Service](https://learn.microsoft.com/en-us/azure/aks/api-server-vnet-integration)
