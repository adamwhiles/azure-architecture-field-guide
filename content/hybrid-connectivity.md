# Hybrid connectivity

Use this page to choose how on-premises sites reach Azure (ExpressRoute, site-to-site VPN, software-defined wide area network (SD-WAN), or a combination), to pick the ExpressRoute SKU and resiliency model that match a workload's criticality, and to spot the routing and dependency problems that hybrid designs hide.

## At a glance

| Option | Path | Typical bandwidth | Latency and predictability | Encryption | Lead time | Best fit |
|---|---|---|---|---|---|---|
| ExpressRoute | Private circuit through a connectivity provider or ExpressRoute Direct ports | 50 Mbps to 10 Gbps per provider circuit; 10, 100 or 400 Gbps Direct ports | Low and consistent | Not encrypted by default: add MACsec or IPsec | Provider and cross-connect lead time | Production data center connectivity, large data movement, no-internet requirements |
| Site-to-site (S2S) VPN | IPsec tunnels over the internet to Azure VPN Gateway or a Virtual WAN hub | Up to 10 Gbps aggregate per VPN gateway, 20 Gbps per Virtual WAN hub; much less per tunnel | Variable, follows the internet path | Always (IPsec) | Hours to days | Small sites, quick start, backup path, non-critical workloads |
| SD-WAN over the internet | Vendor overlay tunnels from branch appliances to an appliance in or next to the Azure hub | Set by appliance size and internet links | Better than plain VPN where the vendor steers across several links | Vendor overlay encryption | Fast once the Azure side exists | Many branches already on SD-WAN, application-aware path selection |
| SD-WAN over ExpressRoute | The same overlay, using ExpressRoute as one underlay | Bounded by the circuit and the appliances | ExpressRoute-grade on that underlay | Overlay encryption on top of the private circuit | ExpressRoute lead time | One operating model across internet and private links, encryption over ExpressRoute |

Point-to-site (P2S) VPN is for individual users and devices, not sites. It is covered briefly below.

## The options

### ExpressRoute

- **Best fit:** steady, high-volume or latency-sensitive traffic between a data center and Azure, regulated workloads that must not cross the public internet, and any workload whose availability target is higher than an internet path can support.
- **Avoid when:** the site is small, traffic is light, or you need connectivity this week. Also avoid as a single circuit in a single peering location for critical workloads.
- **Pros:** predictable latency, high bandwidth, redundant by design inside a peering location (two links to two Microsoft edge routers), dynamic routing with Border Gateway Protocol (BGP), and bandwidth that can be increased without rebuilding the circuit when the provider supports it.
- **Cons and trade-offs:** you depend on a connectivity provider and physical cross-connects. Traffic is private but not encrypted. Bandwidth can be increased but not reduced: reducing means creating a new circuit.
- **Gotchas:** the virtual network gateway, not the circuit, is often the throughput limit. Route limits are hard: exceeding the prefix limit drops the BGP session. A default route advertised from on-premises changes the behavior of every connected virtual network (VNet).
- **Cost model:** a monthly circuit fee by bandwidth and SKU (Local, Standard, Premium), outbound data either metered per GB or included in an unlimited plan, the gateway by SKU or scale unit, plus the provider's own charges. Inbound data is not charged.
- **Reliability:** depends on the resiliency model you choose (standard, high, maximum). The circuit service level agreement (SLA) covers the Microsoft edge to the provider edge, not the last mile to your site and not the gateway.

### Site-to-site VPN

- **Best fit:** branch offices and small sites, development and test environments, a first connection while a circuit is on order, and a backup path for ExpressRoute private peering where the workload tolerates lower performance.
- **Avoid when:** workloads are latency-sensitive, bandwidth-intensive or mission-critical. Microsoft states that S2S VPN as a backup for ExpressRoute is not recommended for those workloads either.
- **Pros:** fast to deploy, encrypted by default, no provider contract, works from any site with internet access.
- **Cons and trade-offs:** performance follows the internet. Aggregate gateway throughput is a benchmark, not a guarantee, and a single tunnel carries far less than the gateway aggregate. You operate the on-premises VPN device.
- **Gotchas:** a classic VPN gateway supports 30 tunnels on the smaller SKUs and 100 on VpnGw4AZ and VpnGw5AZ. Beyond that, use Virtual WAN, which supports up to 1,000 connections per hub. Active-standby gateways have a short interruption on failover.
- **Cost model:** gateway hourly charge by SKU (or Virtual WAN scale units and connection units), plus outbound data transfer.
- **Reliability:** use a zone-redundant SKU in active-active mode with two on-premises devices or two internet providers. The SLA covers the Azure gateway only.

