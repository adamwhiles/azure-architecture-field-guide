# Network security

Use this page to decide how traffic is segmented and inspected: which Azure Firewall SKU or third-party firewall model fits, where inspection sits, and what it costs in latency and availability. It also covers a common transitional design, in which Azure traffic is inspected by on-premises firewalls, and how to move off it in stages.

## At a glance

| Control | Layer | Scope | Use it for | Does not do |
|---|---|---|---|---|
| Network security group (NSG) | 3 and 4, stateful | Subnet or network interface | Baseline allow and deny inside and between subnets | Fully qualified domain name (FQDN) filtering, inspection, logging of payloads |
| Application security group (ASG) | Grouping for NSG rules | Network interfaces in one virtual network (VNet) | Rules written by role ("web", "db") instead of IP address | Span VNets |
| Azure Virtual Network Manager (AVNM) security admin rules | 3 and 4 | Many VNets across subscriptions | Organization-wide guardrails that workload teams cannot override | Replace NSGs for application rules |
| Azure Firewall | 3 to 7 | Hub or virtual hub | Central egress filtering, east-west inspection, threat intelligence, intrusion detection and prevention (Premium) | User-identity policy, wide area network (WAN) functions |
| Third-party network virtual appliance (NVA) or next-generation firewall (NGFW) | 3 to 7 | Hub, virtual hub or spoke | One vendor policy across cloud and on-premises, features Azure Firewall lacks | Run itself: you or the vendor's managed service operate it |
| Web application firewall (WAF) | 7, HTTP | Application Gateway or Azure Front Door | Inbound web protection. See [Load balancing](#/load-balancing) | Non-HTTP traffic, egress |
| Azure DDoS Protection | 3 and 4 | Public IP addresses | Volumetric and protocol attack mitigation | Application-layer attacks (use a WAF) |
| Private endpoints | Addressing | Per platform service | Remove public exposure of platform services. See [Private connectivity](#/private-connectivity) | Inspect anything |

## Segmentation

### NSGs and ASGs

- Put an NSG on every subnet. The default rules allow all traffic inside the VNet and from peered VNets, so segmentation needs an explicit lower-priority deny with specific allows above it.
- Use ASGs to write rules by role. All network interfaces in an ASG must be in the same VNet, and when a rule uses ASGs as both source and destination, both must be in that VNet. ASGs do not work across spokes.
- Use service tags in place of IP ranges for Azure services. Use NSG outbound rules as the safety net behind any routing-based control, because routes can be withdrawn.
- NSGs and route tables apply to private endpoint traffic only when network policies are enabled on the private endpoint subnet.

### AVNM security admin rules

Security admin rules are evaluated before NSGs and are deployed centrally to network groups.

| Action | Effect | Typical use |
|---|---|---|
| Deny | Traffic is dropped. NSGs are not evaluated | Block high-risk ports from the internet everywhere |
| Allow | Traffic continues to NSG evaluation, which can still deny it | Baseline that teams can tighten |
| Always Allow | Traffic is allowed regardless of NSG rules | Guarantee that security scanners, domain controllers or monitoring cannot be blocked |

By default the rules are not applied to VNets that contain services with strict network intent policies, such as Azure SQL Managed Instance and Azure Databricks, or to subnets that host Application Gateway (without network isolation), Azure Bastion, and VPN or ExpressRoute gateways. Check the exclusions before you claim full coverage.

### Micro-segmentation

- Segment at the smallest boundary you can operate: subscription and VNet per workload first, then subnet per tier with NSGs, then ASGs inside a subnet.
- Route traffic through a firewall when you need layer 7 inspection, FQDN rules or central logging between segments. Do not route through a firewall only to implement an allow list that an NSG could hold: it adds latency, cost and a shared failure point.
- Azure cannot redirect traffic between two subnets of one VNet through a Virtual WAN hub firewall. In a customer-managed hub you can with subnet-level user-defined routes (UDRs), at the cost of complexity.
- For Azure Kubernetes Service (AKS), segmentation inside the cluster is a Kubernetes network policy matter. See [Containers](#/containers).

### Flow logs

> [!CHANGED]
> NSG flow logs retire on September 30, 2027, and new NSG flow logs can no longer be created. Use virtual network flow logs, which are enabled at VNet, subnet or network interface scope, cover resources that NSG flow logs could not (such as Application Gateway and VPN and ExpressRoute gateway subnets), and show AVNM security admin rule decisions and whether VNet encryption applied.

Send flow logs to traffic analytics. You need this data before any change of inspection path, because it is the only reliable inventory of who talks to whom.

## Azure Firewall

Microsoft's managed, stateful firewall with built-in high availability and autoscale.

- **Best fit:** central egress control with FQDN and URL filtering, east-west inspection between spokes, and designs that want a platform service with no appliances to patch. It fits both hub VNets and Virtual WAN secured hubs.
- **Avoid when:** you need policy by user identity, the same rule base and tooling as an existing on-premises firewall estate, or VPN and software-defined WAN (SD-WAN) termination on the firewall.
- **Pros:** zone-redundant, scales without design effort, policy as an Azure resource (Firewall Policy) with inheritance, native integration with routing intent, service tags and FQDN tags that Microsoft maintains for its own services.
- **Cons and trade-offs:** fewer inspection features than specialized NGFWs. Rule processing order (DNAT, then network, then application) surprises teams used to other products.
- **Gotchas:** scale-in and maintenance can drop long-lived TCP connections. Destination network address translation (NAT) also source-NATs, so back ends lose the client IP address. Intrusion prevention in alert and deny mode and Transport Layer Security (TLS) inspection reduce maximum throughput: check the performance page.
- **Cost model:** a fixed hourly charge per deployment that rises by SKU, plus a per-GB data processing charge. Each hub needs its own firewall.
- **Reliability:** built-in high availability in every SKU. Availability zones add no charge, and for new deployments the platform manages zone allocation.

### SKU comparison

| Capability | Basic | Standard | Premium |
|---|---|---|---|
| Throughput (autoscale) | Up to 250 Mbps | Up to 30 Gbps | Up to 100 Gbps |
| Fat flow (single connection) | Not applicable | 1 Gbps | 10 Gbps |
| Threat intelligence filtering | Alert only | Alert and deny | Alert and deny |
| Application FQDN filtering (HTTPS and SQL by server name) | Yes | Yes | Yes |
| Network-rule FQDN filtering (any port and protocol) | No | Yes | Yes |
| Web categories | No | Yes, by FQDN | Yes, by full URL |
| Domain Name System (DNS) proxy and custom DNS | No | Yes | Yes |
| TLS inspection | No | No | Outbound and east-west, with your certificate authority. Inbound through Application Gateway |
| Intrusion detection and prevention system (IDPS) | No | No | Signature-based, managed by Microsoft |
| URL filtering on the full path | No | No | Yes |
| Forced tunneling | Yes | Yes | Yes |
| Deployment without a public IP address in forced tunnel mode | No | Yes | Yes |
| Central management (Firewall Manager, Firewall Policy) | Yes | Yes | Yes |
| Aimed at | Small environments | General use | Regulated environments, including card payment processing |

**Which SKU:** choose Premium when the requirement says TLS inspection, IDPS or URL-path filtering, or when a single flow needs more than 1 Gbps. Choose Standard for FQDN-based egress control and threat intelligence at scale. Choose Basic only for small environments with low throughput and no need for DNS proxy. You can change between Standard and Premium in place without downtime.

### Features that shape a design

- **DNS proxy:** network-rule FQDN filtering needs the firewall to resolve the same names as the clients. Enable DNS proxy and point every spoke's DNS at the firewall, which forwards to your resolver. See [DNS](#/dns).
- **Source NAT (SNAT) capacity:** each public IP address gives 2,496 SNAT ports per firewall instance. In a hub VNet, attach a NAT gateway to `AzureFirewallSubnet` for large-scale egress (use StandardV2 with a zone-redundant firewall). In a secured virtual hub, NAT gateway is not supported: add public IP addresses.
- **Forced tunneling and the Management NIC:** to send the firewall's own outbound traffic to another device (on-premises or an NVA), the firewall needs the Management NIC, with `AzureFirewallManagementSubnet` (minimum /26) keeping a default route straight to the internet for platform management. Destination NAT is not supported in this mode. Internet-bound traffic is source-NATed to the firewall's private IP address unless you change the private range setting. In a secured virtual hub, forced tunneling is done through routing intent.
- **Autoscale and prescaling:** the firewall scales on throughput, CPU and connections, which takes minutes. Prescaling lets you set minimum and maximum capacity units so capacity is there before a known peak or a cutover.
- **Firewall Policy and Firewall Manager:** a policy is a separate resource that can be attached to many firewalls, with parent and child inheritance for global and local rules. Firewall Manager is the management view across hubs. Third-party "security partner providers" in Firewall Manager are now limited to Zscaler.
- **Draft and deployment:** make a batch of rule changes in a draft of the policy and apply them in one deployment, instead of one slow update per change. It supports one draft per policy and does not cover classic rules.
- **Explicit proxy:** clients send HTTP and HTTPS to the firewall as a proxy, with optional proxy auto-configuration file hosting, configured in Firewall Policy on Standard and Premium. The Learn page showed no preview label when this guide was written: confirm its status in your region before depending on it.
- **Policy analytics and Copilot:** policy analytics finds unused and overlapping rules. Microsoft Security Copilot can query IDPS signatures and firewall logs in natural language and needs Security Copilot capacity.
- **Customer-controlled maintenance:** you can set a maintenance window.
- **In preview:** an AI security add-on for Premium (prompt and malware threat protection and related capabilities), dual-stack IPv6, change tracking, and customer-provided public IP addresses in secured hubs.

## Third-party NVAs and NGFWs

Four deployment models exist. The model matters more than the vendor, because it decides who operates the appliance and what routing you must build.

| Model | Topology | Who operates it | Routing | Main limit |
|---|---|---|---|---|
| Integrated NVA in the Virtual WAN hub | Virtual WAN | Vendor managed application, you manage policy | Routing intent | Listed vendors only, one per hub |
| Software as a service (SaaS) firewall in the hub | Virtual WAN | Vendor | Routing intent | One product today, public Azure only |
| NVA virtual machines (VMs) in a spoke or security VNet | Virtual WAN | You | Border Gateway Protocol (BGP) peering with the hub, or static routes | You build high availability and scaling |
| NVA VMs in a customer-managed hub | Hub-spoke | You | UDRs to a load balancer, or Azure Route Server | Most design work, most freedom |

### Integrated NVA in the Virtual WAN hub

The vendor's firewall is deployed from Azure Marketplace into the hub as a managed application.

- **Vendors (NGFW):** Check Point CloudGuard Network Security, Fortinet NGFW, and Cisco Secure Firewall Threat Defense. Fortinet also offers a dual-role SD-WAN and NGFW appliance. SD-WAN-only appliances are listed in [Hybrid connectivity](#/hybrid-connectivity). Microsoft has closed onboarding of new partners.
- **Best fit:** a Virtual WAN estate that wants an existing firewall vendor's policy and tooling with the least routing work.
- **Avoid when:** your vendor is not listed, you need direct access to the appliance operating system, or the hub already holds an integrated SD-WAN NVA from another vendor.
- **Pros:** native next hop for routing intent, no load balancers or UDRs, capacity set by NVA infrastructure units, instances spread across availability zones, upgrades through the managed application.
- **Cons and trade-offs:** resources sit in a managed resource group you cannot change. Management is through the vendor's console. A hub holds one integrated NVA, and a firewall NVA cannot share a hub with a separate SD-WAN connectivity NVA.
- **Gotchas:** inbound internet (destination NAT) for hub NGFW NVAs is listed as preview. Dual-role appliances in active-active mode can produce asymmetric flows. Hub address size limits the number of NVA addresses.
- **Cost model:** vendor license (bring your own) plus a Microsoft charge per NVA infrastructure unit.
- **Reliability:** platform-managed instance redundancy inside the hub. Still one hub, one region.

### SaaS firewall in the hub

Palo Alto Networks Cloud NGFW is an Azure Native Integration: a vendor-run firewall service that appears as an Azure resource and is attached to a virtual hub as a routing intent next hop.

- **Best fit:** organizations standardized on Palo Alto Networks that want a service, not appliances, and manage policy in Panorama or the Azure portal.
- **Avoid when:** you run in sovereign or national clouds, or the hub holds an integrated SD-WAN NVA.
- **Pros:** no VMs, no managed-application infrastructure units, pay-as-you-go through Marketplace, supports destination NAT and routing intent.
- **Cons and trade-offs:** feature set is the cloud service's, which is not identical to the VM-series product. Regional availability follows the vendor.
- **Gotchas:** one SaaS solution per hub. It can sit beside Azure Firewall, each as the next hop for a different policy.
- **Cost model:** vendor consumption pricing through Azure Marketplace.
- **Reliability:** vendor-managed. Ask for the service's zone and scale model in your region.

### NVA VMs in a spoke or security VNet

You deploy firewall VMs in a VNet that is connected to the virtual hub. Workload VNets either peer with that security VNet and not with the hub (the "indirect spoke" model), or stay connected to the hub with hub static routes that point at the NVA.

- **Best fit:** a firewall or VM-series product that Virtual WAN does not host, a need for full control of sizing and versions, or a hub whose integrated NVA slot is used by SD-WAN.
- **Avoid when:** the team is small. This model has the operational cost of a customer-managed hub and the constraints of Virtual WAN at once.
- **Pros:** any vendor, any size, your own upgrade timing. Works with BGP peering to the hub so the NVA advertises indirect spoke prefixes dynamically.
- **Cons and trade-offs:** you build high availability (load balancer or BGP), scaling and failover. Indirect spokes lose native Virtual WAN features for those VNets. Static routes need maintenance. This is not a routing intent next hop.
- **Gotchas:** at most 8 BGP peers per hub. In a secured hub, BGP peering needs routing intent. Virtual WAN will not advertise NVA routes that are more specific than the VNet address space onwards to on-premises.
- **Cost model:** VM compute, licenses, load balancers, peering data transfer.
- **Reliability:** entirely your design. Spread instances across zones.

### NVA VMs in a customer-managed hub

Classic design: firewall VMs in the hub VNet, spokes route to them with UDRs.

| High availability pattern | How it works | Pros | Cons |
|---|---|---|---|
| Internal load balancer with high availability (HA) ports | UDRs point at a Standard Load Balancer front end that spreads all ports across the NVAs | Active-active or active-standby, fast failover, the common choice | Internet flows need SNAT for symmetry. Each traffic direction needs its own front end design |
| Azure Route Server | NVAs advertise routes by BGP, with equal-cost multipath across them | No UDR maintenance, dynamic | Route Server is not in the data path, so symmetry still needs SNAT or careful design |
| Gateway Load Balancer | Chained to a public load balancer or public IP, traffic is tunneled to the NVAs and back | Transparent, no SNAT, symmetric by design | North-south internet traffic only. Not for east-west and cannot be a UDR next hop |
| Public IP move and UDR rewrite | A script or agent moves the IP address and rewrites routes on failure | Simple appliances | Active-passive only, failover in the order of minutes |

- **Best fit:** existing NVA skills, a need for features outside the Virtual WAN partner list, IPv6, or complex routing.
- **Avoid when:** a managed option meets the requirement.
- **Cost model:** VM compute, licenses and load balancers.
- **Reliability:** depends on the pattern. Deploy across zones and add a NAT gateway for egress scale.

## Azure Firewall or third-party NGFW?

| Question | Points to Azure Firewall | Points to a third-party NGFW |
|---|---|---|
| Do you need policy by user or group identity at the network layer? | No | Yes |
| Is there a large, valued rule base and operations team on one vendor on-premises? | No, or you are willing to restate policy | Yes, and one policy model across estates matters |
| Which inspection features are mandatory? | FQDN and URL filtering, threat intelligence, IDPS, TLS inspection (Premium) | Vendor-specific application identification, sandboxing, data loss prevention or other features on your requirement list |
| Who patches and scales it? | Microsoft | You, or the vendor in the SaaS and managed application models |
| How fast must policy be automated per landing zone? | Firewall Policy is an Azure resource: infrastructure as code and Azure role-based access control | Vendor management plane and its own automation |
| Topology | Any | Virtual WAN limits you to listed vendors and one product per hub |
| Cost shape | Hourly plus per GB, no licenses | Licenses plus compute or infrastructure units |

**Microsoft's position:** Microsoft describes Azure Firewall Premium as a next-generation firewall with the capabilities required for highly sensitive and regulated environments. **Field experience:** the decision is usually made by operating model and existing investment, not by a feature gap. A hybrid split is common and valid: Azure Firewall for Azure-originated egress and east-west traffic, the existing vendor at the boundary to on-premises. Avoid running two full rule bases for the same flow.

The [firewall and inspection tree](#/tree/firewall-inspection) walks through this choice.

## Transitional pattern: inspection through on-premises firewalls

### The scenario

A Virtual WAN hub in one region connects to a data center by SD-WAN, ExpressRoute or both. On-premises routers advertise `0.0.0.0/0` and private summary routes into the hub, so traffic leaving Azure spokes goes to the data center and through the firewalls there. An Azure Firewall exists in or beside the hub but is not in the traffic path. The plan is to move inspection into Azure later, probably to a third-party NGFW.

This is a legitimate way to start: it reuses approved controls and one audit trail. It is also a design with consequences that grow with every workload added. Treat it as transitional, with an end date.

```mermaid
flowchart LR
  spoke["Azure spoke workload"] --> hub["Virtual WAN hub"]
  hub --> wan["ExpressRoute or SD-WAN"]
  wan --> onfw["On-premises firewalls"]
  onfw --> inet["Internet and Azure public endpoints"]
  onfw --> dc["Data center systems"]
  spoke --> pe["Private endpoints: stay in Azure"]
  azfw["Azure Firewall: deployed, not in path"]
```

### What works, and what the routing really does

| Flow | Path in this design | Inspected by |
|---|---|---|
| Spoke to on-premises | Hub, then WAN | On-premises firewalls. This is the natural path and stays in every target state |
| Spoke to internet | Follows the default route learned from on-premises: hub, WAN, on-premises firewall or proxy, internet | On-premises firewalls |
| Spoke to an Azure platform service public endpoint (storage, databases, Key Vault, AI services without private endpoints) | Same as internet: out through the data centre and back to Azure over the internet, or over Microsoft peering if present | On-premises firewalls |
| Spoke to a private endpoint | Stays inside Azure | Nothing, unless you add it |
| Spoke to spoke on the same hub | With default hub routing, direct through the hub router. It goes on-premises only if spokes are isolated from each other in hub route tables and on-premises advertises a covering summary | Nothing by default. Check which case you have |
| Spoke in another region | A default route is never propagated between hubs, so a second hub does not inherit the on-premises default route from the first | Depends on that hub's own connections |
| Internet to a public IP address in a spoke | Arrives directly, but the reply follows the default route to on-premises | Broken by asymmetry unless the entry point source-NATs and its own subnet keeps a direct internet route |

Two technical details matter:

- The hub passes the default route only to VNet connections that have "propagate default route" enabled, which is the default. That flag is the per-VNet switch for opting a network out.
- If the on-premises default route is withdrawn (circuit down, BGP session lost), VNets that still have default outbound access fall back to Azure's system internet route. The design fails open unless NSG outbound rules deny internet traffic.

### Consequences

**Latency and hairpin**

- Every internet-bound and public-endpoint-bound request pays the round trip between the Azure region and the data centre, plus firewall and proxy processing, in addition to the normal path. The cost is per round trip, so chatty protocols and TLS handshakes multiply it.
- Azure-to-Azure calls that use public endpoints leave the Microsoft network and come back. Throughput to storage and data services drops to what the WAN and on-premises internet links allow.
- East-west traffic that is hairpinned on-premises crosses the WAN twice.

**Bandwidth and circuit sizing**

- The circuit now carries Azure's internet egress, platform service traffic and any hairpinned east-west traffic as well as true hybrid traffic. Backups, container image pulls, package downloads and data pipelines are the usual surprises.
- On a metered ExpressRoute plan, that outbound traffic is charged. The on-premises internet links and firewalls must be sized for Azure's growth, which the data centre team may not control or forecast.
- The ExpressRoute gateway or SD-WAN appliance throughput becomes a shared ceiling for all spokes.

**Availability and disaster recovery**

- Outbound connectivity for every Azure workload now depends on a chain: circuit or internet underlay, provider, on-premises routers, firewall cluster, proxy, on-premises internet links, and the data centre's power and cooling. The workload's availability cannot be better than the product of that chain.
- A data centre outage, firewall change freeze or failed firmware upgrade becomes an Azure outage. Zone-redundant and multi-region designs in Azure do not help if every region's default route leads to the same data centre.
- Recovery time objective (RTO) cannot beat the recovery time of that chain. If the data centre's own disaster recovery (DR) plan says hours to restore firewall service, that is the floor for any Azure workload that needs outbound connectivity to function. Recovery point objective (RPO) is affected when replication or backup traffic uses the same path.
- DR tests of the data centre become production events for Azure.

**Asymmetric routing**

- Anything with a public IP address inside a forced-tunnelled subnet receives traffic directly and replies through on-premises, where a stateful firewall drops it.
- Platform control planes that call in to a resource and expect a direct reply fail the same way (see the service table below).
- Two paths (SD-WAN and ExpressRoute) to the same data centre need the same preference in both directions. Hub routing preference controls the Azure side only.

**SNAT and source IP visibility**

- Platform services see the data centre's public NAT addresses, not an Azure address. Service firewalls must allow those addresses, which widens access to everything behind that NAT. Rules based on VNet identity do not apply to that path.
- On-premises NAT pools can run out of ports under Azure-scale parallel connections to the same destination.
- Logs in Azure show the data centre as the client. Tracing a request needs both estates' logs.

> [!WARNING]
> Check the fail-open case. Ask what a VM in a spoke can reach if the on-premises default route disappears, and prove the answer with an NSG rule or a test, not with the route advertisement.

### Services that need direct outbound access

Many Azure services that deploy into your VNet must reach Microsoft control planes directly, or must reply to them directly. Behind a default route to on-premises they fail to deploy, fail to scale, or show as degraded. Each has a documented remedy. Verify the current requirement on the linked Learn page before you approve a design, because these lists change.

| Service | What goes wrong behind a default route to on-premises | Documented remedy |
|---|---|---|
| Azure Kubernetes Service | Nodes cannot reach the API server, Microsoft Container Registry or identity endpoints, so cluster creation, scaling and upgrades fail. Public load balancer services become asymmetric | Use outbound type `userDefinedRouting` and allow the required FQDNs and ports on whichever firewall is the next hop (Azure Firewall has the `AzureKubernetesService` FQDN tag; an on-premises firewall needs the list maintained by hand). Do not TLS-inspect the tunnel to the API server: Microsoft states that blocking or rewriting the Application-Layer Protocol Negotiation (ALPN) extension causes failure. A private cluster keeps API server traffic private. Network isolated clusters (outbound type `none`) remove the egress dependency |
| App Service Environment v3 | Nothing at platform level: Microsoft states you can set route tables without restriction | Only the application's own dependencies need rules |
| App Service and Functions with virtual network integration | Application outbound traffic routed into the VNet follows the default route. Platform management does not | Allow the application's dependencies (identity, Key Vault, storage, registries) on the chosen path, or use private endpoints for them |
| API Management, classic tiers injected into a VNet | Microsoft states that forced tunnelling breaks connectivity with API Management: control plane replies become asymmetric and dependencies are unreachable | Enable service endpoints on the subnet for Azure SQL, Storage, Event Hubs and Key Vault. Add a UDR for the `ApiManagement` service tag with next hop Internet. Allow the remaining dependencies on the firewall. External mode also needs routes for internet clients |
| Application Gateway v2 | A default route learned from ExpressRoute or VPN breaks management plane traffic. A UDR sending `0.0.0.0/0` to an appliance or on-premises is not supported | Disable BGP route propagation on its subnet or add a UDR for `0.0.0.0/0` with next hop Internet. Or use the private deployment (network isolated) option, which removes the internet requirement and allows the default route to be overridden |
| Azure SQL Managed Instance | Management traffic is protected by mandatory routes and rules the service adds itself. User traffic follows your default route | Leave the service-aided configuration in place. You may add `0.0.0.0/0` to an appliance or gateway. Keep Microsoft peering away from the instance's VNet |
| Azure Databricks (VNet injection) | Clusters cannot reach the control plane, artefact and log storage, or Event Hubs, so they fail to start | Add UDRs with service tags `AzureDatabricks`, `Storage` and `EventHub` and next hop Internet (the `AzureDatabricks` route is not needed with back-end Private Link) |
| Azure HDInsight | Inbound management traffic cannot pass through a firewall. Microsoft does not recommend forced tunnelling of all data transfer to on-premises | Allow management traffic by service tag with a direct return path, use custom metastores, and restrict outbound with a firewall in Azure instead |
| Azure Machine Learning compute in your VNet | Compute instances and clusters need service tags such as `AzureMachineLearning`, `BatchNodeManagement` and `Storage`. Without them, compute creation and jobs fail | Allow the documented tags and FQDNs on the next-hop firewall, or use a managed virtual network |
| Azure Machine Learning and Microsoft Foundry managed virtual networks | Not affected: the managed network's outbound traffic does not pass through your hub | Control egress with the managed network's isolation mode and outbound rules. Understand that on-premises firewalls do not see this traffic |
| Foundry Agent Service with a delegated subnet | Agents need identity and service endpoints. Microsoft says to verify that no TLS inspection happens in the firewall | Allow the documented endpoints without TLS inspection |
| Azure Virtual Desktop session hosts | Sessions disconnect or degrade when service traffic passes through proxies or TLS inspection | Add a UDR for the `WindowsVirtualDesktop` service tag with next hop Internet on session host subnets. Do not proxy or TLS-terminate this traffic |
| Windows activation through Key Management Service (KMS) | Activation must come from an Azure public IP address, so it fails through on-premises | Add UDRs with next hop Internet for the Azure KMS addresses listed in the Learn troubleshooting article |
| Azure Backup | Azure VM backup needs no outbound connectivity. Backup of SQL Server or SAP HANA inside VMs needs Azure Backup, Storage and Microsoft Entra ID | Use private endpoints for the vault, or allow the `AzureBackup`, `Storage` and `AzureActiveDirectory` service tags |
| Azure Site Recovery (Azure to Azure) | Replication traffic through an appliance or on-premises is throttled and slow. Microsoft does not recommend forced tunnelling for replication | Add a `Microsoft.Storage` service endpoint so replication stays in Azure, and allow the `AzureSiteRecovery`, `AzureActiveDirectory` and `EventHub` service tags |
| Azure Bastion | Microsoft states that a default route injected into the Bastion VNet breaks the service | Keep Bastion in a VNet whose hub connection has default route propagation disabled |
| Azure Firewall | Its own management traffic must not be forced on-premises | Management NIC with a direct internet default route on the management subnet |
| Azure Batch pools | Nodes must reach the Batch node management service | Allow outbound 443 to the `BatchNodeManagement` service tag for the region |
| Azure Container Apps | UDRs are supported only in workload profiles environments | Use a workload profiles environment and allow the documented dependencies |
| VM agents and extensions (monitoring, update, security) | Agents reach Microsoft endpoints and storage through on-premises proxies, with latency and TLS inspection problems | Allow the documented endpoints without TLS inspection, or use Private Link where the service offers it |

### What should bypass the hairpin

- **Private endpoints.** Traffic to a private endpoint has a host route inside Azure and stays on the Microsoft backbone. Moving platform service access to private endpoints removes most of the hairpin volume and most of the source IP problems. See [Private connectivity](#/private-connectivity).
- **Service endpoints** where private endpoints are not yet in place. They add more specific routes for the service, so that traffic bypasses the default route and keeps a VNet identity.
- **Microsoft-documented direct routes.** A UDR with a service tag as the destination and next hop Internet keeps that traffic on the Microsoft network. Use it only for the cases Microsoft documents (the table above), on the specific subnets that need it.
- **Platform subnets** that Microsoft says must keep direct internet routes: Application Gateway v2, Azure Firewall management, Bastion.

> [!TRADEOFF]
> Every bypass route is traffic the on-premises firewall no longer sees. Pair each service tag route with an NSG outbound rule limited to the same service tag, record it as an approved exception, and review the list. A short, documented exception list is safer than a default route that silently breaks platform services.

### Latency-sensitive and streaming workloads

Generative AI workloads show the cost of this pattern first:

- A model call from a spoke to a public model endpoint travels to the data centre and back before it reaches the service. Time to first token grows by at least two WAN round trips plus proxy time, on every call, and agent workflows make many calls per user request.
- Streaming responses (server-sent events) and long-lived connections are sensitive to proxies. **Field experience:** inspecting proxies often buffer streamed responses, so tokens arrive in bursts or all at once, and idle timeouts cut long generations. Real-time audio and WebSocket traffic are frequently blocked outright.
- Retrieval pipelines pull large volumes from storage and search services. Through a hairpin, ingestion throughput is bounded by the WAN.

Use private endpoints for model, search and storage services so these calls never take the default route, and keep TLS inspection off those flows. See [AI architecture](#/ai-architecture). The same reasoning applies to media, telemetry ingestion, large data movement and anything with a tight latency budget.

### What to ask of every workload

Until inspection moves into Azure, each workload landing in this network should answer:

1. Which outbound destinations does it need (FQDNs, service tags, ports), and which of those are Azure platform services?
2. Which platform services can use private endpoints now? What blocks the rest?
3. Does it deploy any service from the table above? Which documented exception does it need?
4. Does it expose anything to the internet, and how does the reply path avoid the default route?
5. What latency does it tolerate per call, and how many outbound calls does one user transaction make?
6. How much outbound data per day (backups, replication, image pulls, data loads)?
7. What is its RTO, and does it still function if the data centre or the WAN is down? If not, is that accepted in writing by the business owner?
8. Does it use streaming, WebSockets, UDP or long-lived connections?
9. Does any dependency reject TLS inspection?

### A staged migration path

The aim is to move Azure-originated flows to inspection in Azure, while on-premises firewalls keep inspecting traffic that is bound for on-premises.

**Stage 0: measure.** Turn on virtual network flow logs and traffic analytics. Record circuit utilisation, top talkers, and the list of bypass routes already in place. Export the hub routing configuration.

**Stage 1: shrink the hairpin without changing inspection.** Move platform service access to private endpoints. Add the documented direct routes for services that need them. Fix DNS so private endpoint names resolve in Azure. This alone removes much of the load and risk, and nothing about the security model changes.

**Stage 2: use the Azure Firewall that already exists for selected flows.** Two candidates:

- **Azure-originated internet egress.** Configure a routing intent internet traffic policy with Azure Firewall as the next hop. The firewall's default route is preferred over the default route learned from on-premises, so spokes break out in Azure, and private traffic keeps its current path. Requirements: FQDN and URL rules ready before cutover, enough public IP addresses for SNAT, and no more specific internet routes (such as `0.0.0.0/1` and `128.0.0.0/1`) advertised from on-premises, because those would win. If the firewall sits in a spoke VNet beside the hub and not in the hub, the equivalent is a static default route in the hub route table that points at the firewall's VNet connection.
- **East-west inspection, keeping on-premises internet breakout.** Configure a private traffic policy and add `0.0.0.0/0` as an additional private prefix (forced tunnel mode, generally available for Azure Firewall since November 2025). The firewall inspects spoke-to-spoke and spoke-to-on-premises traffic, then forwards internet-bound traffic to the default route learned from on-premises. Limits: destination NAT is not supported, on-premises must not advertise anything more specific than `0.0.0.0/0`, the connection that advertises the default route must have default route propagation turned off, and if that route is withdrawn a firewall with a public IP address breaks out directly while one without it drops the traffic.

**Stage 3: the target state.** Routing intent with both policies, next hop Azure Firewall Premium, an integrated NGFW NVA or a SaaS firewall in the hub. Internet traffic breaks out in Azure. On-premises stops advertising `0.0.0.0/0` to Azure. On-premises firewalls continue to inspect what enters the data centre.

```mermaid
flowchart LR
  spoke["Azure spoke workload"] --> fw["Firewall in the hub (routing intent)"]
  fw --> inet["Internet: breaks out in Azure"]
  fw --> other["Other spokes and regions"]
  fw --> wan["ExpressRoute or SD-WAN"]
  wan --> onfw["On-premises firewalls"]
  onfw --> dc["Data center systems"]
  spoke --> pe["Private endpoints: stay in Azure"]
```

**Routing intent caveats for this migration**

- **It is per hub, not per VNet.** A policy applies to every connection on the hub. Pilot in a separate hub or a non-production Virtual WAN, or accept a single cutover with rules prepared from flow logs.
- **No custom route tables.** If spoke isolation is built with custom route tables today, routing intent replaces that design. Removing routing intent does not restore the old configuration.
- **The private policy includes on-premises-bound traffic.** You cannot exempt it. Traffic to the data center passes the Azure firewall and then the on-premises firewall. Decide which one enforces the detailed policy for that traffic and make the other permissive for it, or you will maintain two rule bases and troubleshoot both.
- **SD-WAN in the hub limits the firewall choice.** A hub with an integrated SD-WAN connectivity NVA cannot also hold a separate third-party firewall NVA or SaaS firewall. The options are Azure Firewall (which can coexist), a dual-role appliance from a vendor that offers one, moving the SD-WAN appliance to a spoke with BGP peering, a second hub, or firewall VMs in a spoke.
- **ExpressRoute specifics.** Routing intent changes which prefixes the hub advertises to on-premises: read the prefix advertisement section of the routing intent page before cutover. Inspected ExpressRoute-to-ExpressRoute transit needs a support request and cannot be combined with Global Reach. Once it is enabled, the hub also advertises the RFC 1918 aggregate ranges to ExpressRoute, so on-premises can no longer advertise those exact aggregates and must advertise more specific prefixes. That matters in this scenario, because on-premises is advertising summaries today.
- **Private endpoints.** Enable network policies for route tables on private endpoint subnets, or traffic from on-premises to private endpoints bypasses the hub firewall in one direction and is dropped.
- **Source addresses.** Azure Firewall does not source-NAT traffic to private ranges by default, so on-premises rules that match Azure source addresses keep working. Check the private range setting if you use public address space internally, and remember that forced tunnel mode changes what source address on-premises sees.
- **Shared services.** DNS, identity and Bastion traffic now crosses the firewall. Write those rules first. Keep default route propagation off for the Bastion VNet.
- **Capacity.** Prescale the firewall for cutover and size the hub address space for it (a /22 or larger hub for Azure Firewall at full scale).
- **Multiple hubs.** Inter-hub inspection needs routing intent on every hub. Additional private prefixes are configured per hub.

**Avoiding double inspection and asymmetry**

- One flow, one owner: for each flow class (Azure to internet, Azure to Azure, Azure to on-premises, on-premises to Azure) name the firewall that holds the policy.
- Change route advertisements and firewall policy in the same change window, and withdraw the on-premises default route only after Azure breakout is proven.
- Keep both directions on the same path. After every stage, check effective routes on a spoke network interface and on the on-premises side, and run a connection test through each stateful device.
- Do not source-NAT to hide an asymmetry. Fix the route.

## DDoS protection

Azure offers three levels of distributed denial of service (DDoS) protection.

| Tier | Scope | Includes | Use when |
|---|---|---|---|
| Infrastructure protection | All Azure public endpoints, free | Platform-level protection with no tuning, telemetry or guarantees for your resources | Never rely on it alone for production public endpoints |
| DDoS IP Protection | Per protected public IP address | Adaptive tuning, metrics and alerts | A few public IP addresses |
| DDoS Network Protection | A plan linked to VNets, covering up to 100 public IP addresses across subscriptions in a tenant before overage | Everything in IP Protection plus rapid response support, cost protection and a WAF discount | Many public IP addresses or a need for the support and cost guarantees |

DDoS Protection covers public IP addresses in VNets. It does not cover Virtual WAN hubs in general: coverage for a secured hub depends on customer-provided public IP addresses (preview). Services such as Azure Front Door have their own platform protection. Pair DDoS Protection with a WAF for application-layer attacks.

## Azure Bastion

| SKU | Model | Notable capabilities |
|---|---|---|
| Developer | Free, shared infrastructure, one VM connection at a time, no VNet peering support | Development and test only |
| Basic | Dedicated, two fixed instances | Portal-based RDP and SSH |
| Standard | Dedicated, 2 to 50 instances | Native client, IP-based connection, shareable links, custom ports |
| Premium | Standard plus | Session recording, private-only deployment (no public IP address) |

Bastion needs `AzureBastionSubnet` (/26 or larger), cannot be deployed in a Virtual WAN hub, and breaks if a default route is injected into its VNet. With Virtual WAN, place it in a spoke and use IP-based connection (Standard or Premium) to reach VMs in other spokes.

## Network Watcher tools

| Question | Tool |
|---|---|
| Is this flow allowed by NSGs and admin rules? | IP flow verify, NSG diagnostics, effective security rules |
| Where does this packet go next? | Next hop, effective routes on the network interface |
| Can A reach B, and where does it stop? | Connection troubleshoot (one-off), Connection monitor (continuous) |
| Who talks to whom? | Virtual network flow logs with traffic analytics |
| What is on the wire? | Packet capture |
| Why is the tunnel down? | VPN troubleshoot |
| What does the network look like? | Topology |

Ask for Connection monitor tests on every critical hybrid and egress path. They are the cheapest early warning for the dependency chains described above.

## Zero Trust networking

Microsoft's Zero Trust guidance for networks reduces to a few design positions:

- Segment by workload and identity, not by a trusted internal network. Assume a breached spoke and limit what it can reach.
- Encrypt traffic in transit everywhere, including inside the private network.
- Prefer identity-aware access for users and administrators (Bastion, private access brokers) over broad network VPN access.
- Inspect and log at boundaries, and use the logs for detection.
- Retire legacy controls instead of layering new ones on top.

Network controls are one layer. See [Security](#/security) and [Identity](#/identity) for the others.

## Common mistakes

- **Azure Firewall deployed but not in any path**, and reported as a control in the security design.
- **Forced tunneling to on-premises with no exception list**, discovered when AKS, API Management or Application Gateway fail to deploy.
- **No NSG outbound deny behind a routing-based egress control**, so the design fails open when a route is withdrawn.
- **Standard SKU chosen where the requirement says TLS inspection or IDPS.**
- **TLS inspection applied to everything**, breaking services that pin certificates or forbid inspection.
- **Firewall as the only segmentation**, with flat NSGs. One permissive firewall rule then opens everything.
- **Two third-party products planned for one virtual hub**, or an SD-WAN NVA and a firewall NVA in the same hub.
- **SNAT port exhaustion** on a firewall with one public IP address in front of a busy AKS or batch estate.
- **Private endpoint subnets without network policies**, giving asymmetric flows through the firewall.
- **Web applications published by firewall destination NAT** without a WAF.
- **NSG flow logs in new designs.** They can no longer be created.

> [!REVIEW]
> - For each flow class (to internet, to Azure platform services, spoke to spoke, to and from on-premises, inbound from internet): which device inspects it, and where is that device?
> - If inspection is on-premises: what is the added latency, what is the circuit headroom, and what happens to Azure workloads when the data center or WAN is unavailable? Is the workload's RTO compatible with that chain?
> - Which services in the design need direct routes or exemptions from TLS inspection, and are those exceptions documented and limited by NSGs?
> - What happens to egress if the default route is withdrawn? Show the NSG rule.
> - Which Azure Firewall SKU, and which requirement justifies it? If a third-party NGFW: which deployment model, who patches it, and how does it scale and fail over?
> - With routing intent: which policies, how are private endpoints, non-RFC 1918 ranges and shared services handled, and is any flow inspected twice?
> - How many SNAT ports are available, and what is peak concurrent outbound connection count?
> - Are virtual network flow logs on, and who looks at them?
> - Is there an end date and a staged plan for any transitional inspection path?

{{tree:firewall-inspection}}

{{tree:egress-design}}

Related: [network topology](#/network-topology), [hybrid connectivity](#/hybrid-connectivity), [edge protection tree](#/tree/edge-protection) and [all decision trees](#/trees).

## Sources

- [Network security groups overview](https://learn.microsoft.com/en-us/azure/virtual-network/network-security-groups-overview)
- [Application security groups](https://learn.microsoft.com/en-us/azure/virtual-network/application-security-groups)
- [Security admin rules in Azure Virtual Network Manager](https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-security-admins)
- [Virtual network flow logs](https://learn.microsoft.com/en-us/azure/network-watcher/vnet-flow-logs-overview)
- [Migrate from NSG flow logs to virtual network flow logs](https://learn.microsoft.com/en-us/azure/network-watcher/nsg-flow-logs-migrate)
- [What is Azure Network Watcher?](https://learn.microsoft.com/en-us/azure/network-watcher/network-watcher-overview)
- [Azure Firewall features by SKU](https://learn.microsoft.com/en-us/azure/firewall/features-by-sku)
- [Choose the right Azure Firewall SKU](https://learn.microsoft.com/en-us/azure/firewall/choose-firewall-sku)
- [Azure Firewall Premium features](https://learn.microsoft.com/en-us/azure/firewall/premium-features)
- [Azure Firewall performance](https://learn.microsoft.com/en-us/azure/firewall/firewall-performance)
- [Azure Firewall forced tunneling](https://learn.microsoft.com/en-us/azure/firewall/forced-tunneling)
- [Azure Firewall Management NIC](https://learn.microsoft.com/en-us/azure/firewall/management-nic)
- [Azure Firewall SNAT private IP address ranges](https://learn.microsoft.com/en-us/azure/firewall/snat-private-range)
- [Scale SNAT ports with Azure NAT Gateway](https://learn.microsoft.com/en-us/azure/firewall/integrate-with-nat-gateway)
- [Azure Firewall prescaling](https://learn.microsoft.com/en-us/azure/firewall/prescaling)
- [Azure Firewall explicit proxy](https://learn.microsoft.com/en-us/azure/firewall/explicit-proxy)
- [Azure Firewall draft and deployment](https://learn.microsoft.com/en-us/azure/firewall/draft-deploy)
- [Change the Azure Firewall SKU](https://learn.microsoft.com/en-us/azure/firewall/change-sku)
- [Azure Firewall preview features](https://learn.microsoft.com/en-us/azure/firewall/firewall-preview)
- [Azure Firewall integration in Security Copilot](https://learn.microsoft.com/en-us/azure/firewall/firewall-copilot)
- [Azure Firewall Manager policy overview](https://learn.microsoft.com/en-us/azure/firewall-manager/policy-overview)
- [Secured virtual hubs and hub virtual networks compared](https://learn.microsoft.com/en-us/azure/firewall-manager/vhubs-and-vnets)
- [Security partner providers](https://learn.microsoft.com/en-us/azure/firewall-manager/trusted-security-partners)
- [About NVAs in a Virtual WAN hub](https://learn.microsoft.com/en-us/azure/virtual-wan/about-nva-hub)
- [Third-party integrations with Virtual WAN hub](https://learn.microsoft.com/en-us/azure/virtual-wan/third-party-integrations)
- [Configure Palo Alto Networks Cloud NGFW in Virtual WAN](https://learn.microsoft.com/en-us/azure/virtual-wan/how-to-palo-alto-cloud-ngfw)
- [What is Cloud NGFW by Palo Alto Networks, an Azure Native ISV Service?](https://learn.microsoft.com/en-us/azure/partner-solutions/palo-alto/overview)
- [Routing intent and routing policies](https://learn.microsoft.com/en-us/azure/virtual-wan/how-to-routing-policies)
- [Internet access options and forced tunneling in Virtual WAN](https://learn.microsoft.com/en-us/azure/virtual-wan/about-internet-routing)
- [Virtual WAN indirect spoke architecture](https://learn.microsoft.com/en-us/azure/virtual-wan/indirect-spoke-architecture)
- [BGP peering with a virtual hub](https://learn.microsoft.com/en-us/azure/virtual-wan/scenario-bgp-peering-hub)
- [Deploy highly available NVAs](https://learn.microsoft.com/en-us/azure/architecture/networking/guide/network-virtual-appliance-high-availability)
- [Gateway Load Balancer](https://learn.microsoft.com/en-us/azure/load-balancer/gateway-overview)
- [Virtual network traffic routing](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-udr-overview)
- [ExpressRoute routing requirements](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-routing)
- [Manage network policies for private endpoints](https://learn.microsoft.com/en-us/azure/private-link/disable-private-endpoint-network-policy)
- [Customize cluster egress with outbound types in AKS](https://learn.microsoft.com/en-us/azure/aks/egress-outboundtype)
- [Outbound network and FQDN rules for AKS clusters](https://learn.microsoft.com/en-us/azure/aks/outbound-rules-control-egress)
- [App Service Environment networking](https://learn.microsoft.com/en-us/azure/app-service/environment/networking)
- [App Service virtual network integration](https://learn.microsoft.com/en-us/azure/app-service/overview-vnet-integration)
- [Deploy API Management in a virtual network: internal mode](https://learn.microsoft.com/en-us/azure/api-management/api-management-using-with-internal-vnet)
- [Application Gateway infrastructure configuration](https://learn.microsoft.com/en-us/azure/application-gateway/configuration-infrastructure)
- [Private Application Gateway deployment](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-private-deployment)
- [SQL Managed Instance connectivity architecture](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/connectivity-architecture-overview)
- [User-defined route settings for Azure Databricks](https://learn.microsoft.com/en-us/azure/databricks/security/network/classic/udr)
- [Control network traffic in Azure HDInsight](https://learn.microsoft.com/en-us/azure/hdinsight/control-network-traffic)
- [Configure inbound and outbound network traffic for Azure Machine Learning](https://learn.microsoft.com/en-us/azure/machine-learning/how-to-access-azureml-behind-firewall)
- [Workspace managed virtual network isolation](https://learn.microsoft.com/en-us/azure/machine-learning/how-to-managed-network)
- [Use Azure Firewall to protect Azure Virtual Desktop](https://learn.microsoft.com/en-us/azure/firewall/protect-azure-virtual-desktop)
- [Proxy server guidelines for Azure Virtual Desktop](https://learn.microsoft.com/en-us/azure/virtual-desktop/proxy-server-support)
- [Windows activation fails in forced tunneling scenario](https://learn.microsoft.com/en-us/troubleshoot/azure/virtual-machines/windows/custom-routes-enable-kms-activation)
- [Back up SQL Server databases in Azure VMs](https://learn.microsoft.com/en-us/azure/backup/backup-sql-server-database-azure-vms)
- [About networking in Azure VM disaster recovery](https://learn.microsoft.com/en-us/azure/site-recovery/azure-to-azure-about-networking)
- [Azure Bastion FAQ](https://learn.microsoft.com/en-us/azure/bastion/bastion-faq)
- [Azure Bastion SKU comparison](https://learn.microsoft.com/en-us/azure/bastion/bastion-sku-comparison)
- [Azure Batch pools in a virtual network](https://learn.microsoft.com/en-us/azure/batch/batch-virtual-network)
- [User-defined routes in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/user-defined-routes)
- [Azure DDoS Protection tier comparison](https://learn.microsoft.com/en-us/azure/ddos-protection/ddos-protection-sku-comparison)
- [Secure networks with Zero Trust](https://learn.microsoft.com/en-us/security/zero-trust/deploy/networks)
