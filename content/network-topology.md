# Network topology

Use this page to choose between Azure Virtual WAN and a customer-managed hub-spoke network, to decide how many hubs you need, and to check that a spoke (workload) network is designed to fit the platform it lands in. It also covers what cannot live inside a Virtual WAN hub and how that changes a design.

## Decide in this order

1. **Is a hub needed at all?** A single isolated workload with no hybrid connectivity and no central inspection can live in one virtual network (VNet).
2. **Who operates the hub?** Microsoft (Virtual WAN) or you (a hub VNet you build from peering, gateways, route tables and Azure Route Server).
3. **How many hubs, in which regions?** One hub per region that hosts production workloads is the baseline. A hub is a regional resource and a regional failure domain.
4. **Where does inspection sit?** In the hub, in a spoke, or on-premises. See [Network security](#/network-security).
5. **How do spokes get created and governed?** Subscription vending, IP address management and policy. See [Governance and landing zones](#/governance-landing-zones).

## At a glance

| Option | Best fit | Transit between spokes and to on-premises | Who runs the routing | Key limits and catches |
|---|---|---|---|---|
| Single VNet | One workload, no shared hybrid connectivity, no central firewall | None needed | Workload team | Does not scale to many teams; every new VNet later needs a hub retrofit |
| Customer-managed hub-spoke | One or a few regions, full control of routing and appliances, shared services in the hub | Built by you: peering, gateway transit, user-defined routes (UDRs), Route Server | Platform team | More design and operations work; a VPN gateway tops out at 100 site-to-site tunnels and 10 Gbps aggregate |
| Virtual WAN (Standard) | Many branches, software-defined wide area network (SD-WAN) integration, several regions, any-to-any transit, small network team | Built in: VNet, VPN, ExpressRoute, user VPN and hub-to-hub | Microsoft runs the hub router; you set route tables or routing intent | Hub accepts only Microsoft-managed resources and selected partner appliances; no IPv6; fewer knobs |
| Azure Virtual Network Manager (AVNM) mesh | Groups of VNets that need direct, low-latency connectivity to each other without a hop through a hub | Direct between group members, not transitive beyond the group | Platform team through AVNM configurations | No central inspection on the mesh path; group size limits; often combined with a hub for hybrid and egress |

## The options

### Single virtual network

- **Best fit:** a proof of concept, a small internet-facing application, or an isolated workload that reaches Azure platform services through private endpoints and has no on-premises dependency.
- **Avoid when:** more than one team or environment needs the same connectivity, inspection or Domain Name System (DNS) services. Retrofitting a hub means re-addressing or re-peering under pressure.
- **Pros:** nothing to operate centrally, lowest cost, fastest to deliver.
- **Cons and trade-offs:** each such network repeats gateways, firewalls and DNS, or goes without them. Segmentation relies on subnets and network security groups (NSGs) only.
- **Gotchas:** new virtual networks created with API versions released after March 31, 2026 default to private subnets, so outbound internet access must be designed even here (see the spoke design section below).
- **Cost model:** only what the workload deploys (for example a NAT gateway and private endpoints).
- **Reliability:** no shared hub to fail, and no shared hub to help. Zone and region design is entirely the workload's.

### Customer-managed hub-spoke

A hub VNet that you own holds gateways, a firewall or network virtual appliances (NVAs), and optionally shared services. Spokes connect by virtual network peering.

- **Best fit:** one or several regions without a need for a full mesh, fewer than 30 IPsec site-to-site tunnels per region, and a need for full control of routing policy. These are the Cloud Adoption Framework (CAF) criteria for the traditional topology.
- **Best fit:** designs that need something Virtual WAN does not allow in its hub: IPv6, a firewall product that is not integrated with Virtual WAN, NAT gateway on the firewall subnet, custom appliance sizing or network interface layout, or shared services placed in the hub itself.
- **Avoid when:** you connect many branches, need transit between ExpressRoute and VPN across several regions, or have no team to own route tables. CAF recommends Virtual WAN when more than two regions need transit between them.
- **Pros:** complete control and visibility: every route is yours. Any NVA, any high availability pattern. Shared services, Azure Bastion and DNS Private Resolver can sit in the hub. Cost is only the components you deploy.
- **Cons and trade-offs:** peering is not transitive, so spoke-to-spoke and on-premises transit depends on UDRs you maintain. Transit between ExpressRoute and VPN needs Azure Route Server. Multi-region routing between hubs is manual.
- **Gotchas:** NSGs and a `0.0.0.0/0` UDR on `GatewaySubnet` are not supported. The number of prefixes advertised from Azure to on-premises over ExpressRoute private peering is capped at 1,000, and every spoke address space counts. Peerings per VNet are limited (see the networking limits page).
- **Cost model:** gateway and firewall hourly charges, peering data transfer in both directions, and your own operations effort.
- **Reliability:** as good as you build it. Use zone-redundant gateway SKUs and a zone-redundant firewall. Deploy at least one hub per region and connect only spokes from the same region to it, which is the bulkhead Microsoft's hub-spoke reference architecture describes.

### Virtual WAN

A Microsoft-managed hub (the virtual hub) in each region, with built-in routing between everything connected to it.

- **Best fit:** global connectivity between VNets and multiple on-premises locations across regions, large-scale branch connectivity or SD-WAN integration (CAF uses more than 30 branch sites as the indicator), and transitive routing between VPN and ExpressRoute.
- **Avoid when:** you need IPv6, more than one third-party appliance type in a hub, an appliance that is not on the Virtual WAN partner list, or custom resources in the hub. Also avoid when the team needs packet-level control of every route.
- **Pros:** any-to-any transit without UDR design. Hubs in a Standard Virtual WAN are fully meshed automatically over the Microsoft backbone. Very large site-to-site scale. Routing intent gives a declarative way to send traffic through a firewall.
- **Cons and trade-offs:** the hub is a black box you cannot log in to or deploy into. Fewer routing controls than a hub VNet, several all-or-nothing behaviors with routing intent, and some features that exist for hub VNets do not exist for virtual hubs (NAT gateway for firewall egress, IPv6).
- **Gotchas:** hub address space cannot be changed after creation. A VNet can connect to only one hub. Spoke VNets attached to a hub cannot contain their own virtual network gateway or Route Server.
- **Cost model:** hub deployment hours, gateway scale units, connection units, data processed by the hub router, routing infrastructure units above the included minimum, inter-hub data transfer, plus any firewall or NVA.
- **Reliability:** gateways and other hub services are deployed across availability zones automatically in regions that have them (confirm zone redundancy for Azure Firewall in the hub separately), but a hub is still regional. Microsoft publishes a platform service level agreement (SLA) and tells you to calculate each component (gateways, firewall) separately.

### AVNM mesh (direct connectivity)

AVNM is a management service, not a data-plane product. One of its connectivity configurations creates a mesh: a "connected group" in which every member VNet can reach every other member directly, within a region or globally.

- **Best fit:** groups of spokes that talk to each other heavily and where a firewall hop adds latency or cost without adding value, for example tiers of one application split across VNets, or data platforms.
- **Avoid when:** policy requires inspection of east-west traffic between those VNets. Mesh traffic does not pass through the hub.
- **Pros:** no per-pair peering to manage, dynamic membership through Azure Policy, and it can be combined with a hub-and-spoke configuration so spokes use the hub for hybrid and internet paths and each other directly.
- **Cons and trade-offs:** connectivity is not transitive beyond the group. Segmentation then depends on NSGs and AVNM security admin rules rather than a firewall.
- **Gotchas:** a connected group has a default size limit of 250 VNets, a VNet can belong to up to two connected groups, and there is a cap on private endpoints per connected group (see the AVNM limitations page). Configurations do nothing until they are deployed to each region.
- **Cost model:** AVNM is billed per managed virtual network. The older subscription-based pricing retires on February 6, 2028.
- **Reliability:** an AVNM instance is a single-region, zone-redundant resource. Configurations that are already deployed keep applying if its home region is unavailable, but you cannot change them until it returns.

## Virtual WAN in depth

### Basic or Standard

| | Basic | Standard |
|---|---|---|
| Connectivity | Site-to-site VPN only | Site-to-site VPN, point-to-site (user) VPN, ExpressRoute |
| Transit | None between hubs or VNets | Hub-to-hub and VNet-to-VNet transit through the hub router |
| Azure Firewall and NVAs in the hub | No | Yes |
| Typical use | A small proof of concept | Everything else |

You can upgrade Basic to Standard but not go back. Treat Standard as the only production choice.

### What a virtual hub contains

- **Hub router:** the routing service that exchanges routes between every connection using Border Gateway Protocol (BGP). It exists in every Standard hub.
- **Gateways, each optional:** a site-to-site VPN gateway, an ExpressRoute gateway and a point-to-site VPN gateway, each sized in scale units.
- **Security and connectivity providers, optional:** Azure Firewall (which makes it a secured virtual hub), one integrated NVA, or one software as a service (SaaS) firewall.
- **Connections:** VNet connections, VPN site connections, ExpressRoute circuit connections and BGP peerings to NVAs in spokes.
- **Route tables:** Default, None and any custom tables, or routing intent in place of custom tables.

All Virtual WAN resources belong in the connectivity subscription. One or more hubs per region are allowed, and hubs in different Virtual WAN resources do not communicate with each other.

### Hub sizing and capacity

- **Address space:** minimum /24. Microsoft recommends /23 or larger, and at least /22 when Azure Firewall is in the hub so the firewall can reach maximum scale. The number of addresses available to an NVA also depends on hub size. The address space cannot be changed later, so allocate generously.
- **Routing infrastructure units:** a hub starts with 2 units, which support 3 Gbps of router throughput and 2,000 virtual machines (VMs) across connected VNets. Each additional unit adds 1 Gbps and 1,000 VMs, up to 50 units. The hub can autoscale, but scale-out is not instant, so set a minimum that covers known peaks.
- **Route count:** a hub accepts at most 10,000 routes from connected resources.
- **Gateways:** VPN and ExpressRoute gateways in a hub scale to 20 Gbps aggregate each. A hub supports up to 1,000 VPN connections and 8 ExpressRoute circuit connections.
- **VNet connections:** without routing intent, 500 minus the number of hubs in the Virtual WAN. With a routing intent private traffic policy, the limit changes to 600 address spaces across directly connected VNets per hub, which is not adjustable. Plan a second hub before you reach it.

### Hub routing

Every connection has two settings: the one route table it is **associated** with (where it looks up routes) and the route tables it **propagates** to (where its own routes are published). Labels group route tables so that a connection can propagate to many tables at once.

- All branch connections (VPN, ExpressRoute, user VPN) must associate with the Default route table and propagate to the same set of tables.
- **Static routes** can be added to a route table or to a VNet connection, for example to send traffic to an NVA in a spoke by its IP address.
- The **None** route table drops routes: propagating to None is how you isolate connections.
- A default route (`0.0.0.0/0`) never propagates between hubs. The hub does not originate a default route by itself: it passes on one it learned, from a firewall in the hub or from a connected site that advertises it.
- "Propagate default route" is on by default for VNet connections and off for VPN and ExpressRoute connections. Turn it off on any VNet that must not follow the hub's default route.
- Virtual WAN cannot program a route that is equal to or more specific than a VNet's own address space, so it cannot pull traffic between subnets of one VNet through a hub firewall.
- **Hub routing preference** decides which path wins when the same prefix is learned over ExpressRoute, VPN and an SD-WAN NVA. The default prefers ExpressRoute.
- **Route maps** (generally available since April 2025) let you summarize, filter and modify routes on VPN, ExpressRoute and VNet connections.

Custom route tables support isolation designs (for example, "spokes cannot reach each other, all can reach shared services"). They are powerful and easy to get wrong. If the goal is "send everything through a firewall", use routing intent instead.

### Routing intent and routing policies

Routing intent replaces hand-built route tables with two declarative policies per hub:

- **Internet traffic policy:** send internet-bound traffic from VNets and branches to one next hop.
- **Private traffic policy:** send all private traffic (VNet to VNet, branch to VNet, hub to hub) to one next hop.

Allowed next hops are Azure Firewall, an integrated next-generation firewall (NGFW) NVA in the hub, or a SaaS security solution in the hub. Each policy has exactly one next hop, and the two policies can point at different solutions (for example Azure Firewall for private traffic and a SaaS firewall for internet traffic).

What to know before a design depends on it:

- **Prerequisites:** no custom route tables and no static routes in the Default route table that point at VNet connections. Routing intent takes over associations and propagations for every connection. Removing it later does not restore the previous configuration, so export the routing configuration first.
- **Inter-hub inspection:** routing intent is the only supported way to inspect traffic between hubs, and it must be configured on every hub.
- **Private address scope:** the private policy covers the RFC 1918 private address ranges by default. Add any non-RFC 1918 ranges you use as additional private prefixes, on every hub.
- **Internet modes:** direct access (the firewall breaks out to the internet in Azure) or forced tunnel (the firewall inspects and then forwards to a default route learned from on-premises or an NVA). Forced tunnel mode has its own restrictions, covered in [Network security](#/network-security).
- **ExpressRoute to ExpressRoute transit** through the hub firewall needs a support request and is not compatible with ExpressRoute Global Reach.
- **Private endpoints:** traffic from on-premises to a private endpoint bypasses the hub firewall on the way in unless network policies for route tables are enabled on the private endpoint subnet. Without that the flow is asymmetric and a stateful firewall drops it.
- **Internet inbound** is not a routing intent traffic class. Publish applications with destination NAT on the hub firewall or, better, with Application Gateway or Azure Front Door in front of the workload. See [Load balancing](#/load-balancing).
- **Availability:** routing intent is not available in Azure operated by 21Vianet.

> [!WARNING]
> Turning on a private traffic policy changes every flow in the hub at once: spoke to spoke, spoke to on-premises and hub to hub. There is no per-VNet opt-in. Test in a separate hub or a non-production Virtual WAN first, and have firewall rules that allow existing flows ready before you enable it.

### Secured virtual hub

A secured virtual hub is a hub with Azure Firewall deployed in it and managed through Azure Firewall Manager. Points that differ from a firewall in a hub VNet:

- Each hub needs its own firewall. Share the Firewall Policy, not the firewall.
- The firewall cannot use a NAT gateway for outbound scale. Add public IP addresses to the firewall for source network address translation (SNAT) ports. The outbound IP used for a flow is chosen by the platform.
- Azure DDoS Protection coverage for a secured hub depends on using customer-provided public IP addresses, a capability Microsoft still lists as preview. Check the Firewall Manager comparison before relying on it.
- Long-lived TCP connections through the firewall can drop during scale-in or maintenance. Applications must retry.

### NVAs and SaaS in the hub

- **Integrated NVAs** are deployed from Azure Marketplace as managed applications into the hub. Categories are SD-WAN connectivity, NGFW, and dual-role (both). A hub holds one integrated NVA.
- **SaaS firewalls** (Palo Alto Networks Cloud NGFW) are deployed as a SaaS solution in the hub and used as a routing intent next hop. A hub holds one SaaS solution.
- **Coexistence:** Azure Firewall can sit beside one NGFW NVA or one SaaS solution in the same hub, each as the next hop of a different policy. Two different third-party products in one hub are not supported. An SD-WAN connectivity NVA and a separate firewall NVA or SaaS solution in the same hub are also not supported: use different hubs, or put the SD-WAN appliance in a spoke and peer it with the hub over BGP.

The vendor list and the deployment models are compared in [Network security](#/network-security).

### BGP peering with the hub

The hub router can peer over BGP with an NVA in a directly connected spoke VNet. Use it for an SD-WAN or firewall appliance that Virtual WAN does not host in the hub.

- Up to 8 BGP peers per hub, 16-bit autonomous system numbers only.
- The NVA must peer with both hub router IP addresses.
- It cannot peer with on-premises devices or with Azure Route Server.
- In a secured hub, BGP peering is supported only when routing intent is configured.
- Routes from the NVA that are more specific than the VNet address space are not advertised onwards to on-premises.

### What cannot go in a virtual hub

The hub accepts only Microsoft-managed resources and the partner appliances above. Everything else that a traditional hub VNet often holds must go in a spoke, usually called a shared services or hub extension VNet:

| Resource | Where it goes with Virtual WAN | Design consequence |
|---|---|---|
| Azure DNS Private Resolver or custom DNS servers | Shared services spoke | Spokes and the hub firewall's DNS proxy point at it. See [DNS](#/dns) |
| Azure Bastion | Shared services spoke or each workload spoke | Use a SKU with IP-based connection to reach VMs in other spokes. Disable default route propagation on the Bastion VNet connection |
| Domain controllers, jump hosts, management tools | Identity or shared services spoke | Traffic to them crosses the hub, and the hub firewall when routing intent is on |
| Application Gateway, reverse proxies | The workload's own spoke | Microsoft recommends this for hub VNets too |
| An NVA that is not a Virtual WAN partner | A spoke, reached by BGP peering or static routes | You own its high availability and scaling |
| Azure Route Server, your own VPN or ExpressRoute gateway | Not allowed in a VNet that is connected to a hub | A VNet that needs these stays outside the Virtual WAN |
| NAT gateway for firewall egress | Not available | Scale SNAT with firewall public IP addresses |

> [!TRADEOFF]
> The shared services spoke is an extra hop and, with routing intent, an inspected hop. DNS queries, authentication traffic and Bastion sessions all cross the hub firewall. Size the firewall and write the rules for that traffic before migration, or name resolution becomes the first outage.

## Customer-managed hub-spoke building blocks

### Peering and gateway transit

- **Peering** connects two VNets over the Microsoft backbone, in the same region or across regions (global peering). It is not transitive: spoke A cannot reach spoke B through the hub unless something in the hub routes the traffic.
- **Gateway transit:** the hub side enables "allow gateway transit" and the spoke side enables "use remote gateways", so spokes share the hub's VPN or ExpressRoute gateway. Enable "allow forwarded traffic" for traffic that arrives through an NVA.
- **Address changes:** a peered VNet's address space can be resized without downtime, followed by a sync on each peering.
- **Subnet peering** lets you peer only selected subnets, which helps when address ranges overlap or only part of a VNet should be routable.

### User-defined routes

- A UDR for `0.0.0.0/0` to the firewall on each spoke subnet forces egress and, combined with disabling gateway route propagation, on-premises traffic through the hub firewall.
- A route table on `GatewaySubnet` with spoke prefixes pointing at the firewall makes return traffic symmetric.
- Overriding `0.0.0.0/0` also captures traffic to Azure service public endpoints. Service endpoints and service-tag routes with next hop Internet are the exceptions you add deliberately.
- AVNM routing configurations can generate and maintain these route tables at scale.

### Azure Route Server

Route Server exchanges BGP routes between NVAs and the Azure network so you do not hand-maintain UDRs when appliance routes change. It is not in the data path. With "branch-to-branch" enabled it also provides transit between an ExpressRoute gateway and a VPN gateway or SD-WAN NVA in the same VNet. Watch the route counts: routes advertised to ExpressRoute must stay within the 1,000-prefix limit. Peer and route limits differ between Learn pages, so check the Route Server limits before sizing.

### Azure Virtual Network Manager

| Capability | What it does | Review note |
|---|---|---|
| Network groups | Static or Azure Policy-driven sets of VNets | Dynamic membership means a new spoke gets connectivity and rules without a ticket |
| Connectivity configuration: hub and spoke | Creates and maintains peerings, optionally with direct connectivity between spokes and "use hub as gateway" | The option to delete existing peerings removes peerings AVNM did not create |
| Connectivity configuration: mesh | Connected group, regional or global | Not transitive, no inspection |
| Security admin rules | Allow, Always Allow and Deny rules evaluated before NSGs | See [Network security](#/network-security) for exclusions |
| Routing configuration | Central UDR management | Replaces hand-built route tables |
| IP address management (IPAM) | Hierarchical pools, automatic non-overlapping allocation, reservations, delegation | The right home for a landing zone address plan |
| Verification | Reachability analysis | Use before and after changes |
| Virtual WAN hub as the hub (preview) | Manages VNet connections to a virtual hub | Preview: do not build production process on it yet |

## Virtual WAN or customer-managed hub-spoke?

| Dimension | Virtual WAN (Standard) | Customer-managed hub-spoke |
|---|---|---|
| Hub ownership | Microsoft-managed, no access to the hub VNet | Your VNet, full access |
| Transit between spokes | Built in (hub router), or through a firewall with routing intent | UDRs to a firewall or NVA, or direct peering or AVNM mesh |
| ExpressRoute to VPN transit | Built in | Needs Azure Route Server |
| Branch scale | Up to 1,000 VPN connections and 20 Gbps per hub | Up to 100 tunnels and 10 Gbps per VPN gateway |
| SD-WAN | Integrated partner NVAs in the hub, or partner automation to the hub VPN gateway | NVA VMs you run, with Route Server |
| Firewall choice | Azure Firewall, selected NGFW NVAs, Palo Alto Networks Cloud NGFW | Azure Firewall or any NVA, any high availability model |
| Shared services in the hub | Not possible: use a spoke | Possible |
| Routing control | Route tables, labels, routing intent, route maps | Any UDR, any BGP design you can build |
| Multi-region | Hubs meshed automatically | Global peering between hubs plus UDRs you maintain |
| IPv6 | Not supported in the hub or its gateways | Dual-stack supported |
| Firewall SNAT scale | Public IP addresses on the firewall only | NAT gateway on the firewall subnet |
| Troubleshooting | Effective routes and platform logs only | Full visibility, more to look at |
| Operating model | Small team, standard patterns | Skilled network team, custom patterns |
| Cost model | Hub, scale unit, connection unit and data processing charges | Gateways, firewall, peering data transfer |

**Choose Virtual WAN when** the hard part of your network is the wide area: many sites, SD-WAN, user VPN at scale, several regions that must all reach each other, and ExpressRoute and VPN that must transit.

**Choose customer-managed hub-spoke when** the hard part is what sits in the hub: a specific appliance, IPv6, unusual routing, or shared services that must be in the hub. It also fits when you have one or two regions and a team that already runs this model well.

**Field experience:** moving between the two is a migration project, not a setting. Virtual WAN rewards designs that accept its defaults. Teams that fight it with many custom route tables and static routes end up with something harder to operate than a hub VNet.

## Single hub or multiple hubs?

A hub is regional. VNets in other regions can connect to it (Virtual WAN allows cross-region VNet connections, and hub VNets allow global peering), which is why a single-hub design can run for years before its weakness shows.

Consequences of a single regional hub that serves workloads in other regions:

- **Shared fate:** if the hub region or the hub itself is unavailable, every spoke in every region loses hybrid connectivity, central inspection and whatever internet egress ran through the hub. A workload's secondary region is not independent if its traffic transits the primary region's hub.
- **Recovery time:** a disaster recovery (DR) plan that assumes "we will deploy a hub in the second region when needed" must count hub and gateway deployment time, firewall policy, DNS, and above all on-premises work: new circuits or tunnels and routing changes. The network becomes the longest item in the recovery time objective (RTO).
- **Latency and cost:** traffic from the second region hairpins through the hub region and pays inter-region data transfer both ways.
- **ExpressRoute limits:** FastPath does not work across global peering, and a hub's ExpressRoute gateway is in one region.

Recommendations:

- Deploy a hub in every region that hosts production workloads or is a declared DR target, with its own gateways and firewall, and connect each spoke to the hub in its own region.
- Share Firewall Policy across hubs so the regions cannot drift.
- For ExpressRoute, terminate circuits from different peering locations on the hubs. For protection against a hub gateway failure inside one region, the Virtual WAN DR guidance uses a second hub in the same region.
- If budget forces a single hub for now, write down which workloads' RTO is bounded by it and get that accepted by the business owners. Reserve address space for the second hub now.

See [Disaster recovery strategies](#/dr-strategies) for how network recovery fits each DR pattern.

## Spoke design

### Address planning

- Plan non-overlapping address space across Azure regions and on-premises before the first spoke. Overlap is the most expensive mistake to fix later.
- Do not hand out very large VNets by default. CAF advises against routinely creating networks as large as /16. Size from the workload's real needs plus growth, and allocate from an IPAM pool per region.
- Azure reserves five addresses in every subnet. The smallest IPv4 subnet is /29.
- Address space can be added to a peered VNet later without an outage, so start modest and extend.
- **Exhaustion:** when routable private space is short, Microsoft documents two methods: non-routable spoke address space (reused across landing zones, hidden behind NAT or a firewall in a routable front-end subnet) and Azure Private Link service to expose services without routing. Both add design complexity. With a Virtual WAN private routing policy, remember the per-hub limit on address spaces.
- Check services that consume addresses quickly: Azure Kubernetes Service (AKS) with a flat pod network, App Service Environment, Azure Container Apps, API Management and Azure SQL Managed Instance all have minimum or recommended subnet sizes.

### Subnets and delegation

- One subnet per tier or function, with an NSG on each. Keep private endpoints in their own subnet so route-table and NSG policies for private endpoints can be turned on without side effects.
- A **delegated subnet** is handed to one Azure service, which then injects resources and may add its own rules or routes. Examples include App Service virtual network integration, Container Apps environments, SQL Managed Instance, Azure NetApp Files, Azure Database for PostgreSQL flexible server and DNS Private Resolver. Treat a delegated subnet as dedicated to that service: the service sets the minimum size and which NSG and route table settings it supports, and private endpoints cannot be placed in it. Each one is a separate address allocation.
- Some services need dedicated, specifically named subnets: `GatewaySubnet`, `AzureFirewallSubnet`, `AzureFirewallManagementSubnet`, `AzureBastionSubnet`, `RouteServerSubnet`.
- Delegated subnets for bare-metal style services (Azure NetApp Files, Oracle Database@Azure, Nutanix Cloud Clusters) need their prefixes added explicitly to a routing intent private policy.

### Private subnets and outbound access

> [!CHANGED]
> Default outbound access is ending as the default. For API versions released after March 31, 2026, new virtual networks default to private subnets, which have no implicit internet access. Existing VNets are not changed. Microsoft describes this as a change in defaults, not a shutdown of existing default outbound IP addresses.

A VM in a private subnet reaches the internet only through an explicit method:

| Method | Use when | Notes |
|---|---|---|
| UDR to a firewall or NVA | Egress must be inspected or filtered | The normal landing zone answer. The firewall's SNAT capacity becomes a shared limit |
| NAT gateway on the subnet | Predictable source IP addresses and large SNAT port capacity without inspection | StandardV2 is zone-redundant and supports IPv6. Standard is zonal. No in-place upgrade between them |
| Standard Load Balancer outbound rules | The workload already has a public load balancer | Manual port allocation; easy to exhaust |
| Public IP address on the VM | Rare cases that need a dedicated public identity | Usually blocked by policy |

Windows activation and Windows Update need one of these paths in a private subnet. The [egress design tree](#/tree/egress-design) walks through the choice.

### IPv6

VNets can be dual-stack (IPv4 and IPv6). IPv6 subnets must be exactly /64, and IPv4 cannot be removed from a VNet. Virtual WAN hubs and their gateways do not support IPv6: a dual-stack spoke connected to a virtual hub has no IPv6 connectivity through it. If IPv6 is a requirement inside the private network, that points to a customer-managed hub. For internet-facing IPv6 only, a dual-stack front end (Azure Front Door or a dual-stack load balancer) with IPv4 behind it is simpler.

## What a workload landing zone should expect

A workload team should receive a spoke, not design a network. When you review a workload, check that it assumes only the following (and see [Governance and landing zones](#/governance-landing-zones)):

- **A spoke VNet** from the platform's IPAM, already peered or connected to the regional hub. The workload does not create its own peerings, gateways or public DNS zones for private endpoints.
- **Default route to the hub:** egress and on-premises traffic go through the hub firewall or the path the platform defines. The workload declares the outbound destinations it needs (fully qualified domain names, service tags, ports) as input to firewall rules.
- **Private subnets:** no default outbound access and usually no public IP addresses by policy.
- **Inbound:** internet-facing entry points (Application Gateway, Azure Front Door with Private Link) belong in the workload's landing zone, not the hub.
- **DNS:** central private DNS zones and resolvers. Private endpoint records are registered by policy. See [DNS](#/dns) and [Private connectivity](#/private-connectivity).
- **Segmentation:** NSGs on every subnet owned by the workload, with platform security admin rules above them.
- **Exceptions are explicit:** services that need direct routes to Microsoft control planes or their own egress (see the forced tunneling section in [Network security](#/network-security)) are requested and recorded, not worked around.

## Common mistakes

- **One hub for every region**, with the DR region's workloads depending on the primary region's hub.
- **Hub address space too small** in Virtual WAN (a /24 that cannot hold a firewall at scale or an NVA), discovered when it can no longer be changed.
- **Shared services planned for the virtual hub.** DNS resolvers, Bastion and domain controllers need a spoke, and firewall rules for the traffic to reach them.
- **Custom route tables plus routing intent.** They are mutually exclusive. Designs drawn with both will not deploy.
- **Forgetting the private endpoint asymmetry** with a hub firewall: on-premises to private endpoint traffic fails intermittently or always until network policies are enabled on the private endpoint subnet.
- **Application Gateway or other shared layer 7 ingress in the hub.** Microsoft's guidance is to deploy it with the application.
- **Spoke-to-spoke through the firewall for chatty, high-volume flows** where both spokes belong to the same application. Use direct peering or an AVNM connected group and segment with NSGs.
- **Assuming default outbound access** in new VNets, then finding that VMs cannot activate Windows or reach package repositories.
- **Advertising too many prefixes** to ExpressRoute from many small spokes with no summarization plan.
- **Treating Virtual WAN Basic as a cheaper Standard.** It has no transit, no ExpressRoute and no firewall.

> [!REVIEW]
> - Which hub does each spoke use, and is that hub in the same region as the workload? What happens to the secondary region if the primary hub is down?
> - Is this Virtual WAN or a hub VNet, and does the design assume anything that only the other one supports (IPv6, NAT gateway behind the firewall, resources in the hub, a second appliance)?
> - If routing intent is on: which policies, which next hop, and are non-RFC 1918 ranges and private endpoint subnets handled?
> - How far is each hub from its limits: address spaces or VNet connections, routes, routing infrastructure units, firewall SNAT ports?
> - Where do DNS resolution, Bastion and identity services live, and does traffic to them pass through the firewall?
> - Does any spoke-to-spoke flow hairpin through a firewall without a security reason? Does any flow skip the firewall that policy says must be inspected?
> - How are addresses allocated (IPAM), and how much routable space is left in each region?
> - How does each subnet reach the internet now that default outbound access is not the default?
> - What is the tested time to rebuild or fail over network connectivity, and is it inside the workloads' RTO?

{{tree:network-topology}}

Related decision trees: [hybrid connectivity](#/tree/hybrid-connectivity), [egress design](#/tree/egress-design), [firewall and inspection](#/tree/firewall-inspection), [landing zone placement](#/tree/landing-zone-placement) and [all decision trees](#/trees).

## Sources

- [Define an Azure network topology (Cloud Adoption Framework)](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/define-an-azure-network-topology)
- [Traditional Azure networking topology (Cloud Adoption Framework)](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/traditional-azure-networking-topology)
- [Virtual WAN network topology (Cloud Adoption Framework)](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/virtual-wan-network-topology)
- [Plan for IP addressing (Cloud Adoption Framework)](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/plan-for-ip-addressing)
- [Hub-spoke network topology in Azure](https://learn.microsoft.com/en-us/azure/architecture/networking/architecture/hub-spoke)
- [Hub-spoke network topology with Azure Virtual WAN](https://learn.microsoft.com/en-us/azure/architecture/networking/architecture/hub-spoke-virtual-wan-architecture)
- [Virtual hub extension pattern for Private Link and DNS](https://learn.microsoft.com/en-us/azure/architecture/networking/guide/private-link-virtual-wan-dns-virtual-hub-extension-pattern)
- [Prevent IPv4 exhaustion in Azure](https://learn.microsoft.com/en-us/azure/architecture/networking/guide/internet-protocol-version-4-exhaustion)
- [What is Azure Virtual WAN?](https://learn.microsoft.com/en-us/azure/virtual-wan/virtual-wan-about)
- [About virtual hub settings](https://learn.microsoft.com/en-us/azure/virtual-wan/hub-settings)
- [About virtual hub routing](https://learn.microsoft.com/en-us/azure/virtual-wan/about-virtual-hub-routing)
- [Virtual hub routing preference](https://learn.microsoft.com/en-us/azure/virtual-wan/about-virtual-hub-routing-preference)
- [Routing intent and routing policies](https://learn.microsoft.com/en-us/azure/virtual-wan/how-to-routing-policies)
- [About route maps for virtual hubs](https://learn.microsoft.com/en-us/azure/virtual-wan/route-maps-about)
- [About NVAs in a Virtual WAN hub](https://learn.microsoft.com/en-us/azure/virtual-wan/about-nva-hub)
- [BGP peering with a virtual hub](https://learn.microsoft.com/en-us/azure/virtual-wan/scenario-bgp-peering-hub)
- [Virtual WAN disaster recovery design](https://learn.microsoft.com/en-us/azure/virtual-wan/disaster-recovery-design)
- [Virtual WAN FAQ](https://learn.microsoft.com/en-us/azure/virtual-wan/virtual-wan-faq)
- [What's new in Azure Virtual WAN](https://learn.microsoft.com/en-us/azure/virtual-wan/whats-new)
- [Secured virtual hubs and hub virtual networks compared](https://learn.microsoft.com/en-us/azure/firewall-manager/vhubs-and-vnets)
- [Virtual network peering](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-peering-overview)
- [Virtual network traffic routing](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-udr-overview)
- [Default outbound access in Azure](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access)
- [Azure NAT Gateway SKUs](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-sku)
- [Subnet delegation overview](https://learn.microsoft.com/en-us/azure/virtual-network/subnet-delegation-overview)
- [IPv6 for Azure Virtual Network](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/ipv6-overview)
- [What is Azure Route Server?](https://learn.microsoft.com/en-us/azure/route-server/overview)
- [What is Azure Virtual Network Manager?](https://learn.microsoft.com/en-us/azure/virtual-network-manager/overview)
- [Connectivity configuration in Azure Virtual Network Manager](https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-connectivity-configuration)
- [IP address management in Azure Virtual Network Manager](https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-ip-address-management)
- [Azure Virtual Network Manager limitations](https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-limitations)
- [Azure networking limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