### SD-WAN over the internet

- **Best fit:** an estate that already runs a vendor SD-WAN across many branches and wants Azure to be another site on the overlay, with the vendor's path selection and central orchestration.
- **Avoid when:** you have a handful of sites: native IPsec to a VPN gateway is simpler and has no appliance to run in Azure.
- **Pros:** one operating model for the wide area network, application-aware routing across several internet links, vendor encryption and segmentation end to end when the Azure side runs the same vendor's appliance.
- **Cons and trade-offs:** an appliance in Azure is licensed, sized, patched and made highly available by you or by the vendor's managed application. Throughput is bounded by the appliance. Proprietary path optimization does not extend into Azure when branches only build standard IPsec tunnels to the Azure gateway.
- **Gotchas:** the integration model decides the limits. See the SD-WAN integration options below.
- **Cost model:** appliance licenses plus either virtual machine (VM) compute or Virtual WAN network virtual appliance (NVA) infrastructure units, and the underlying internet links.
- **Reliability:** as good as the appliance pair and the diversity of the underlay links.

### SD-WAN over ExpressRoute

- **Best fit:** organizations that want the SD-WAN overlay everywhere and also need the predictable performance of a private circuit, or that want encryption over ExpressRoute without managing separate IPsec gateways.
- **Avoid when:** nobody owns the interaction between overlay and underlay routing. Leaking routes between the two is the classic cause of loops and asymmetric paths.
- **Pros:** consistent policy across all links, encryption on the private circuit, and automatic steering between ExpressRoute and internet underlays.
- **Cons and trade-offs:** the appliance becomes the throughput ceiling on a circuit that could otherwise use the full gateway or FastPath. Two routing layers to troubleshoot.
- **Gotchas:** Microsoft's SD-WAN guidance describes two underlay choices. Over private peering you need an ExpressRoute gateway and careful route filtering. Over Microsoft peering the tunnels terminate on public IP addresses, no ExpressRoute gateway is needed, and overlay and underlay stay cleanly separated. Microsoft's guidance recommends the Microsoft peering underlay even though its prerequisites are more complex.
- **Cost model:** ExpressRoute costs plus SD-WAN appliance costs.
- **Reliability:** inherits the ExpressRoute resiliency model for the underlay and the appliance design for the overlay.

### Point-to-site VPN

P2S connects individual clients to a VPN gateway or a Virtual WAN hub. Protocols are OpenVPN, IKEv2 and SSTP (Windows only). Authentication is by certificate, Microsoft Entra ID (OpenVPN) or RADIUS. Use it for administrators and small user populations. For broad workforce access to private applications, Microsoft's Zero Trust guidance points to identity-aware access (Microsoft Entra Private Access in Global Secure Access) in place of network-level VPN.

> [!CHANGED]
> The Azure VPN Client for Linux (preview) was retired on August 31, 2026. Linux users need another supported client.

## ExpressRoute in depth

### Circuit SKUs

| SKU | Reach | Private peering route limit | Notes |
|---|---|---|---|
| Local | One or two Azure regions in or near the same metro as the peering location | Same as Standard | Outbound data transfer is included in the price. No Global Reach. Not offered at every location |
| Standard | All regions in the same geopolitical area | 4,000 prefixes | Metered or unlimited data plan |
| Premium | All regions globally | 10,000 prefixes | More VNet links per circuit. Needed for Global Reach across geopolitical regions and for Microsoft 365 over Microsoft peering |

