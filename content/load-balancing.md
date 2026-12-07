# Load balancing and application delivery

This page helps you choose between Azure Front Door, Application Gateway, Application Gateway for Containers, Traffic Manager and Load Balancer, decide where the web application firewall (WAF) and Transport Layer Security (TLS) termination belong, and check that a proposed combination fails over the way its authors think it does. It also covers the cases the standard decision tree skips: private-only workloads and ingress that must pass through a central firewall.

## The decision in one minute

Three questions place a workload on the grid. Answer them before discussing products.

1. **Is the traffic HTTP(S)?** If you need path routing, TLS offload, header rewrite, caching or a WAF, you need a layer 7 service. Everything else is layer 4 or DNS.
2. **Global or regional?** A global service routes between regions or stamps. A regional service routes between instances inside one region and one virtual network.
3. **Do clients arrive from the internet or from private networks?** The global services are public-facing only. This is the question that most often invalidates a proposed design.

| | Global, public clients | Regional, public clients | Regional, private clients | Cross-region, private clients |
| --- | --- | --- | --- | --- |
| **HTTP(S)** | Azure Front Door | Application Gateway v2, Application Gateway for Containers | Application Gateway v2 (private frontend), Application Gateway for Containers (private frontend), API Management for APIs | No native global service. See "Internal-only and hybrid scenarios" |
| **Non-HTTP (TCP, UDP)** | Global tier of Standard Load Balancer, or Traffic Manager (DNS) | Standard Load Balancer (public), Application Gateway TCP/TLS proxy | Standard Load Balancer (internal) | No native global service. DNS-based switching |
| **Any protocol, DNS only** | Traffic Manager | Not applicable | Azure Private DNS (no health checks) | Azure Private DNS (no health checks) |

Microsoft's own decision tree only covers the first two columns. It sends every non-internet-facing application to Load Balancer, which is a starting point and not a design.