Choose Local when a data center sits near its Azure region and moves a lot of data out of Azure. Choose Premium only for the specific needs in the table: it is not a resiliency feature.

### Provider circuits, ExpressRoute Direct and ExpressRoute Metro

- **Provider circuit:** a connectivity provider delivers the circuit, from 50 Mbps to 10 Gbps.
- **ExpressRoute Direct:** you own a pair of ports on Microsoft's edge at 10 Gbps or 100 Gbps (400 Gbps in limited locations, with enrollment) and carve circuits from them. Direct supports MACsec, all circuit SKUs, and the full FastPath feature set.
- **ExpressRoute Metro:** one circuit whose two links land in two different peering locations in the same metropolitan area. This is the "high resiliency" model. It removes the single-site risk of a standard circuit without the cost of a second circuit.

### Private peering and Microsoft peering

| | Azure private peering | Microsoft peering |
|---|---|---|
| Reaches | Private IP addresses in your VNets | Public endpoints of Azure platform services and, for approved scenarios, Microsoft 365 |
| Addressing | Your private ranges | Public IP addresses you own, behind network address translation (NAT) |
| Typical use | Almost every enterprise design | SD-WAN or IPsec underlay, large data transfer to storage public endpoints, specific Microsoft 365 cases |
| Limits | 4,000 or 10,000 prefixes inbound; 1,000 from Azure | 200 prefixes |

Public peering is deprecated. Most designs need private peering only and reach platform services through private endpoints (see [Private connectivity](#/private-connectivity)). Microsoft 365 over ExpressRoute is supported only for specific scenarios and is not the general recommendation.

> [!WARNING]
> Microsoft peering reachable from a VNet that hosts Azure SQL Managed Instance causes availability problems for the instance, and using the same NAT pool for internet and Microsoft peering paths causes asymmetric routing. Add Microsoft peering only with a clear reason and route filters.

### Resiliency models

| Model | What it is | Survives | Microsoft's position |
|---|---|---|---|
| Maximum | Two circuits in two different peering locations | Loss of a whole peering location, a provider failure at one site | Recommended for business-critical and mission-critical workloads |
| High | One ExpressRoute Metro circuit across two peering locations in one metro | Loss of one peering location in the metro | A middle ground; not protection against a metro-wide event |
| Standard | One circuit with two links in one peering location | A link or device failure | Least resilient. Not recommended for business-critical or mission-critical workloads |

The portal's guided circuit creation asks for the model first. In some locations Microsoft blocks new standard-resiliency circuits where the provider supports the high model.

Design rules that apply to all models:

- Run both links of every circuit active-active and configure Bidirectional Forwarding Detection (BFD) so failures are detected in under a second, not minutes.
- Use zone-redundant gateway SKUs.
- For maximum resiliency, use different providers or at least confirmed diverse physical paths, and size each circuit to carry the full load alone.
- For regional disaster recovery, terminate circuits from different peering locations on gateways in different regions. See [Disaster recovery strategies](#/dr-strategies).

### Resiliency Insights and Resiliency Validation

- **Resiliency Insights** scores an ExpressRoute gateway's connectivity from 0 to 100, based on route resiliency across circuits and locations, zone redundancy and outstanding recommendations. Ask for the score in a review.
- **Resiliency Validation** runs a controlled failover test by taking a circuit's connection to the gateway down, so you can prove that traffic moves to the other circuit. It needs circuits in two peering locations.

Both are in preview for Virtual WAN ExpressRoute gateways, and validation does not yet cover Metro circuits.

### Gateways

| SKU | Throughput | Circuits | FastPath | Notes |
|---|---|---|---|---|
| ErGw1Az | 1 Gbps | 4 | No | Zone-redundant |
| ErGw2Az | 2 Gbps | 8 | No | Zone-redundant |
| ErGw3Az | 10 Gbps | 16 | Yes | Zone-redundant |
| ErGwScale (scalable gateway) | About 1 Gbps per scale unit, 1 to 40 units | See the gateway documentation | From 10 scale units | Autoscale between a minimum and maximum, or fixed |
| Virtual WAN ExpressRoute gateway | 2 Gbps per scale unit, up to 20 Gbps | 8 circuit connections per hub | With enough scale units | Lives in the virtual hub |

- The non-zonal Standard, HighPerformance and UltraPerformance SKUs are still listed. Move to the Az SKUs or the scalable gateway with the gateway migration tool.
- Scalable gateway scale operations can take up to 30 minutes, so autoscale is not a response to sudden bursts. Use fixed scale when the gateway carries Private Link traffic. IPsec over ExpressRoute is not currently supported with ErGwScale.
- ExpressRoute gateways support a maximum packet size of 1,400 bytes and do not support fragments.
- Traffic to private endpoints through the gateway can see reduced throughput and brief interruptions during gateway maintenance. Design clients to retry.
- VNet-to-VNet traffic through an ExpressRoute circuit hairpins at the Microsoft edge. It is disabled by default and not recommended: use peering or a hub.

> [!CHANGED]
> Basic SKU public IP addresses were retired on September 30, 2025. ExpressRoute gateways now use an automatically assigned, Microsoft-managed public IP address. Older gateways on Basic IP addresses must be migrated.

### FastPath

FastPath sends traffic from on-premises straight to VMs, bypassing the gateway in the data path. The gateway must still exist for route exchange.

- Needs ErGw3Az, UltraPerformance, the scalable gateway at 10 or more scale units, or a sufficiently sized Virtual WAN ExpressRoute gateway.
- With provider circuits it covers VMs in the gateway's own VNet. Support for peered VNets, user-defined routes (UDRs) and Private Link needs ExpressRoute Direct, and some of those features need enrollment.
- It does not work across global peering, and each circuit type has a limit on the number of IP addresses FastPath can reach.
- A firewall in the hub is bypassed unless UDR support applies, so check that FastPath and the inspection design agree.

### Global Reach

Global Reach links two ExpressRoute circuits so on-premises sites talk to each other over the Microsoft backbone. It needs Premium when the circuits are in different geopolitical regions and is not available on Local. It bypasses any Azure firewall, and it is not compatible with routing ExpressRoute-to-ExpressRoute traffic through a Virtual WAN hub firewall with routing intent: choose one.

### Encryption over ExpressRoute

| Method | Where it applies | Notes |
|---|---|---|
| MACsec | Layer 2, between your edge routers and Microsoft's, ExpressRoute Direct only | You hold the key in Azure Key Vault. A key mismatch takes the link down. Does not encrypt beyond the Microsoft edge |
| IPsec over private peering | S2S VPN tunnels from on-premises to a VPN gateway (or Virtual WAN VPN gateway) using private IP addresses | End-to-end to the gateway. Throughput falls to VPN gateway and per-tunnel limits |
| SD-WAN overlay | Vendor tunnels across the circuit | Throughput set by the appliances |
| Application layer (TLS) | Everywhere | Often enough on its own: confirm what the compliance requirement really says |

### Route limits and default routes

- From on-premises to Azure on private peering: 4,000 prefixes (10,000 with Premium). From Azure to on-premises: at most 1,000. On Microsoft peering: 200. Exceeding a limit drops the BGP session. Summarize.
- A default route (`0.0.0.0/0`) can be advertised only on private peering. Doing so sends all internet-bound traffic from connected VNets on-premises (forced tunneling), including traffic to Azure platform service public endpoints unless service endpoints or specific routes override it. Microsoft notes that advertising default routes breaks Windows and other VM license activation unless you add routes for it.
- If the advertised default route is withdrawn (for example the circuit fails), VNets fall back to the system internet route. If egress must stay blocked in that case, enforce it with network security group (NSG) rules or a UDR, not with the advertisement alone.

The full consequences are in the transitional pattern section of [Network security](#/network-security).

## VPN Gateway in depth

### SKUs and what changed

| SKU | S2S tunnels | Aggregate throughput benchmark | Zone-redundant |
|---|---|---|---|
| VpnGw1AZ | 30 | 650 Mbps | Yes |
| VpnGw2AZ | 30 | 1 Gbps (generation 1), 1.25 Gbps (generation 2) | Yes |
| VpnGw3AZ | 30 | 1.25 Gbps (generation 1), 2.5 Gbps (generation 2) | Yes |
| VpnGw4AZ | 100 | 5 Gbps | Yes |
| VpnGw5AZ | 100 | 10 Gbps | Yes |
| Basic | 10 | 100 Mbps | No. No BGP. Not for production |

> [!CHANGED]
> VPN Gateway SKUs have been consolidated onto the zone-redundant (AZ) SKUs. New non-AZ VpnGw1 to VpnGw5 gateways could not be created from November 1, 2025, and those SKUs were scheduled for retirement on September 30, 2026, with existing gateways migrated to the AZ equivalents. The legacy Standard and HighPerformance SKUs were announced for deprecation on September 30, 2025 (the VPN Gateway "what's new" page shows the migration running into 2026). Classic (service management) VPN gateways retired in August 2024. If a design document names VpnGw1 without "AZ", it is out of date.

### Active-active, BGP and zones

- **Active-active:** both gateway instances have their own public IP address and tunnel. Microsoft recommends it. The strongest design pairs it with two on-premises devices, giving four tunnels in a full mesh.
- **BGP:** needed for automatic failover between tunnels, for coexistence with ExpressRoute, and for transit designs. Not available on the Basic SKU.
- **Zone redundancy:** the AZ SKUs spread instances across availability zones. It protects the gateway, not the internet path.
- **Newer capabilities:** S2S certificate authentication, P2S user groups with separate address pools, customer-controlled maintenance windows, and IPv6 dual stack (preview).

### NAT and overlapping address space

VPN Gateway and Virtual WAN VPN gateways support NAT rules on S2S connections for sites whose address space overlaps with Azure or with each other. Use it for acquisitions and partner networks. Do not treat it as a substitute for an address plan.

## SD-WAN integration options

| Model | Topology | How it works | Pros | Cons |
|---|---|---|---|---|
| SD-WAN NVA in the Virtual WAN hub | Virtual WAN | The vendor's appliance runs in the hub as a managed application and exchanges routes with the hub router | Vendor features end to end, no spoke plumbing, managed lifecycle, scale by NVA infrastructure units | Only listed partners. One integrated NVA per hub. Cannot share a hub with a separate firewall NVA or SaaS firewall |
| Direct interconnect | Virtual WAN | Branch appliances build standard IPsec tunnels to the hub VPN gateway, automated by the vendor's orchestrator | No appliance in Azure, large scale | Proprietary path optimization stops at the branch. Bounded by VPN gateway per-tunnel limits |
| NVA in a spoke with BGP peering to the hub | Virtual WAN | Appliance VMs in a spoke peer with the hub router | Any vendor, any sizing, coexists with a firewall in the hub | You own high availability, scaling and upgrades. Up to 8 BGP peers per hub. In a secured hub it needs routing intent |
| NVA in a spoke with static routes | Virtual WAN | Static routes on the VNet connection point at the appliance | Simple for a small number of prefixes | No dynamic failover or route exchange |
| NVA in the hub VNet with Azure Route Server | Customer-managed hub-spoke | Appliances peer with Route Server, which programs routes into the VNets and, with branch-to-branch enabled, exchanges them with the ExpressRoute and VPN gateways | Any vendor, dynamic routing, transit between SD-WAN and ExpressRoute | Route Server limits and the 1,000-prefix limit towards ExpressRoute need watching |
| IPsec from branch appliances to VPN Gateway | Customer-managed hub-spoke | Standard tunnels, no SD-WAN features in Azure | Nothing to run in Azure | Tunnel count and throughput limits of the gateway SKU |
| Managed hybrid WAN | Either | A managed service provider runs the overlay | Outsourced operations | Less control and visibility |

**SD-WAN connectivity partners with an NVA in the Virtual WAN hub** (check the current list before committing): Barracuda, Cisco SD-WAN (Catalyst 8000V), Arista VeloCloud SD-WAN, Versa Networks and HPE Aruba EdgeConnect, plus Fortinet as a dual-role SD-WAN and firewall appliance.

> [!CHANGED]
> VMware SD-WAN in the Virtual WAN hub became Arista VeloCloud SD-WAN, and new deployments of the VMware-branded offer were blocked from the end of June 2026. Microsoft has closed onboarding of new NVA-in-hub partners, so the list is unlikely to grow.

## ExpressRoute with VPN, coexistence and backup

- An ExpressRoute gateway and a VPN gateway can share one `GatewaySubnet` (/27 or larger). The VPN gateway must be route-based and not the Basic SKU.
- When both paths advertise the same prefix, Azure prefers ExpressRoute. Longest prefix match still wins, so a more specific route over VPN takes traffic away from ExpressRoute. Make sure on-premises routers apply the same preference in the other direction or the flow becomes asymmetric.
- VPN backup is an active-passive design. The backup path is idle until failure, so it fails silently unless you test it. Schedule failover tests.
- VPN backup protects private peering only. There is no VPN failover for services reached through Microsoft peering.
- In a customer-managed hub, transit between the VPN side and the ExpressRoute side (for example a VPN-connected branch reaching an ExpressRoute-connected data center) needs Azure Route Server with branch-to-branch enabled. In Virtual WAN it is built in.

**VPN backup or a second circuit?** Use VPN backup when the workload can run degraded: lower bandwidth, higher and variable latency. Use a second circuit in a second peering location when it cannot. Microsoft's guidance is explicit that VPN backup is not suitable for latency-sensitive, mission-critical or bandwidth-intensive workloads. A second circuit also protects Microsoft peering.

## Planning bandwidth and latency

- **Find the narrowest point.** The usable bandwidth is the minimum of the on-premises edge, the provider service, the circuit, the Azure gateway (or FastPath), any firewall or NVA in the path, and the VM's own network limit. Designs often quote the circuit size and forget a 1 Gbps gateway.
- **Size for failure.** With two circuits, each must carry the peak alone. With VPN backup, list which flows are allowed during failover.
- **Count hairpin traffic.** If Azure traffic is routed on-premises for inspection or internet access, that traffic uses the circuit twice. See [Network security](#/network-security).
- **Latency is geography.** ExpressRoute latency is set by the distance from your site to the peering location and from there to the Azure region. Choose the peering location for the on-premises site and let the Microsoft backbone carry the rest. Measure with real probes before promising a number.
- **Per-flow limits.** A single TCP flow cannot use the whole of a gateway or tunnel. Large transfers need parallel streams.
- **Packet size.** IPsec adds overhead and ExpressRoute gateways do not pass fragments. Allow for that in maximum transmission unit and TCP maximum segment size settings on on-premises devices.
- **Chatty applications.** An application that makes hundreds of sequential calls across the hybrid link multiplies latency. Moving the data tier or adding a cache is often cheaper than more bandwidth.

## Asymmetric routing

Asymmetry means the request and the response take different paths. It is harmless until a stateful device (firewall, NAT) sees only half of the flow and drops it. Causes to look for:

- **Two paths to the same place:** internet and ExpressRoute, ExpressRoute and VPN, or two circuits with different preferences on each side.
- **More specific prefixes** advertised on one path only.
- **The same NAT pool** used for internet and Microsoft peering.
- **Firewalls on one direction only:** for example a UDR sends spoke traffic through a firewall, but the gateway subnet has no matching route for return traffic.
- **Private endpoints:** traffic towards a private endpoint ignores UDRs unless network policies are enabled on its subnet, so the request skips the firewall and the response goes through it.
- **Active-active NVAs** without session synchronization or source NAT.
- **Two inspection points:** on-premises firewalls and Azure firewalls both in the path, with routing that differs by direction.

Fix asymmetry with routing (consistent preference, summarization, matching UDRs), and use source NAT at an appliance only as a last resort because it hides the client address.

## On-premises as a transit dependency

A hybrid link often carries more than "on-premises users reach Azure applications". Look for Azure workloads that depend on on-premises to function at all:

- Domain Name System (DNS) resolution through on-premises servers.
- Authentication against on-premises domain controllers or federation services.
- Internet egress or inspection through on-premises firewalls and proxies.
- Azure-to-Azure traffic (spoke to spoke, region to region) that is routed through on-premises.
- Licensing, patching and monitoring servers.

Each of these makes the data center, the wide area network and the hybrid link part of the Azure workload's availability and of its recovery time objective. A second Azure region does not help if both regions need the same data center. Place DNS resolvers, domain controllers and inspection in Azure for anything that must survive loss of the data center.

## Resiliency design by criticality tier

These tiers follow Microsoft's resiliency models. Adjust the names to your own classification (see [Reliability fundamentals](#/reliability-fundamentals)).

| Tier | Connectivity design | Gateway | Testing |
|---|---|---|---|
| Mission-critical | ExpressRoute maximum resiliency: two circuits, two peering locations, diverse providers or paths, each sized for full load. A second Azure region with its own gateway and circuits. No reliance on VPN backup | Zone-redundant, sized above peak, FastPath where it fits | Resiliency Validation failover on a schedule, Resiliency Insights reviewed |
| Business-critical | Maximum resiliency, or high resiliency (Metro) where a metro-wide event is an accepted risk | Zone-redundant | Planned failover tests at least after every change |
| Important but tolerant of degradation | Standard-resiliency circuit plus S2S VPN backup with BGP, or active-active VPN over two internet providers | Zone-redundant ExpressRoute and VPN gateways in coexistence | Test the VPN path: it is the part that silently breaks |
| Development, test, small sites | Active-active S2S VPN, or a single tunnel where outages are acceptable | VpnGw AZ SKU sized to need | Basic monitoring |

## Common mistakes

- **One circuit called "redundant"** because it has two links. Both links end in the same peering location.
- **Two circuits from the same provider in the same building.** That is two bills for standard resiliency.
- **Gateway smaller than the circuit**, or a non-zonal gateway SKU in a design that claims zone resilience.
- **VPN backup that was never tested**, or that carries a different set of routes from the primary path.
- **Premium bought for resilience.** Premium adds reach and route scale, not availability.
- **Advertising `0.0.0.0/0` from on-premises without listing what it breaks** in Azure. See [Network security](#/network-security).
- **No summarization plan**, so the count of prefixes from Azure creeps towards 1,000 as spokes are added.
- **Microsoft peering added "for Microsoft 365"** without meeting the supported scenarios, producing asymmetric routing.
- **Assuming ExpressRoute is encrypted.**
- **Forgetting the on-premises edge:** one router, one firewall cluster or one power feed in front of two diverse circuits.
- **SD-WAN and firewall appliances planned for the same Virtual WAN hub** where that combination is not supported.

> [!REVIEW]
> - Which resiliency model does the ExpressRoute design use, and does it match the criticality of the most important workload that depends on it?
> - Where are the peering locations, who are the providers, and is the physical path diversity confirmed in writing?
> - What is the narrowest point in the path, and what is the peak utilization today? Can one circuit carry everything?
> - Which gateway SKU, is it zone-redundant, and is FastPath in use? If so, does inspection still happen where policy says it must?
> - What routes are advertised in each direction, how close are they to the limits, and is a default route advertised from on-premises?
> - What is the backup path, when was failover last tested, and what performance do workloads get on it?
> - Is traffic encrypted over ExpressRoute, and if required, by which method and with what throughput limit?
> - Which Azure workloads depend on on-premises for DNS, identity, egress or inspection, and is that in their recovery plan?
> - For SD-WAN: which integration model, who patches and scales the appliances, and how are overlay and underlay routes kept apart?
> - Could any flow be asymmetric through a stateful device? How was that checked?

{{tree:hybrid-connectivity}}

Related: [network topology](#/network-topology), [the network topology tree](#/tree/network-topology) and [all decision trees](#/trees).

## Sources

- [Choose a solution to connect an on-premises network to Azure](https://learn.microsoft.com/en-us/azure/architecture/reference-architectures/hybrid-networking/hybrid-connectivity-options)
- [What is Azure ExpressRoute?](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-introduction)
- [Design and architect Azure ExpressRoute for resiliency](https://learn.microsoft.com/en-us/azure/expressroute/design-architecture-for-resiliency)
- [Designing for high availability with ExpressRoute](https://learn.microsoft.com/en-us/azure/expressroute/designing-for-high-availability-with-expressroute)
- [About ExpressRoute Metro](https://learn.microsoft.com/en-us/azure/expressroute/metro)
- [ExpressRoute Resiliency Insights](https://learn.microsoft.com/en-us/azure/expressroute/resiliency-insights)
- [ExpressRoute Resiliency Validation](https://learn.microsoft.com/en-us/azure/expressroute/resiliency-validation)
- [ExpressRoute circuits and peering](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-circuit-peerings)
- [ExpressRoute routing requirements](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-routing)
- [ExpressRoute FAQ](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-faqs)
- [About ExpressRoute Direct](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-erdirect-about)
- [About ExpressRoute virtual network gateways](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-about-virtual-network-gateways)
- [About the ExpressRoute scalable gateway](https://learn.microsoft.com/en-us/azure/expressroute/scalable-gateway)
- [About ExpressRoute gateway migration](https://learn.microsoft.com/en-us/azure/expressroute/gateway-migration)
- [About ExpressRoute FastPath](https://learn.microsoft.com/en-us/azure/expressroute/about-fastpath)
- [ExpressRoute Global Reach](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-global-reach)
- [ExpressRoute encryption](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-about-encryption)
- [Asymmetric routing with multiple network paths](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-asymmetric-routing)
- [Using S2S VPN as a backup for ExpressRoute private peering](https://learn.microsoft.com/en-us/azure/expressroute/use-s2s-vpn-as-backup-for-expressroute-privatepeering)
- [Configure ExpressRoute and site-to-site coexisting connections](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-howto-coexist-resource-manager)
- [Plan and manage costs for ExpressRoute](https://learn.microsoft.com/en-us/azure/expressroute/plan-manage-cost)
- [About VPN Gateway SKUs](https://learn.microsoft.com/en-us/azure/vpn-gateway/about-gateway-skus)
- [VPN Gateway SKU consolidation and migration](https://learn.microsoft.com/en-us/azure/vpn-gateway/gateway-sku-consolidation)
- [What's new in Azure VPN Gateway](https://learn.microsoft.com/en-us/azure/vpn-gateway/whats-new)
- [Design highly available gateway connectivity](https://learn.microsoft.com/en-us/azure/vpn-gateway/vpn-gateway-highlyavailable)
- [About active-active mode VPN gateways](https://learn.microsoft.com/en-us/azure/vpn-gateway/about-active-active-gateways)
- [About BGP and VPN Gateway](https://learn.microsoft.com/en-us/azure/vpn-gateway/vpn-gateway-bgp-overview)
- [About point-to-site VPN](https://learn.microsoft.com/en-us/azure/vpn-gateway/point-to-site-about)
- [Site-to-site VPN over ExpressRoute private peering](https://learn.microsoft.com/en-us/azure/vpn-gateway/site-to-site-vpn-private-peering)
- [SD-WAN connectivity architecture with Azure Virtual WAN](https://learn.microsoft.com/en-us/azure/virtual-wan/sd-wan-connectivity-architecture)
- [SD-WAN integration with Azure hub-and-spoke network topologies](https://learn.microsoft.com/en-us/azure/architecture/networking/guide/sd-wan-integration-hub-spoke-network-topologies)
- [About NVAs in a Virtual WAN hub](https://learn.microsoft.com/en-us/azure/virtual-wan/about-nva-hub)
- [Azure Route Server support for ExpressRoute and VPN](https://learn.microsoft.com/en-us/azure/route-server/expressroute-vpn-support)
- [Virtual WAN disaster recovery design](https://learn.microsoft.com/en-us/azure/virtual-wan/disaster-recovery-design)
- [Secure networks with Zero Trust](https://learn.microsoft.com/en-us/security/zero-trust/deploy/networks)