> [!NOTE]
> Clustering platforms such as Azure Kubernetes Service (AKS) and Azure Container Apps have their own load balancing inside the cluster or environment boundary. This page covers what sits in front of them. See [Containers: AKS, Container Apps and more](#/containers).

## At a glance

| Service | Layer and scope | Clients | WAF | Private backends | Failover mechanism | Pricing model |
| --- | --- | --- | --- | --- | --- | --- |
| Front Door Standard | L7 reverse proxy and content delivery network (CDN), global | Internet only | Custom rules only | No. Origins need a public address | Health probes from edge locations, per-request routing | Base fee per profile, plus requests and data transfer |
| Front Door Premium | Same, plus security features | Internet only | Managed rule sets, bot protection, custom rules | Yes, Private Link origins | Same | Higher base fee and request fee. Managed rules and Private Link included |
| Application Gateway v2 (Standard_v2, WAF_v2) | L7 reverse proxy, regional, in your virtual network. Also L4 TCP/TLS proxy | Internet, private, or both | WAF_v2 SKU | Yes, anything routable from its subnet | Health probes to backends in the pool | Fixed hourly fee plus capacity units |
| Application Gateway for Containers | L7 ingress for AKS, regional, data plane outside the cluster | Internet or private frontends | Yes, via WAF policy | Pods in the AKS cluster | Kubernetes-aware health probes, retries | Consumption-based. See the Application Gateway pricing page |
| Traffic Manager | DNS, global | Internet only | None. Not in the data path | No. Endpoints must be internet-facing | Endpoint probes, then DNS answer changes | Per DNS query and per monitored endpoint |
| Standard Load Balancer | L4 pass-through, regional | Internet or private | None | Yes | Health probes to instances | Per rule and per data processed |
| Load Balancer global tier | L4 pass-through, global anycast IP | Internet only | None | No. Backends are public regional load balancers | Probes regional load balancers | See Load Balancer pricing |
| Gateway Load Balancer | L3 bump-in-the-wire for network virtual appliances (NVAs) | Chained to a public load balancer or public IP | None | Not applicable | Flow-symmetric distribution to NVAs | See Load Balancer pricing |
| API Management | API gateway, regional or multi-region | Internet or private | None built in | Yes, tier dependent | Backend pools and circuit breakers | Per unit by tier. See [APIs, workflows and integration](#/integration) |

## The options

### Azure Front Door (Standard and Premium)

A global layer 7 reverse proxy, CDN and WAF that runs at Microsoft edge points of presence (PoPs). It terminates the client connection at the edge and opens a separate connection to your origin.

- **Best fit:** Internet-facing web apps and APIs deployed in more than one region. Single-region apps that want edge TLS termination, caching, a global WAF and a private origin. Static plus dynamic content on one hostname.
- **Avoid when:** Clients are on private networks. Front Door has no private frontend, and Private Link applies only from Front Door to the origin. Avoid it for non-HTTP protocols, and when a mandate says the first Azure hop must be a firewall you operate.
- **Pros:** Failover is per request at the edge, with no DNS dependency once the client has reached a PoP. Caching, compression and rule sets cost nothing extra. Premium connects to origins over Private Link so the origin needs no public endpoint. WebSocket is supported on Standard and Premium.
- **Cons and trade-offs:** It is a shared global service. A platform-wide Front Door incident takes your entry point with it, and Microsoft's guidance is that most workloads should accept that risk instead of building a second ingress path. Configuration changes are global operations and can take up to about 15 minutes to propagate, longer for back-to-back changes. You cannot put it inside your network boundary.
- **Gotchas:**
  - Standard supports only custom WAF rules. Managed rule sets, bot protection, Private Link origins and client mutual TLS need Premium. You can upgrade Standard to Premium in place. There is no in-place downgrade.
  - Private Link origins are limited to specific origin types: App Service and Functions, Blob Storage, storage static websites, internal load balancers (including AKS and Azure Red Hat OpenShift behind one), API Management, Application Gateway and Container Apps. App Service slots and Static Web Apps are not supported.
  - A Private Link origin depends on a regional Front Door component in the region you select. For redundancy, configure more than one Private Link origin in the origin group, using different Private Link regions.
  - The origin must present a certificate from a public certificate authority whose subject matches the origin host name. Self-signed and internal CA certificates are rejected. Front Door does not do mutual TLS to origins.
  - Health probes come from every edge location, so volume can be high. Use HEAD, keep the probe endpoint cheap, and make sure origin access rules allow it.
  - Disable caching on routes that carry WebSockets. WebSocket connections are capped at two hours and close after five minutes idle.
  - Front Door now selects the PoP during DNS resolution and returns a unicast address for it (this replaced the earlier anycast design). A DNS resolver far from the user can steer them to a distant PoP.
- **Cost model:** Hourly base fee per profile (higher for Premium), a per-request fee that varies by tier and edge geography, and per-GB data transfer from edge to client and from edge to origin. Data from an Azure origin back to Front Door is not billed. Endpoints, rule sets, caching, compression and custom WAF rules carry no extra fee. Cache hits avoid origin transfer charges.
- **Reliability:** Global and non-regional. An Azure region outage does not require you to fail over the profile. Your origins, and any Private Link region you depend on, remain your responsibility. The SLA has customer-operated measurement conditions: read it before quoting it.

**Rules engine.** Rule sets attach to routes and run after the WAF. A rule has up to 10 match conditions and up to five actions, supports regular expressions and server variables, and can override the origin group, rewrite or redirect URLs, change headers and change caching behavior. Edge Actions run custom JavaScript at the PoP for cases rule sets cannot express. Treat every rule as part of your critical path and keep it in source control.

**Caching.** Enabled per route. Choose the query string behavior deliberately, split static and dynamic content into separate routes, and never cache authenticated responses. Large files are fetched from the origin in 8 MB chunks.

> [!CHANGED]
> Azure Front Door (classic) retires on March 31, 2027. New classic profiles could not be created after March 31, 2025, and managed certificates on classic stopped being issued on August 15, 2025. Migrate to Standard or Premium with the zero-downtime migration tool, and read its list of breaking changes first.

### Azure Application Gateway v2

A regional layer 7 reverse proxy that you deploy into a dedicated subnet of your virtual network. It is the standard way to move HTTP traffic from a public or corporate network to private backends inside a region.

- **Best fit:** Regional web apps on virtual machines, scale sets, App Service, or AKS that need path-based or host-based routing, TLS offload or end-to-end TLS, cookie affinity, connection draining, and a WAF inside your network boundary. Private-only web front ends for internal users. The regional tier behind Front Door when you need routing inside the virtual network.
- **Avoid when:** You need global routing (it can reach backends in other regions, but then one region is a single point of failure and adds latency). Avoid it for simple pass-through TCP or UDP at high volume, where Load Balancer is cheaper and faster.
- **Pros:** Autoscaling and zone redundancy built in. Public, private, or combined frontends. WAF policies at gateway, listener or path scope. Mutual TLS, header and URL rewrite, HTTP/2, WebSocket, Key Vault certificate integration. A TCP/TLS proxy mode lets one frontend serve non-HTTP protocols too.
- **Cons and trade-offs:** You own a subnet, its routing and its network security group (NSG). Scale-out is not instant on the default tiers: a new instance takes roughly three to five minutes, so set a minimum instance count that covers a sudden surge. Configuration is per region, so multi-region means duplicate configuration.
- **Gotchas:**
  - Size the subnet at /24. A v2 gateway can scale to 125 instances, each using one address, and the subnet cannot hold other resource types.
  - On the default deployment tier, a `0.0.0.0/0` route to a virtual appliance or to on-premises is not supported on the gateway subnet. See "When internet ingress must arrive through a central or on-premises firewall" below.
  - WAF does not inspect traffic on TCP or TLS proxy listeners.
  - DNS: the gateway uses the virtual network's DNS servers to resolve backend names and Key Vault. If backends are private endpoints, the private DNS zone must be resolvable from the gateway's network. See [DNS design](#/dns).
  - The TLS policy default depends on the API version used at creation. Gateways created with API version 2023-02-01 or later default to `AppGwSslPolicy20220101` (TLS 1.2 minimum, TLS 1.3 supported). Older gateways may still carry an older default. TLS 1.0 and 1.1 were discontinued from August 31, 2025.
- **Cost model:** A fixed hourly charge plus capacity units, which combine compute, persistent connections and throughput. WAF_v2 has higher rates than Standard_v2. A minimum instance count reserves capacity you pay for whether or not it is used.
- **Reliability:** Always at least two instances. In regions with availability zones the instances spread across zones by default. The documented SLA figure for Standard_v2 is 99.95 percent. Scale-in drains connections for five minutes.

**Deployment tiers.** After choosing the SKU (Standard_v2 or WAF_v2) you choose a deployment tier. The tier does not change pricing and cannot be changed after creation.

| Deployment tier | What it changes | Limits to know |
| --- | --- | --- |
| Standard (default) | Classic v2 model: needs a public IP address for management, with an optional private frontend | Default route must go to the internet |
| Network Isolated | No public IP required. Private-only or public plus private frontends. Deny-all outbound NSG and a default route to a firewall are allowed | Private Link configuration on the gateway is not available. Subnet delegation to `Microsoft.Network/applicationGateways` is required |
| Accelerated (preview) | New platform with sub-minute scale-out, higher scale and longer connection draining, with the same isolation options | WAF, Private Link and TCP/TLS proxy are not available during preview. Selected regions only |

A Basic SKU (preview) also exists for low-traffic workloads with a lower SLA and fewer features.

> [!CHANGED]
> Application Gateway v1 retired on April 28, 2026. Any remaining v1 gateway has no SLA and can lose traffic as Microsoft decommissions the platform. A design that still shows Standard or WAF (v1) SKUs needs a migration plan before anything else.

### Application Gateway for Containers

A separate product from Application Gateway, built for Kubernetes. An in-cluster controller (the ALB Controller) translates Gateway API and Ingress resources into configuration for an Azure-managed data plane that sits outside the cluster and sends traffic straight to pod IP addresses.

- **Best fit:** AKS workloads that want an Azure-managed ingress with Gateway API, traffic splitting, mutual TLS to backends, WAF, and fast convergence when pods change. Platform teams offering shared ingress to many application teams. Self-hosted model inference that benefits from the Gateway API Inference Extension.
- **Avoid when:** Backends are not in AKS. You need a static frontend IP address (frontends are addressed by fully qualified domain name). You need listener ports other than 80 and 443. Your region is not on the supported list.
- **Pros:** Configuration lives in Kubernetes manifests, so application teams own their routes. Ingress compute does not consume cluster nodes. Supports public and private frontends on the same gateway, WAF policies, JSON Web Token (JWT) validation, gRPC, header and URL rewrite, and automatic retries.
- **Cons and trade-offs:** Another Azure resource hierarchy to learn (gateway, frontends, associations, security policies) plus a delegated subnet and a managed identity. Private frontends are consumed through private endpoints, which adds DNS work.
- **Gotchas:** Decide early between bring-your-own deployment (you create the Azure resources and reference them) and controller-managed deployment (the cluster creates them). The second is simpler but ties the Azure resource lifecycle to a Kubernetes custom resource.
- **Cost model:** Billed on the Application Gateway pricing page under its own meters. No virtual machine or node cost for the data plane.
- **Reliability:** Autoscaling and availability zone resiliency are built in. It is regional: pair it with Front Door or Traffic Manager for multi-region.

### Azure Traffic Manager

A DNS-based global traffic router. It answers DNS queries with the endpoint a client should use, then gets out of the way. It never sees the application traffic.

- **Best fit:** Global routing for non-HTTP protocols. Failover between public endpoints when the traffic must not pass through a shared reverse proxy. Routing between Azure, other clouds and on-premises public endpoints. A manual switch between two ingress paths, for example Front Door and an alternative.
- **Avoid when:** You need fast failover, a WAF, TLS termination, caching or session affinity. Avoid it when endpoints or clients are private.
- **Pros:** Works for any protocol. Cheap. Very resilient, because it is a non-regional DNS service and cached answers keep working through short outages. Six routing methods and nested profiles.
- **Cons and trade-offs:** Failover speed is bounded by probe settings plus DNS time to live (TTL), and some resolvers and clients ignore TTL. No visibility of real traffic. No stickiness: routing is per DNS query from the recursive resolver, not per user.
- **Gotchas:**
  - HTTPS probes check that a certificate is present, not that it is valid.
  - By default only HTTP 200 is healthy. A redirect on the probe path marks the endpoint degraded unless you add expected status code ranges.
  - If every endpoint is degraded, Traffic Manager returns all of them.
  - Geographic routing returns no answer if the mapped endpoint is stopped. Use nested profiles with at least two endpoints behind each geography.
  - For a zone apex, use Traffic Manager Linked Records in Azure DNS (which returns addresses directly, without a `trafficmanager.net` CNAME) or an alias record.
- **Cost model:** Per million DNS queries plus a charge per monitored endpoint. Fast probing costs more. A lower TTL means more queries.
- **Reliability:** Non-regional, deployed across many regions. Profile changes apply within about a minute.

**Routing methods.**

| Method | Use it for |
| --- | --- |
| Priority | Active-passive failover with an ordered list of backups |
| Weighted | Gradual migration, canary releases, even distribution |
| Performance | Sending users to the lowest-latency region |
| Geographic | Data residency or regional content, based on where the DNS query comes from |
| MultiValue | Returning several healthy IPv4 or IPv6 addresses so the client can retry |
| Subnet | Mapping known source address ranges to specific endpoints |

### Azure Load Balancer

A layer 4 pass-through load balancer for TCP and UDP. The client connection is not terminated: the backend sees the client's source IP address and replies directly.

- **Best fit:** Non-HTTP workloads. Internal load balancing between application tiers. Highly available NVAs. Very high throughput or latency-sensitive flows. The mandatory front end for a Private Link service.
- **Avoid when:** You need anything at layer 7.
- **Pros:** Zone-redundant frontends. Internal or public. Preserves client IP. Declarative outbound rules. No instances to size.
- **Cons and trade-offs:** No TLS offload, no path routing, no WAF. Session persistence is by source IP only, which behaves badly when clients sit behind a shared network address translation (NAT) address.
- **Gotchas:**
  - Standard Load Balancer is closed to inbound flows until an NSG allows them.
  - High availability (HA) ports, a single rule that balances all ports and protocols, exist only on internal load balancers. It is the standard pattern for NVAs.
  - Health probes come from `168.63.129.16`. Allow the `AzureLoadBalancer` service tag.
  - When all probes are down, existing TCP flows continue but no new flows are accepted.
  - Private Link service needs a Standard Load Balancer with a network interface-based backend pool, not an IP-based pool.
- **Cost model:** Charged per load-balancing rule and per GB processed. See the pricing page for the first-rules bundle.
- **Reliability:** The documented SLA for Standard is 99.99 percent. Use a zone-redundant frontend.

**Global tier (cross-region load balancer).** A public Standard Load Balancer in the global tier fronts regional public load balancers with one static anycast IP address. It probes the regional load balancers every five seconds, routes by geo-proximity, preserves client IP, and supports IPv4 and IPv6. Limits: public frontends only, internal load balancers cannot be backends, no outbound rules, and it can only be created in a short list of home regions (which does not affect where traffic flows).

**Gateway Load Balancer.** A SKU for inserting third-party NVAs transparently in front of a public endpoint. You chain it to a Standard public load balancer frontend or a virtual machine's public IP configuration. Traffic is encapsulated in VXLAN, sent through the appliances and returned, with flow symmetry maintained. It cannot be a next hop in a route table. Coverage of NVA design is in [Network security and inspection](#/network-security).

> [!CHANGED]
> Basic Load Balancer retired on September 30, 2025. Upgrading to Standard is one-way and needs downtime. Separately, new virtual networks created with API versions released after March 31, 2026 default to private subnets with no default outbound access, so virtual machines behind an internal load balancer need an explicit outbound method such as NAT Gateway. See the [egress design tree](#/tree/egress-design).

### Content delivery

Front Door Standard and Premium are the Azure CDN. There is no separate current CDN product to choose.

> [!CHANGED]
> Azure CDN from Edgio was shut down on January 15, 2025. Azure CDN Standard from Microsoft (classic) stopped accepting new profiles on August 15, 2025 and retires on September 30, 2027. Migrate remaining classic CDN profiles to Front Door Standard or Premium.

For static sites and download-heavy workloads, Front Door Standard is usually enough. Move to Premium when you need managed WAF rules or a private origin.

### API Management as a gateway

API Management can load balance across backend pools (round-robin, weighted, priority) and apply circuit breakers, but it is an API gateway, not a general load balancer. Do not add it only for load balancing. When it is already in the design, it sits behind Front Door or Application Gateway and in front of the API backends. Tier and networking choices are covered in [APIs, workflows and integration](#/integration) and the [API Management tier tree](#/tree/api-management-tier).

## Web application firewall placement

Azure Web Application Firewall runs on Front Door, on Application Gateway WAF_v2 and on Application Gateway for Containers. The engine and managed rule sets are closely related, but the placement changes what you get.

| | WAF on Front Door | WAF on Application Gateway |
| --- | --- | --- |
| Where it runs | Edge PoPs, before traffic reaches your network | Inside your virtual network, in the region |
| Tier needed | Premium for managed rule sets and bot protection. Standard has custom rules only | WAF_v2 SKU |
| Policy scope | Profile or route (domain) | Gateway, listener (site) or path |
| Private clients | Not possible | Yes, on a private frontend |
| Volumetric attacks | Absorbed at the edge | Reach your region first. Add DDoS Protection on the public IP address |
| Rule propagation | Global, minutes | Regional, per gateway |

**Managed rule sets.** The current Microsoft Default Rule Set (DRS) is 2.2, based on the OWASP Core Rule Set 3.3.4 with Microsoft Threat Intelligence rules added. It is available on both platforms. DRS 2.0 and later use anomaly scoring: a request is blocked when its score reaches the threshold, not on the first rule match. Changing the rule set version resets your rule overrides and exclusions, so plan it as a change, not a toggle.

**Bot protection.** The Bot Manager rule set classifies bad, good and unknown bots and lets you set an action for each. JavaScript challenge and CAPTCHA are available for client verification. The HTTP DDoS ruleset on Front Door Premium and Application Gateway WAF_v2 learns a traffic baseline and throttles offending clients. It is evaluated before custom rules and is not bypassed by a custom Allow rule: use WAF exceptions for trusted synthetic traffic.

**Detection or prevention.** New policies start in detection mode. A design that says "WAF enabled" without saying "prevention mode, tuned" has a logging tool, not a control.

**One WAF or two?**

- Front Door WAF only: the default when Front Door is the only way in and the origin is locked to it.
- Application Gateway WAF only: regional apps, private apps, or when the edge must be inside your network.
- Both: only when you have a reason. Typical reasons are different owners (a platform team runs the edge policy, the application team runs a per-site policy), or a second ingress path that bypasses Front Door. Two WAFs double the tuning work and the false positive surface. If both exist, the Application Gateway WAF sees Front Door's addresses as the source, so IP-based rules must use the forwarded header.

**Where to terminate TLS.** TLS always terminates at the first layer 7 hop, because that hop needs to read the request. With Front Door in front, it terminates at the edge and Front Door opens a new TLS connection to the origin. Re-encrypt to the origin unless you have a specific reason not to. With Front Door plus Application Gateway there are two terminations. That means two certificates to manage and a host name decision: keep the original host header end to end where you can, because rewriting it breaks redirects, cookies and authentication callbacks.

> [!TIP]
> Azure DDoS infrastructure protection is on for every public IP address at no charge. DDoS Network Protection (priced per 100 protected public IP addresses, with rapid response support, cost protection and a WAF discount) or DDoS IP Protection (priced per protected IP address, without those extras) add tuned mitigation and telemetry for public IP addresses in your virtual networks, such as an Application Gateway or firewall frontend. Front Door has its own built-in protection and is not a resource you attach a DDoS plan to. See the [edge protection tree](#/tree/edge-protection).

## Standard combinations and why they exist

| Combination | Why | Watch for |
| --- | --- | --- |
| Front Door Premium + Private Link to App Service, Container Apps or an internal load balancer | Global entry, edge WAF, and an origin with no public endpoint. The simplest secure pattern for platform as a service (PaaS) backends | Private Link origin approval, supported origin types, the regional Private Link dependency |
| Front Door + Application Gateway | Front Door routes between regions. Application Gateway routes inside the virtual network (path-based routing to private backends, server-level affinity, connection draining) | Two TLS hops, two sets of probes, duplicated WAF. Lock the gateway to your Front Door profile |
| Front Door + API Management | Edge WAF and caching in front of an API gateway. Works with every API Management tier | Restrict API Management to Front Door with the service tag and the `X-Azure-FDID` header check, or use a Private Link origin |
| Traffic Manager + Application Gateway | Multi-region HTTP where traffic must not pass through a shared global proxy, or where non-HTTP protocols share the same name. Each region has its own WAF | DNS-speed failover. No edge caching. Public gateway frontends are required because Traffic Manager needs internet-facing endpoints |
| Traffic Manager + Front Door + alternative path | A manual escape hatch for mission-critical workloads if Front Door itself is unavailable | High cost and complexity. Microsoft recommends disabling endpoint monitoring and switching manually. Most workloads should not build this |
| Application Gateway + internal load balancer | Layer 7 in front, layer 4 between tiers or in front of NVAs | Probe paths at both layers |
| Application Gateway for Containers behind Front Door | Global entry for multi-region AKS | Lock down the frontend. Decide which layer owns the WAF |

**Locking the origin to Front Door.** An origin that accepts traffic from anywhere lets attackers bypass your WAF. Use one of these:

1. Private Link origin (Premium), then disable public access on the origin.
2. For public origins, both of: allow inbound only from the `AzureFrontDoor.Backend` service tag, and check that the `X-Azure-FDID` header equals your profile's ID. The service tag alone is not enough, because it covers every customer's Front Door. On Application Gateway, check the header with a WAF custom rule. On App Service, use access restrictions.

## Head-to-head

### Front Door or Application Gateway?

They are not alternatives for most multi-region designs: Front Door picks the region, Application Gateway distributes inside it. The real question is whether you need one, the other, or both.

| Question | Points to |
| --- | --- |
| More than one region, internet clients | Front Door |
| Clients on private networks | Application Gateway |
| Backends are PaaS with built-in regional load balancing (App Service, Container Apps) | Front Door alone, with Private Link origins |
| Path-based routing to different private backends inside one virtual network | Application Gateway (behind Front Door if global) |
| Connection draining, or affinity to an individual server | Application Gateway |
| Edge caching, global WAF, traffic acceleration | Front Door |
| Non-HTTP listeners on the same entry point | Application Gateway TCP/TLS proxy or Load Balancer |
| Security policy requires the WAF inside your network boundary | Application Gateway |

> [!TRADEOFF]
> Front Door alone is cheaper and simpler than Front Door plus Application Gateway, and for PaaS origins it loses nothing. Adding Application Gateway buys in-network routing and control at the cost of a second hop, a second TLS termination, a subnet to manage and more places for health probes to disagree.

### Front Door or Traffic Manager?

| | Front Door | Traffic Manager |
| --- | --- | --- |
| In the data path | Yes, a reverse proxy | No, DNS only |
| Protocols | HTTP and HTTPS | Any |
| Failover | Per request, driven by probes from the edge | Next DNS lookup after probes fail and TTL expires |
| WAF, caching, TLS offload | Yes | No |
| Sees client IP | Yes, and forwards it in a header | Sees only the recursive resolver |
| Origin privacy | Private Link origins (Premium) | Endpoints must be public |
| Blast radius of a platform incident | Your whole entry point | Low. Cached DNS answers keep working for a while |

Choose Front Door for web workloads. Choose Traffic Manager for non-HTTP, for an end-to-end path with no shared proxy, or as the selector between two ingress stacks. Microsoft's guidance states plainly that Traffic Manager cannot fail over as fast as Front Door because of DNS caching and clients that ignore TTL.

### Application Gateway, Application Gateway for Containers, or in-cluster ingress?

| | Application Gateway v2 with AGIC | Application Gateway for Containers | In-cluster (application routing add-on, Istio) |
| --- | --- | --- | --- |
| Data plane | Azure-managed, in your subnet | Azure-managed, outside the cluster | Pods on your nodes |
| Configuration | Ingress resources translated to Azure Resource Manager updates | Gateway API and Ingress, native | Gateway API or Ingress |
| Convergence on pod change | Slower, through Resource Manager | Fast | Fast |
| WAF | WAF_v2 | WAF policy | None built in. Put a WAF in front |
| Shared with non-AKS backends | Yes | No | No |
| Static IP | Yes | No, FQDN | Yes |
| Cost | Gateway hours and capacity units | Consumption meters | Node capacity |

- Choose **Application Gateway for Containers** for new AKS ingress that should be Azure-managed. Microsoft's Application Gateway Ingress Controller (AGIC) documentation now points to it as the option to consider.
- Keep **Application Gateway v2 with AGIC** when one gateway must also front non-Kubernetes backends, or you need a capability Application Gateway for Containers lacks, such as a static IP address or TCP/TLS proxy listeners.
- Choose **in-cluster ingress** for cluster-local simplicity, internal services, or service mesh integration, and place Front Door or Application Gateway in front for WAF.

> [!CHANGED]
> The upstream Ingress NGINX project was retired, with maintenance ending in March 2026. Microsoft committed to critical security patches for the AKS application routing add-on's managed NGINX only through November 2026. New designs should use the application routing add-on's Gateway API implementation, Application Gateway for Containers, or the Istio add-on's Gateway API ingress. A design submitted today that relies on managed NGINX is already past its support window. See [Containers: AKS, Container Apps and more](#/containers).

## Multi-region failover behavior

Know what triggers failover, how long it takes and what the user sees. Recovery objectives for the whole workload are in [Disaster recovery strategies](#/dr-strategies).

| Service | What detects failure | What limits failover speed | What existing users experience |
| --- | --- | --- | --- |
| Front Door | HTTP(S) probes from edge PoPs to each origin. Health is judged over the last n samples (sample size and successful samples required) | Probe interval (30 seconds by default) and the sample settings. No DNS change is involved | New requests go to the next origin by priority, latency and weight. Front Door also makes a best-effort retry to another origin on connection failure. In-flight requests can fail |
| Traffic Manager | HTTP, HTTPS or TCP probes from Traffic Manager's probing locations | Probe interval (30 seconds, or 10 with fast probing), tolerated failures (0 to 9, default 3), then the DNS TTL on answers already cached | Clients keep using the failed endpoint until their cached answer expires. Clients and resolvers that ignore TTL take longer |
| Load Balancer global tier | Probes of regional load balancers every five seconds | Regional probe configuration | The anycast IP address does not change. Flows to the failed region break and reconnect to the next closest region |
| Application Gateway (regional) | Probes to pool members, default every 30 seconds with an unhealthy threshold of 3 | Probe settings | Only protects within a region. A zone failure is absorbed if the gateway and backends are zone redundant |
| Private DNS record change | Nothing. Azure Private DNS does not monitor health | Your detection and automation, plus record TTL | Depends entirely on your runbook |

Things reviewers should check:

- **What does the probe actually test?** A probe on `/` that returns 200 from a web server tells you nothing about the database behind it. A probe that checks every dependency can fail the whole region for one degraded optional service. Aim for a health endpoint that reflects "this stamp can serve its core transactions".
- **Can the probe reach the origin?** Front Door probes arrive from many PoPs with the user agent `Edge Health Probe` and must pass origin access rules and any regional WAF. Traffic Manager probes come from the internet and need the endpoint to answer on the public path. Application Gateway probes come from the gateway instances. Load Balancer probes come from `168.63.129.16`.
- **All-unhealthy behavior.** When every origin fails probes, Front Door sends traffic to all of them round-robin, and Traffic Manager returns all endpoints. A broken probe path therefore degrades gracefully, but it also hides the fact that failover no longer works.
- **Failback.** Automatic failback to a region whose data tier has not caught up causes more damage than the original failure. Priority routing fails back automatically when probes recover. If the data tier needs a manual step, make the health endpoint reflect it, or disable the origin until you are ready.
- **Capacity.** Failover only helps if the surviving region can take the load. Check autoscale limits and Application Gateway minimum instance counts in the secondary region.

## Internal-only and hybrid scenarios

### Global or cross-region routing for private workloads

There is no private equivalent of Front Door. The facts, as documented:

- Front Door has no private frontend. Its Private Link support is for the Front Door to origin connection only.
- The global tier of Load Balancer supports public frontends only and cannot have internal load balancers as backends.
- Traffic Manager routes traffic that originates from the public internet to internet-facing endpoints. Microsoft's FAQ says that if endpoints are inside a private network, or users make DNS requests from internal networks, you cannot use Traffic Manager to route that traffic.
- Azure Private DNS does not health-check records. It returns whatever address you configured.

That leaves these options for an application used only from corporate and Azure private networks:

| Option | How it works | Limits |
| --- | --- | --- |
| DNS record switch | One private name points at the active region's internal Application Gateway or internal load balancer. A runbook or pipeline changes the record on failover | No automatic detection. Recovery time is your detection time plus automation plus TTL. Simple and auditable |
| Regional gateway with cross-region backends | An Application Gateway with a private frontend lists backends in more than one region, reached over global virtual network peering or cross-region private endpoints. Its probes move traffic between regions | The gateway's region is a single point of failure and adds a hop. Pair it with a second gateway and a DNS switch |
| Multiple records and client retry | The private name returns the addresses of both regions. Clients with retry logic try the next address | Only works for clients that retry across addresses. Roughly even distribution, no priority |
| Existing global server load balancing | An on-premises or third-party DNS-based load balancer health-checks the private endpoints and answers internal DNS queries | Field experience, not a Microsoft-native pattern. Works well where the appliance already exists and can reach both regions. Adds a dependency on that platform |
| API Management Premium, multi-region, internal mode | Each region has a regional gateway | Microsoft states that in internal virtual network mode you must provide your own routing and load balancing across the regional gateways. You are back to one of the options above |
| Let the data tier lead | Stateless tiers run active-active in both regions with per-region names. Services with their own failover endpoints (for example a SQL failover group listener) handle the stateful part | Clients need to know two names, or you still need one of the options above for the front door |

> [!WARNING]
> Field experience: some designs use Traffic Manager with external endpoints set to "always serve traffic" to publish private addresses under a public DNS name. Health checks are disabled in that mode, so it is only a manual switch, the clients must resolve a public name, and it contradicts the Microsoft FAQ's stated scope. Prefer a private DNS record switch that you control.

For private workloads, be honest about the recovery time objective. A DNS-switch design with a tested runbook has a recovery time measured in minutes, not seconds, and that is usually acceptable for internal applications. Say so in the design instead of implying automatic failover that does not exist.

### When internet ingress must arrive through a central or on-premises firewall

Some organizations require that all internet-facing traffic enters through a central firewall, which may be an NVA or Azure Firewall in a hub, or a perimeter on-premises. This changes several assumptions.

**Front Door may not be allowed, or may sit in front of the perimeter instead of in front of Azure.** A Front Door Premium Private Link origin goes straight from Microsoft's edge to your origin and does not pass through your hub firewall. If the mandate is "inspect all ingress on our firewall", that path violates it, even though it is private. Options: get the Front Door WAF accepted as the inspection point for HTTP ingress, or use a public origin that is the firewall's public IP address with a destination NAT rule to an Application Gateway behind it.

**Destination NAT hides the client.** A firewall that publishes an application by destination NAT also source-NATs the traffic, so everything behind it sees the firewall's address. An Application Gateway WAF behind the firewall cannot rate-limit or geo-filter by client address unless an upstream layer 7 hop (Front Door, or a reverse proxy at the perimeter) inserts a forwarded header and the WAF rules use it. Azure Firewall does not inspect inbound HTTP(S) payloads in this role: it is a layer 4 gate, so the WAF still has to exist somewhere.

**Application Gateway and forced tunneling.** This is the most common breakage.

- On the default deployment tier, Application Gateway v2 needs its management traffic to go directly to the internet. A user-defined route sending `0.0.0.0/0` to a firewall or on-premises is not supported on the gateway subnet.
- A default route learned over Border Gateway Protocol (BGP) from ExpressRoute or VPN has the same effect. It silently breaks the control plane and shows up as provisioning failures, `InternalServerError`, and missing metrics. Fix it with a route table on the gateway subnet that sends `0.0.0.0/0` to the internet, or by disabling BGP route propagation on that subnet.
- With a public frontend and a default route pointing at a firewall, replies to internet clients would leave by a different path than the requests arrived on. That asymmetric path is dropped by stateful firewalls.
- The supported way to combine Application Gateway with a default route to a firewall is the **Network Isolated** deployment tier (private Application Gateway deployment). It removes the public IP requirement, allows a deny-all outbound NSG rule and allows `0.0.0.0/0` to a virtual appliance. It is the right choice when ingress arrives privately from the firewall or from on-premises. Known limits: no Private Link configuration on the gateway, and backends that are private endpoints reached over global virtual network peering are not supported.
- Sending gateway-to-backend traffic through a firewall with more specific routes is supported on any tier. Make the return path symmetric with a matching route on the backend subnet. If the firewall is Azure Firewall Premium with intrusion detection, remember it treats the gateway subnet as an internal source unless you adjust the private ranges.

**If ingress terminates on-premises.** When the public endpoint is in an on-premises perimeter and traffic then crosses ExpressRoute or VPN to Azure, Azure sees a private client. Use a private Application Gateway frontend or an internal load balancer. Latency includes the hairpin through the perimeter, and your Azure availability now depends on that perimeter and the WAN. Record both in the reliability analysis. Topology and inspection options are in [Network topology: hub-spoke and Virtual WAN](#/network-topology), [Hybrid connectivity](#/hybrid-connectivity) and [Network security and inspection](#/network-security).

```mermaid
flowchart LR
  user["Internet client"] --> fw["Central firewall (DNAT and SNAT)"]
  fw --> agw["Application Gateway WAF_v2, private frontend, Network Isolated tier"]
  agw --> app["Private backends"]
  agw -->|"Default route for outbound traffic"| fw
```

> [!WARNING]
> If a design shows an Application Gateway v2 in a spoke that receives a default route from the hub or from on-premises, ask which deployment tier it uses and what the effective routes on the gateway subnet are. "It worked in the sandbox" usually means the sandbox had no forced tunneling.

## Session affinity, probes, TLS and cost

### Session affinity

| Service | Mechanism | Granularity |
| --- | --- | --- |
| Front Door | Cookie-based session affinity | Keeps a user on the same origin (typically a region or stamp) |
| Application Gateway | Gateway-managed cookie | The same backend server |
| Application Gateway for Containers | Gateway-managed cookie, configured through a Kubernetes policy resource | The same backend pod |
| Load Balancer | Source IP hash (two-tuple or three-tuple) | Backend instance, per client IP |
| Traffic Manager | None | Not applicable |

Affinity is a workaround for server-side state. Every affinity setting makes failover and scale-in more disruptive. Prefer externalized session state and treat affinity in a new design as a finding to discuss.

### Health probe defaults

| Service | Protocols | Default interval | Healthy means | Unhealthy after |
| --- | --- | --- | --- | --- |
| Front Door | HTTP, HTTPS (gRPC probes in preview) | 30 seconds | HTTP 200 only | Fewer than the required successes in the sample window |
| Application Gateway | HTTP, HTTPS (TCP, TLS for proxy listeners) | 30 seconds | Status 200 to 399 by default | 3 consecutive failures by default |
| Traffic Manager | HTTP, HTTPS, TCP | 30 seconds (10 optional) | HTTP 200, or configured ranges | Tolerated failures plus one (default 3 tolerated) |
| Load Balancer | TCP, HTTP, HTTPS | Set per probe | TCP connect, or HTTP 200 | Configured threshold for timeouts. An explicit non-200 HTTP response marks the instance down immediately |

### TLS policy

- Front Door: TLS 1.2 minimum with TLS 1.3 enabled. TLS 1.0 and 1.1 are not supported. Standard and Premium let you choose a predefined or custom cipher suite policy per domain. Managed certificates rotate automatically only when the custom domain's CNAME points directly at the Front Door endpoint. Otherwise bring your own certificate from Key Vault.
- Application Gateway: set the policy explicitly. Use `AppGwSslPolicy20220101` or a CustomV2 policy to get TLS 1.3. Old and new policy families cannot be mixed on one gateway. Backend certificates from a private CA are supported.
- Mutual TLS from clients: Front Door Premium, Application Gateway v2 and Application Gateway for Containers support it.

### Cost model summary

| Service | Fixed part | Variable part | Cost surprises |
| --- | --- | --- | --- |
| Front Door | Profile base fee (Premium higher) | Requests, egress to clients, edge-to-origin transfer | Probe traffic and bot traffic count as requests. Premium chosen only for one feature |
| Application Gateway v2 | Hourly fixed charge | Capacity units | High minimum instance counts, one gateway per application instead of shared listeners |
| Application Gateway for Containers | Per its meters | Per its meters | Many frontends |
| Traffic Manager | Per endpoint monitored | DNS queries | Very low TTL, fast probing |
| Load Balancer | Rules | Data processed | Many rules across many small load balancers |
| DDoS Network Protection | Plan fee covering 100 public IP addresses | Overage per IP | Multiple plans in one tenant when one could be shared |

Sharing one Application Gateway or one Front Door profile across applications is the main lever. Balance it against blast radius and ownership. More levers are in [Cost levers by service](#/cost-by-service).

## Common mistakes

- **Front Door proposed for an internal application.** It cannot serve private clients.
- **Origin left open.** Front Door in front, but App Service or Application Gateway still accepts traffic from any source. The WAF is optional for attackers.
- **Service tag without the header check.** `AzureFrontDoor.Backend` allows every Front Door customer.
- **Traffic Manager described as instant failover.** State the probe and TTL arithmetic, and test with a real client.
- **Traffic Manager in front of Front Door "for resilience" with monitoring on.** Microsoft's pattern for an alternative ingress path recommends manual switching, and recommends against building it at all for most workloads.
- **Application Gateway in a subnet with a propagated default route.** See forced tunneling above.
- **Autoscale minimum of zero on a production gateway.** High availability is retained, but the first surge waits minutes for instances.
- **WAF left in detection mode**, or exclusions so broad that the managed rules no longer apply.
- **Two WAFs with no stated reason**, each tuned by nobody.
- **Probe hits a static page.** Failover never triggers when the application is down but the web server is up.
- **Host header rewritten at each hop** without checking redirects, cookies and identity provider reply URLs.
- **Basic or v1 SKUs, classic Front Door or classic CDN in a new design.** All are retired or on a retirement path.
- **Standard Front Door chosen, then Private Link or managed rules needed.** Decide the tier from the security requirements, not the price.
- **Source IP persistence on Load Balancer behind a NAT device**, sending most users to one instance.
- **Single Private Link origin region** for a multi-region Front Door Premium design.

> [!REVIEW]
> Questions to ask about any ingress design:
> - Where do clients come from: internet, corporate network, partner networks, other Azure tenants? Is any of that expected to change?
> - Is every protocol HTTP(S)? What about administrative, file transfer or messaging endpoints?
> - Which hop terminates TLS, which certificate does it present, and is traffic re-encrypted to the backend?
> - Where is the WAF, is it in prevention mode, which rule set version, and who tunes it?
> - Can anyone reach the origin without passing through the WAF? Show the access restriction.
> - What does each health probe test, from where, and what happens when all backends fail it?
> - What is the measured failover time, and was it tested with production-like DNS caching?
> - Does failback happen automatically, and is the data tier ready when it does?
> - Is there a default route on any ingress subnet? What are the effective routes on the Application Gateway subnet?
> - Which SKU, tier and deployment tier, and are any components retired or in preview?
> - If Front Door is unavailable, what is the plan? "Accept the risk" is a valid answer if it is written down.
> - Can the surviving region carry full load, including gateway capacity?

## Decision trees

{{tree:load-balancer-selection}}

For what protects an internet-facing application end to end, use the edge protection tree:

{{tree:edge-protection}}

All trees are listed in [all decision trees](#/trees).

## Sources

- [Load balancing options](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/load-balancing-overview)
- [Comparison between Azure Front Door and Azure CDN services](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-cdn-comparison)
- [Azure Front Door (classic) retirement FAQ](https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq)
- [Secure your origin with Private Link in Azure Front Door Premium](https://learn.microsoft.com/en-us/azure/frontdoor/private-link)
- [Secure traffic to Azure Front Door origins](https://learn.microsoft.com/en-us/azure/frontdoor/origin-security)
- [Health probes in Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/health-probes)
- [Traffic routing methods to origin in Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/routing-methods)
- [What is a rule set in Azure Front Door?](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-rules-engine)
- [Edge Actions in Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/edge-actions)
- [Caching with Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [End-to-end TLS with Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/end-to-end-tls)
- [Azure Front Door billing](https://learn.microsoft.com/en-us/azure/frontdoor/billing)
- [Frequently asked questions for Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-faq)
- [Reliability in Azure Front Door](https://learn.microsoft.com/en-us/azure/reliability/reliability-front-door)
- [Global routing redundancy for mission-critical web applications](https://learn.microsoft.com/en-us/azure/architecture/guide/networking/global-web-applications/overview)
- [What is Azure Application Gateway v2?](https://learn.microsoft.com/en-us/azure/application-gateway/overview-v2)
- [Application Gateway v1 retirement](https://learn.microsoft.com/en-us/azure/application-gateway/v1-retirement)
- [Application Gateway deployment tiers](https://learn.microsoft.com/en-us/azure/application-gateway/deployment-tier)
- [Private Application Gateway deployment](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-private-deployment)
- [Application Gateway infrastructure configuration](https://learn.microsoft.com/en-us/azure/application-gateway/configuration-infrastructure)
- [Scaling and zone-redundant Application Gateway v2](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-autoscaling-zone-redundant)
- [Application Gateway health probes overview](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-probe-overview)
- [Application Gateway TLS policy overview](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-ssl-policy-overview)
- [Application Gateway TCP/TLS proxy overview](https://learn.microsoft.com/en-us/azure/application-gateway/tcp-tls-proxy-overview)
- [What is Application Gateway for Containers?](https://learn.microsoft.com/en-us/azure/application-gateway/for-containers/overview)
- [What is Application Gateway Ingress Controller?](https://learn.microsoft.com/en-us/azure/application-gateway/ingress-controller-overview)
- [Ingress in Azure Kubernetes Service](https://learn.microsoft.com/en-us/azure/aks/concepts-network-ingress)
- [Traffic Manager routing methods](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-routing-methods)
- [Traffic Manager endpoint monitoring](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-monitoring)
- [Traffic Manager frequently asked questions](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-faqs)
- [Traffic Manager Linked Records overview](https://learn.microsoft.com/en-us/azure/dns/dns-traffic-manager-linked-records)
- [Azure Load Balancer SKUs](https://learn.microsoft.com/en-us/azure/load-balancer/skus)
- [Global load balancer](https://learn.microsoft.com/en-us/azure/load-balancer/cross-region-overview)
- [Gateway Load Balancer](https://learn.microsoft.com/en-us/azure/load-balancer/gateway-overview)
- [High availability ports overview](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-ha-ports-overview)
- [Azure Load Balancer health probes](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-custom-probe-overview)
- [Default outbound access in Azure](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access)
- [Azure CDN from Edgio retirement FAQ](https://learn.microsoft.com/en-us/azure/cdn/edgio-retirement-faq)
- [Azure CDN Standard from Microsoft (classic) retirement FAQ](https://learn.microsoft.com/en-us/azure/cdn/classic-cdn-retirement-faq)
- [Azure Web Application Firewall on Azure Front Door](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/afds-overview)
- [Azure Web Application Firewall on Application Gateway](https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/ag-overview)
- [Web Application Firewall DRS and CRS rule groups and rules](https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/application-gateway-crs-rulegroups-rules)
- [Application (layer 7) DDoS protection](https://learn.microsoft.com/en-us/azure/web-application-firewall/shared/application-ddos-protection)
- [Azure DDoS Protection tier comparison](https://learn.microsoft.com/en-us/azure/ddos-protection/ddos-protection-sku-comparison)
- [Azure Firewall and Application Gateway for virtual networks](https://learn.microsoft.com/en-us/azure/architecture/example-scenario/gateway/firewall-application-gateway)
- [Multi-region load balancing with Traffic Manager and Application Gateway](https://learn.microsoft.com/en-us/azure/architecture/high-availability/traffic-manager-application-gateway)
- [Configure Front Door in front of Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/front-door-api-management)
- [Deploy an Azure API Management instance to multiple Azure regions](https://learn.microsoft.com/en-us/azure/api-management/api-management-howto-deploy-multi-region)
