# DNS design

This page helps you choose a name resolution design for Azure and hybrid networks: where private DNS zones live, where resolvers sit, who forwards to whom, and how that behaves during a failover. It is the companion to [Private connectivity to PaaS](#/private-connectivity), because a private endpoint with wrong DNS is a private endpoint that is not used.

## The decision in one minute

1. **Pick one authority for resolution from Azure.** Either Azure resolves first and forwards corporate names to on-premises (Azure-centric), or on-premises resolves first and forwards Azure names to Azure (on-premises-centric). A mix of both is the main cause of private endpoint incidents.
2. **Prefer Azure-centric for anything that must survive loss of the WAN or the on-premises datacenter.** Otherwise every lookup made by an Azure workload depends on a network and a DNS service outside Azure.
3. **Host `privatelink` zones once, centrally,** and let Azure Policy register records. Per-workload copies of the same zone give different answers to different clients.
4. **Use Azure DNS Private Resolver** as the bridge between Azure-provided DNS and everything else, in a virtual network (not inside a Virtual WAN hub), one per region.
5. **On-premises forwarders target the public zone name** (for example `blob.core.windows.net`), not the `privatelink` name, and point at a resolver inbound endpoint.
6. **Decide what happens in a disaster before it happens.** Azure Private DNS does not health-check or fail over records.

## Components at a glance

| Component | What it does | Scope | Failure domain | Cost model |
| --- | --- | --- | --- | --- |
| Azure DNS public zones | Authoritative hosting for internet-facing domains | Global | Global anycast name servers | Per zone and per query |
| Azure Private DNS zones | Authoritative private zones, resolvable only from linked virtual networks | Global resource, linked per virtual network | Global, resilient to a region outage | Per zone and per query |
| Azure-provided DNS (`168.63.129.16`) | Default recursive resolver for a virtual network. Answers from linked private zones, then public DNS | Per virtual network, reachable only from inside Azure | Platform | Included |
| DNS Private Resolver | Managed inbound and outbound endpoints that connect Azure-provided DNS with on-premises and other DNS servers | Regional, in one virtual network | Zone-redundant in regions with availability zones. Regional otherwise | Per endpoint and per forwarding ruleset |
| Azure Firewall DNS proxy | The firewall answers DNS for clients and forwards to Azure DNS or configured servers | Per firewall | Same as the firewall | Included with the firewall |
| Custom DNS servers | Domain controllers or other DNS servers set on the virtual network | Wherever you run them | Yours | Virtual machines and operations |
| DNS resolver policy | Filters and logs DNS queries per virtual network, with an optional Microsoft threat intelligence domain list | Regional, linked to virtual networks | Platform | See Azure DNS pricing |
| Traffic Manager | DNS-based global load balancing for public endpoints | Global | Non-regional | Per query and per endpoint |

## The options

### Azure DNS public zones

- **Best fit:** Hosting internet-facing domains next to the resources they point at, with records managed as code and role-based access control.
- **Avoid when:** You need to buy a domain (Azure DNS hosts zones, it is not a registrar) or need features of a specialist managed DNS provider.
- **Pros:** Anycast name servers, four per zone. Alias records point at Azure resources such as a public IP address, Front Door or Traffic Manager, follow address changes automatically, and work at the zone apex. DNSSEC zone signing is supported for public zones.
- **Cons and trade-offs:** No private views: split-horizon needs a separate private zone with the same name.
- **Gotchas:** Dangling CNAME records to deleted App Service, Front Door or storage endpoints enable subdomain takeover. Alias records and resource locks reduce the risk. Review who can edit production zones.
- **Cost model:** A charge per hosted zone and per million queries.
- **Reliability:** A global service. Records for Front Door and Traffic Manager behavior are covered in [Load balancing and application delivery](#/load-balancing).

### Azure Private DNS zones

- **Best fit:** `privatelink` zones for private endpoints, private names for workloads, and auto-registered virtual machine names.
- **Avoid when:** You need conditional forwarding or recursion. A zone only answers for its own records. Forwarding is the resolver's job.
- **Pros:** No servers. A global resource that every region can link to. Integrates with private endpoints through DNS zone groups, which create and delete records with the endpoint.
- **Cons and trade-offs:** No health checks, no weighted or failover records, no query logging on the zone itself. Split-brain is easy to create because zone names are not unique across subscriptions.
- **Gotchas:**
  - A zone answers only clients whose query reaches Azure-provided DNS from a virtual network linked to that zone. A link on the spoke does nothing if the spoke sends its queries to a resolver in the hub: the hub (or resolver) network needs the link.
  - A virtual network cannot link to two zones with the same name, and there can be only one link between a given zone and virtual network.
  - Once a `privatelink` zone is linked, it is authoritative for every name under it. A resource of that service type with no record in your zone returns NXDOMAIN unless fallback to internet is enabled. See below.
  - Auto-registration is for virtual machines only (the primary network interface, A records). A virtual network can have only one registration zone.
- **Cost model:** Per zone and per query. Small compared to the endpoints.
- **Reliability:** Zone data is replicated globally and remains resolvable during a regional outage. Changing records is your job.

**Documented limits** (confirm before a large rollout):

| Limit | Value |
| --- | --- |
| Private DNS zones per subscription | 1,000 |
| Record sets per zone | 25,000 |
| Virtual network links per zone | 1,000 |
| Virtual network links with auto-registration per zone | 100 |
| Private zones a virtual network can link to | 1,000 |
| Registration zones per virtual network | 1 |

**Fallback to internet.** A virtual network link can set the resolution policy `NxDomainRedirect` (portal: "Enable fallback to internet"). When a query in a Private Link zone finds no record, Azure retries it against public DNS instead of returning NXDOMAIN. It applies only to Private Link zones. Use it when a zone is linked but not every resource of that type has a private endpoint in your environment, for example a partner's storage account or a resource whose endpoint lives in another tenant.

> [!TRADEOFF]
> Fallback to internet removes a class of outages and also removes a guardrail. Without it, a missing record fails loudly. With it, a missing record silently resolves to the public address, and on a forced-tunnel network the traffic then takes the default route. Enable it deliberately, on the links where cross-tenant or mixed access is expected, and monitor for public answers.

### DNS Private Resolver

A managed service that replaces DNS forwarder virtual machines. It has two halves:

- **Inbound endpoint:** a private IP address in a dedicated subnet. Anything that can route to it (on-premises servers, other virtual networks) can send queries, which are resolved as if they came from the resolver's virtual network: linked private zones first, then public DNS.
- **Outbound endpoint and forwarding rulesets:** a ruleset is a list of domain suffixes and target DNS servers. Linked to a virtual network, it makes Azure-provided DNS in that network forward matching names (for example `corp.example.com`) through the outbound endpoint to on-premises DNS.

Labeled view:

- **Best fit:** Any hybrid environment with private endpoints. Replacing forwarder virtual machines. Virtual WAN designs, where it sits in a spoke.
- **Avoid when:** There is no hybrid resolution need and every virtual network can link directly to the zones it needs.
- **Pros:** No servers to patch. Zone-redundant in regions with availability zones at no extra cost. Conditional forwarding without touching virtual network DNS settings.
- **Cons and trade-offs:** Regional, so multi-region needs more than one. Billed per endpoint and ruleset whether busy or idle. No general-purpose features such as custom response policies or caching controls.
- **Gotchas:**
  - It lives in a virtual network. It cannot be deployed inside a Virtual WAN hub. In Virtual WAN, put it in a shared-services spoke connected to the hub (Microsoft calls this a virtual hub extension). In hub-and-spoke, the hub or a shared-services spoke both work.
  - Each endpoint needs its own subnet, delegated to `Microsoft.Network/dnsResolvers`, between /28 and /24. Nothing else can use those subnets.
  - A ruleset rule cannot target `168.63.129.16`. To send a name to Azure DNS in another network, target that network's inbound endpoint.
  - Do not link a ruleset that forwards to an inbound endpoint to the virtual network that hosts that same inbound endpoint. That creates a resolution loop.
  - It is not supported in virtual networks with encryption enabled.
- **Cost model:** A monthly charge per inbound endpoint, per outbound endpoint and per ruleset. Check the Azure DNS pricing page for query-related charges.
- **Reliability:** Zone-redundant where zones exist. For regional failure, deploy a resolver per region and list both inbound endpoints as forwarder targets.

**Documented limits:**

| Limit | Value |
| --- | --- |
| Resolvers per virtual network | 1, in the same region as the network |
| Inbound endpoints per resolver | 5 |
| Outbound endpoints per resolver | 5 |
| Rules per forwarding ruleset | 1,000 |
| Virtual network links per ruleset | 500, same region |
| Rulesets per virtual network | 1 |
| Target DNS servers per rule | 6 |
| Queries per second per endpoint | 10,000 |

**Centralized or distributed?** Microsoft documents two ways to use a resolver in hub-and-spoke.

| | Centralized | Distributed |
| --- | --- | --- |
| Spoke DNS setting | Custom DNS pointing at the hub's inbound endpoint (or at a firewall DNS proxy in front of it) | Azure-provided default |
| Private zone links | Only to the hub or resolver network | To every spoke that needs the zone |
| Forwarding to on-premises | Ruleset linked to the hub | Ruleset linked to every spoke |
| Strength | One place to link zones. Works with Virtual WAN and with firewall DNS proxy. Consistent answers | No extra hop for Azure names. Spokes keep working if the hub resolver has a problem |
| Weakness | Every lookup depends on the resolver and the path to it | Links to manage per spoke, and the 500-link ruleset limit |

Field experience: centralized is the usual enterprise choice because it gives one resolution path to reason about. Use distributed for isolated landing zones that should not depend on the hub.

### Azure Firewall DNS proxy

With DNS proxy enabled, clients use the firewall's private address as their DNS server and the firewall forwards to Azure DNS or to DNS servers you configure in the firewall policy.

- **Best fit:** Any design that uses FQDN-based network rules, which require it. It makes the firewall and the client resolve a name to the same address, which FQDN filtering depends on. It also gives DNS query visibility in firewall logs.
- **Avoid when:** There is no firewall in the path anyway.
- **Gotchas:**
  - The firewall resolves from its own network. Private zones must be resolvable from where the firewall sends queries: linked to the hub virtual network, or reached through a resolver inbound endpoint set as the firewall's DNS server.
  - A Virtual WAN secured hub cannot be linked to private DNS zones. Point the firewall policy's DNS servers at a resolver inbound endpoint in a spoke whose virtual network is linked to the zones.
  - The proxy caches answers: positive answers for up to one hour and negative answers for up to 30 minutes, within record time to live (TTL). After changing a record during failover, cached answers can persist.
- **Cost model:** No separate charge.
- **Reliability:** DNS now depends on the firewall. Size and monitor accordingly.

### Custom DNS servers on virtual networks

A virtual network (or a network interface) can list DNS servers to use instead of Azure-provided DNS.

- **Best fit:** Pointing spokes at a resolver inbound endpoint or firewall DNS proxy. Active Directory-joined workloads that need domain controllers for dynamic updates and service records.
- **Avoid when:** The target is a DNS server on the far side of a WAN and there is an alternative.
- **Gotchas:**
  - Changing the setting does not reach running virtual machines until they restart or renew their lease. Injected platform services often need a restart too (Application Gateway is one).
  - A custom DNS server in Azure must forward unknown names to `168.63.129.16`, or private zones and Azure-internal names stop resolving. That address is reachable only from inside an Azure virtual network: an on-premises server cannot forward to it.
  - Services injected into the network (Azure Kubernetes Service, App Service with virtual network integration, Application Gateway, SQL Managed Instance) use the same setting. Check each one's required public and private names resolve.

### DNS resolver policy

The documentation now calls this feature DNS resolver policy (its Learn URL still uses the earlier name, DNS security policy). It is linked to virtual networks in the same region (one policy per virtual network, many virtual networks per policy) and applies allow, block or alert rules to DNS queries based on domain lists. It can log queries to a storage account, Log Analytics workspace or Event Hubs, and can use a Microsoft-managed threat intelligence domain list.

- **Best fit:** DNS query logging for virtual networks, which Azure otherwise lacks. Blocking known malicious domains and detecting compromised hosts. Finding which workloads still resolve public addresses for private-link names during a migration.
- **Gotchas:** Field experience: in a centralized design, think about where queries actually enter Azure DNS. If spokes send queries to a resolver or firewall, link the policy where it will see the traffic you care about, and test that the logs show the original client.

### DNSSEC

Azure DNS supports DNSSEC signing for public zones. The documentation is specific to Azure Public DNS. Do not assume DNSSEC signing for private zones.

## How private endpoint resolution works

When a resource gets its first private endpoint, Microsoft changes the resource's public DNS record into a CNAME chain through a `privatelink` name:

- `account.blob.core.windows.net` is a CNAME to `account.privatelink.blob.core.windows.net`.
- From the internet, the `privatelink` name resolves onward to the public address. Public resolution never reveals the private address.
- From a virtual network linked to a private zone named `privatelink.blob.core.windows.net`, the same name resolves to the A record in that zone: the endpoint's private address.

Rules that follow from this:

- Clients always use the original name. Connecting to the `privatelink` name or the IP address fails certificate validation.
- The private zone must have the exact recommended name for the service. A selection:

| Service | Private zone | Public zone to forward from on-premises |
| --- | --- | --- |
| Blob Storage | `privatelink.blob.core.windows.net` | `blob.core.windows.net` |
| Azure SQL Database | `privatelink.database.windows.net` | `database.windows.net` |
| Key Vault | `privatelink.vaultcore.azure.net` | `vault.azure.net` |
| App Service and Functions | `privatelink.azurewebsites.net` | `azurewebsites.net` (the Kudu `scm` name needs a record too) |
| Container Registry | `privatelink.azurecr.io`, plus regional data endpoint names | `azurecr.io` |
| Foundry IQ (Azure AI Search) | `privatelink.search.windows.net` | `search.windows.net` |
| Microsoft Foundry and Azure OpenAI | `privatelink.cognitiveservices.azure.com`, `privatelink.openai.azure.com`, `privatelink.services.ai.azure.com` | `cognitiveservices.azure.com`, `openai.azure.com`, `services.ai.azure.com` |
| Service Bus and Event Hubs | `privatelink.servicebus.windows.net` (newer partitioned namespaces also use `privatelink.servicebus.azure.net` or `privatelink.eventhubs.azure.net`) | `servicebus.windows.net` and the matching newer zones |
| API Management | `privatelink.azure-api.net` | `azure-api.net` |
| Azure Kubernetes Service private cluster | `privatelink.{regionName}.azmk8s.io` | `{regionName}.azmk8s.io` |
| Container Apps environment | `privatelink.{regionName}.azurecontainerapps.io` | `{regionName}.azurecontainerapps.io` |

The full list is long and changes. Use the Microsoft table, not memory.

### Central zones or per-workload zones?

| | Central zones in the connectivity subscription | Zones per workload or per spoke |
| --- | --- | --- |
| Consistency | One answer for every client | Different clients can get different answers for the same name |
| On-premises resolution | One resolver sees everything | The resolver's network must be linked to every local zone, and same-name zones cannot both be linked |
| Record lifecycle | Azure Policy creates the DNS zone group on each endpoint | Each team manages its own |
| Permissions | Workload teams need none on the zones | Teams own zones |
| Risk | A central mistake affects everyone | Sprawl and shadowing |

Choose central zones. This is the Cloud Adoption Framework position: zones in the connectivity subscription, a `DeployIfNotExists` policy to create the zone group on every private endpoint, and a deny policy for `privatelink` zones elsewhere. Per-workload zones are reasonable only for fully isolated environments that will never share a resolver with the rest, such as a sandbox.

## Hybrid DNS patterns compared

| | Azure-centric | On-premises-centric | Mixed or transitional |
| --- | --- | --- | --- |
| Virtual network DNS setting | Resolver inbound endpoint or firewall DNS proxy (or Azure default with ruleset links) | On-premises DNS servers, or domain controllers that forward on-premises | Varies by spoke |
| Who resolves Azure names for Azure workloads | Azure DNS, directly | On-premises DNS, which forwards back to Azure | Depends on the spoke |
| Who resolves corporate names for Azure workloads | On-premises DNS through the outbound endpoint and ruleset | On-premises DNS directly | Depends on the spoke |
| On-premises clients reaching private endpoints | Conditional forwarders for public service zones to the inbound endpoint | Same | Same, if configured |
| Dependency for Azure-to-Azure lookups | Azure only | WAN plus on-premises DNS | Unclear, which is the problem |
| Behavior when the WAN or on-premises DNS is down | Azure names keep resolving. Corporate names fail | Everything fails once caches expire | Some spokes fail |
| Risk of silently bypassing private endpoints | Low | High. Depends on a forwarder existing for every service zone | Highest |
| Operational owner | Cloud network team, with forwarders maintained on-premises | On-premises DNS team | Nobody clearly |
| Best fit | Default for new and mature landing zones | Small Azure footprint treated as a datacenter extension, with strong central DNS operations | Only as a planned, time-boxed migration state |

### Pattern 1: Azure-centric

Azure workloads ask Azure. On-premises asks Azure only for Azure service names.

```mermaid
flowchart LR
  vm["Azure workload"] --> res["Resolver inbound endpoint or firewall DNS proxy"]
  res --> adns["Azure DNS with linked private zones"]
  res --> rule["Outbound endpoint and forwarding ruleset"]
  rule --> onp["On-premises DNS (corporate zones)"]
  cli["On-premises client"] --> onp
  onp -->|"Conditional forwarders for public service zones"| res
```

How it works:

- Central `privatelink` zones are linked to the virtual network that hosts the resolver (and the firewall's network, if the firewall resolves through Azure DNS directly).
- Spokes use the inbound endpoint or the firewall DNS proxy as their DNS server. In the distributed variant, spokes keep the Azure default and link to the zones and the ruleset.
- A forwarding ruleset sends corporate domains to on-premises DNS servers.
- On-premises DNS has a conditional forwarder for each public service zone in use, such as `blob.core.windows.net`, `database.windows.net` and `vault.azure.net`, pointing at the inbound endpoint address. Not the `privatelink` names.

Why forward the public zone: the on-premises server receives a query for `account.blob.core.windows.net`. If only `privatelink.blob.core.windows.net` were forwarded, the server would first resolve the original name itself on the internet, and depending on how it chases the CNAME, it may never consult the forwarder. Forwarding the public zone sends the whole question to Azure, which follows the chain from a network linked to the private zone.

Consequences to accept:

- Every on-premises query for that public zone goes to Azure, including names of resources that are not yours. Azure answers those with public addresses, unless they also have private endpoints elsewhere, in which case see fallback to internet.
- On-premises needs a forwarder per service zone. A new service type means a new forwarder. Automate or document the list.

### Pattern 2: on-premises-centric

Everything asks on-premises first. On-premises forwards Azure names to Azure.

```mermaid
flowchart LR
  vm["Azure workload"] -->|"Custom DNS, across the WAN"| onp["On-premises DNS"]
  cli["On-premises client"] --> onp
  onp -->|"Forwarder exists for the public service zone"| inb["Resolver inbound endpoint"]
  inb --> adns["Azure DNS with linked private zones"]
  onp -->|"No forwarder: resolves on the internet"| pub["Public IP answer"]
```

How it works:

- Virtual networks list on-premises DNS servers (or domain controllers in Azure that forward to them) as custom DNS.
- On-premises DNS has conditional forwarders for Azure public service zones, pointing at a resolver inbound endpoint in Azure whose network is linked to the private zones.

Consequences. State these explicitly in any review where this pattern is proposed:

- **Every lookup depends on the WAN and on-premises DNS.** An Azure application resolving an Azure storage account sends the query across ExpressRoute or VPN, and the answer comes back by way of a forwarder into Azure. Latency is added to each uncached lookup.
- **Availability and disaster recovery dependency.** If the WAN or on-premises DNS is unavailable, Azure workloads cannot resolve anything once caches expire, including purely Azure-to-Azure dependencies. A workload designed to survive loss of the on-premises datacentre will not survive it with this DNS design. Platform services injected into the network inherit the same dependency.
- **Silent bypass of private endpoints.** If on-premises DNS has no forwarder for a service zone (a newly adopted service, a missed zone, a forwarder removed during cleanup), it resolves the name on the internet and returns the public address. Nothing errors. The traffic follows the default route: through the central firewall or the on-premises perimeter to the public endpoint if allowed, or it fails if public access is disabled. Either way the private endpoint is not used and the logs on the private side show nothing.
- **Azure-only names do not resolve.** Auto-registered virtual machine names and any private zone not covered by a forwarder are invisible.
- **Change coupling.** Every new Azure service type needs a change on on-premises DNS before a workload can go live.

Mitigations if you must keep it: place DNS servers or domain controllers in Azure in each region so lookups do not cross the WAN, have those servers forward Azure service zones straight to `168.63.129.16` or the local inbound endpoint, monitor for public answers to private-link names, and maintain the forwarder list as code. At that point you have largely built pattern 1.

> [!WARNING]
> "It resolves from my laptop on VPN" does not test this pattern. Test from the workload's own subnet, and check the answer is the private address, not just that an answer came back.

### Pattern 3: mixed or transitional

Different spokes resolve differently. This is rarely designed. It accumulates.

```mermaid
flowchart TD
  a["Spoke A: Azure default DNS"] --> za["Local copy of a privatelink zone"]
  b["Spoke B: custom DNS to on-premises"] --> onp["On-premises DNS"]
  c["Spoke C: resolver inbound endpoint"] --> zc["Central privatelink zone"]
  onp -->|"Forwarder exists"| zc
  onp -->|"Forwarder missing"| pub["Public IP answer"]
```

Typical failure modes:

- The same FQDN returns a private address in one spoke, a different private address in another, and a public address in a third.
- A private endpoint's record is registered in a local zone copy, so only that spoke can resolve it. Everyone else, including on-premises, gets NXDOMAIN or the public address.
- Two zones with the same name exist. The resolver's network can link to only one, so some records are permanently invisible centrally.
- A spoke was switched to custom DNS but its virtual machines were never restarted, so half the fleet uses old settings.
- Forwarding loops: on-premises forwards a zone to Azure, and an Azure ruleset forwards the same zone back.
- A firewall using DNS proxy resolves a name differently from the client, so FQDN rules match the wrong address.

How to detect it:

- Inventory DNS server settings on every virtual network with Azure Resource Graph, and group by value.
- List all private DNS zones across subscriptions and look for duplicate names. List the virtual network links of each.
- List private endpoints that have no DNS zone group, or whose zone group points at a non-central zone.
- From a test host in each spoke, each region and on-premises, resolve the same set of known private endpoint names and compare the answers.
- Turn on query logging (DNS resolver policy, firewall DNS proxy logs, or on-premises DNS logs) and search for public address answers to names that have private endpoints.

How to converge:

1. Choose the target pattern and write it down, including which names on-premises forwards.
2. Build the central zones, resolver and policies first.
3. Migrate records from local zones into the central ones, then unlink and delete the local zones.
4. Move spokes in waves: change the DNS setting, restart or renew, verify with the test set.
5. Add the deny policy for new local `privatelink` zones only after the migration path exists, or teams will be blocked.
6. Set an end date. A transitional state with no end date is the permanent state.

## Hub-and-spoke or Virtual WAN placement

- **Hub-and-spoke:** the resolver goes in the hub or a shared-services spoke. Link central zones to that network. If Azure Firewall with DNS proxy fronts the spokes, either link zones to the hub network (the firewall uses Azure DNS) or set the firewall's DNS servers to the inbound endpoint.
- **Virtual WAN:** a virtual hub is Microsoft-managed. You cannot deploy a resolver in it or link private zones to it. Put the resolver in a spoke connected to the hub, link zones there, and point the secured hub firewall's DNS setting at the inbound endpoint. Spokes use the firewall's private address as DNS. With this arrangement, zone links on workload spokes are not used, because queries arrive at Azure DNS from the resolver's network.

Topology choices are in [Network topology: hub-spoke and Virtual WAN](#/network-topology) and [Hybrid connectivity](#/hybrid-connectivity).

## Classic private endpoint DNS failures

| Symptom | Cause | Fix |
| --- | --- | --- |
| On-premises resolves the public address | Conditional forwarder is for the `privatelink` zone, not the public zone, or there is no forwarder | Forward the public zone name to the inbound endpoint |
| On-premises queries time out | Forwarder targets `168.63.129.16`, which is unreachable outside Azure, or targets an address that is not a DNS listener | Target a resolver inbound endpoint, firewall DNS proxy or forwarder virtual machine |
| A spoke gets NXDOMAIN or a public address while others work | The zone is not linked to the network where that spoke's queries reach Azure DNS | Link the zone to the resolver or hub network (centralized) or to the spoke (distributed) |
| The answer differs by spoke | Duplicate same-name zones (split-brain) | Consolidate into one central zone |
| A resource without a private endpoint became unreachable after the zone was linked | The zone is authoritative for the whole `privatelink` name and has no record | Add a private endpoint, or enable fallback to internet on the link |
| A partner's or other tenant's resource stopped resolving | Their resource has private endpoints, so its public name chains through `privatelink`, and your zone has no record for it | Fallback to internet on the link, or a private endpoint to their resource with cross-tenant approval |
| The record points at a deleted endpoint's address | Manual records, or the endpoint was deleted without its zone group | Use zone groups so records follow the endpoint lifecycle |
| Application Gateway or another injected service cannot resolve a private backend | The service uses the virtual network's DNS servers, which cannot see the zone, or it was not restarted after a DNS change | Fix the resolution path, then restart the service |
| Works by name from one tool, fails in the application | Client connects to the `privatelink` name or the IP address | Use the original service FQDN |
| Firewall FQDN rule does not match | Client and firewall resolve the name differently | Enable DNS proxy and point clients at the firewall |
| Stale answer after failover | Caching in firewall DNS proxy, on-premises DNS or the client | Lower TTLs before planned events and know where caches are |

## Service-specific DNS notes

### Azure Kubernetes Service private clusters

- By default a Private Link-based private cluster creates its own zone (`privatelink.{regionName}.azmk8s.io`) in the node resource group and links it only to the cluster's virtual network.
- If the cluster's network uses custom DNS servers, the nodes cannot resolve the API server unless that DNS path can see the zone. This is a frequent cause of failed cluster creation in hub-and-spoke.
- Options for the zone: `system` (default), a custom zone you supply by resource ID (the central-zone approach, which needs a user-assigned identity with rights on the zone, and AKS still adds a link for the cluster's network), or `none` (the API server name is published in public DNS and resolves to the private address).
- API Server VNet Integration places the API server endpoint in a delegated subnet of your network and removes the Private Link dependency for node-to-API-server traffic. Compare both models in [Containers: AKS, Container Apps and more](#/containers).
- Pipelines and administrators need the same resolution as the nodes.

### App Service Environment v3 (internal)

Create a private zone named `<asename>.appserviceenvironment.net` with wildcard and apex A records, plus the `scm` records, pointing at the environment's inbound address. Link it where clients resolve.

### Container Apps internal environments

An internal environment has a static internal load balancer address and a generated default domain. Create a private zone named after the environment's default domain (`<unique-identifier>.<region>.azurecontainerapps.io`) with a wildcard A record, and an apex record, pointing at the static address. If you use a private endpoint on the environment instead, the zone is `privatelink.{regionName}.azurecontainerapps.io`. Custom domains need their own zone.

### Azure SQL Managed Instance

The default VNet-local endpoint name (`<instance>.<dns-zone>.database.windows.net`) is registered in public DNS but resolves to a private address in the instance subnet. No private zone is needed for it, but your DNS path must be able to resolve public records, and resolvers that drop private addresses in public answers (rebinding protection) will break it. A private endpoint to a managed instance is different: it needs a manually maintained zone named `privatelink.<dns-zone>.database.windows.net`.

### Microsoft Foundry and Azure OpenAI

One private endpoint on a Foundry resource can serve several endpoint names. Create and forward all the zones the clients use: `cognitiveservices.azure.com`, `openai.azure.com` and `services.ai.azure.com`. A design that forwards only `openai.azure.com` works for some software development kits and fails for others. See [AI workload architecture](#/ai-architecture).

## DNS in disaster recovery

Azure Private DNS zones are global and stay resolvable during a regional outage. What they do not do is change answers. Plan the following.

### Two private endpoints for one resource

When the same resource (for example one storage account or one key vault) has a private endpoint in each of two regions, both want the same record name. A zone holds one record set for that name, so one must win.

| Approach | How it works | Trade-off |
| --- | --- | --- |
| One global zone, one registered endpoint | The zone is linked everywhere and holds the primary region's endpoint address. Clients in the other region reach it across global peering or the hubs. The second endpoint exists but is not registered | Simple and consistent. A failure of the primary region's network needs the record changed to the second endpoint. Script and test that change |
| Regional zone instances | A separate zone with the same name per region, each linked only to that region's resolver or hub network, each holding its own region's endpoint address | Each region is self-contained and nothing changes at failover. More zones to manage, policies must target the right instance, and on-premises gets the answer of whichever region's resolver it asks |

The Cloud Adoption Framework notes that multi-region record handling of this kind needs manual maintenance: there is no automated lifecycle that reconciles two endpoints for one name. Field experience: use regional zone instances for mission-critical workloads that need region independence, and the single global zone elsewhere.

This conflict does not arise when each region has its own resource with its own name, which is the more common case (a SQL server per region in a failover group, a storage account per stamp). Both names coexist in one zone.

### Records that must change at failover

- Private zone records you created yourself for application names (for example an internal name pointing at the active region's Application Gateway or load balancer) need a runbook or pipeline to change, plus a TTL short enough to matter. See "Internal-only and hybrid scenarios" in [Load balancing and application delivery](#/load-balancing).
- Service-managed failover names (failover group listeners, storage account failover) repoint on the public side. Your job is to make sure the private endpoint and record for the new target already exist.
- On-premises caches and firewall DNS proxy caches extend the effective TTL.

Recovery planning as a whole is in [Disaster recovery strategies](#/dr-strategies).

### Multi-region resolver design

- Deploy a resolver in each region's hub or shared-services network. A resolver is regional and a ruleset links only to virtual networks in its own region.
- Spokes use their own region's inbound endpoint first. Listing the other region's inbound endpoint as a second DNS server gives a fallback if cross-region routing exists.
- On-premises conditional forwarders list the inbound endpoints of both regions.
- Link central zones to both regional resolver networks (single global zone approach), or link each regional zone instance to its own region's network.
- Keep rulesets identical across regions and deploy them from the same template.
- If the design is on-premises-centric, the equivalent step is DNS servers in each Azure region. Without them, an Azure region cannot run when the WAN is down.

## Traffic Manager and Front Door DNS behavior

Both use DNS to steer clients, but differently. Traffic Manager answers with an endpoint, and failover speed is bounded by probe settings and record TTL. Front Door resolves the client to an edge location and then routes per request, so origin failover does not wait for DNS. Details, including zone apex handling with alias records and Traffic Manager Linked Records, are in [Load balancing and application delivery](#/load-balancing).

## Common mistakes

- **Forwarding the `privatelink` zone from on-premises** instead of the public zone.
- **Forwarding to `168.63.129.16` from on-premises.**
- **Private zone linked to spokes but not to the network where the resolver or firewall lives.**
- **A `privatelink` zone per workload**, created by a deployment template that worked in isolation.
- **Manual A records** for private endpoints, which outlive the endpoints.
- **Pointing every Azure virtual network at on-premises DNS** without recognizing the WAN and disaster recovery dependency.
- **Forwarders for only the first few services.** Key Vault and Storage are covered, then a team adopts a new service and its traffic goes out through the default route.
- **Assuming the resolver can sit in a Virtual WAN hub.**
- **A single resolver for two regions**, or on-premises forwarders listing only one inbound endpoint.
- **Changing virtual network DNS servers without restarting** virtual machines and injected services.
- **Enabling fallback to internet everywhere** to fix one partner lookup, then losing the signal that records are missing.
- **Forgetting the `scm`, data endpoint or secondary zones** a service needs.
- **AKS private cluster with the default system zone in a network that uses custom DNS.**
- **Assuming Azure Private DNS fails over.** It returns what you configured.
- **Testing only that a name resolves**, not what it resolves to, and not from the workload's own subnet.

> [!REVIEW]
> Questions to ask about DNS:
> - What DNS servers does each virtual network use, and is that the same everywhere? If not, why?
> - Trace one lookup of a private endpoint name from a workload subnet, and one from on-premises. Which servers does it pass through, and where does it reach Azure DNS?
> - Where are the `privatelink` zones, which networks are they linked to, and what creates the records?
> - Which public zones does on-premises forward, to which addresses, and who updates that list when a new service is adopted?
> - If the WAN or on-premises DNS is down, which Azure workloads can still resolve their Azure dependencies?
> - Is there a default route to a firewall or on-premises? What happens to a workload whose lookup returns a public address?
> - Is there one resolver per region, and do forwarders list both?
> - For resources with endpoints in two regions, which record wins, and what changes at failover?
> - Are there duplicate zone names anywhere in the tenant? How do you know?
> - Is fallback to internet enabled on any link, and was that a decision?
> - Are DNS queries logged somewhere that can show public answers for private names?
> - Do AKS, App Service Environment, Container Apps, SQL Managed Instance and Foundry dependencies each have their zones and forwarders covered?

## Decision tree

{{tree:dns-design}}

Related: the [private access tree](#/tree/private-access). All trees are listed in [all decision trees](#/trees).

## Sources

- [What is Azure DNS?](https://learn.microsoft.com/en-us/azure/dns/dns-overview)
- [What is Azure Public DNS?](https://learn.microsoft.com/en-us/azure/dns/public-dns-overview)
- [What is Azure Private DNS?](https://learn.microsoft.com/en-us/azure/dns/private-dns-overview)
- [What is an Azure Private DNS zone?](https://learn.microsoft.com/en-us/azure/dns/private-dns-privatednszone)
- [What is a virtual network link?](https://learn.microsoft.com/en-us/azure/dns/private-dns-virtual-network-links)
- [What is the auto-registration feature in Azure DNS private zones?](https://learn.microsoft.com/en-us/azure/dns/private-dns-autoregistration)
- [Fallback to internet for Azure Private DNS zones](https://learn.microsoft.com/en-us/azure/dns/private-dns-fallback)
- [Resiliency in Azure DNS Private Zones](https://learn.microsoft.com/en-us/azure/dns/private-dns-resiliency)
- [Azure Private DNS FAQ](https://learn.microsoft.com/en-us/azure/dns/dns-faq-private)
- [What is Azure DNS Private Resolver?](https://learn.microsoft.com/en-us/azure/dns/dns-private-resolver-overview)
- [Azure DNS Private Resolver endpoints and rulesets](https://learn.microsoft.com/en-us/azure/dns/private-resolver-endpoints-rulesets)
- [Private resolver architecture](https://learn.microsoft.com/en-us/azure/dns/private-resolver-architecture)
- [Resiliency in Azure DNS Private Resolver](https://learn.microsoft.com/en-us/azure/dns/private-resolver-reliability)
- [Set up DNS failover using private resolvers](https://learn.microsoft.com/en-us/azure/dns/tutorial-dns-private-resolver-failover)
- [Overview of DNS resolver policy](https://learn.microsoft.com/en-us/azure/dns/dns-security-policy)
- [Overview of DNSSEC](https://learn.microsoft.com/en-us/azure/dns/dnssec)
- [Traffic Manager Linked Records overview](https://learn.microsoft.com/en-us/azure/dns/dns-traffic-manager-linked-records)
- [Reliability in Azure DNS](https://learn.microsoft.com/en-us/azure/reliability/reliability-dns)
- [Azure private endpoint DNS configuration](https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-dns)
- [Azure private endpoint DNS integration scenarios](https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-dns-integration)
- [Private Link and DNS integration at scale](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/private-link-and-dns-integration-at-scale)
- [Azure DNS Private Resolver architecture](https://learn.microsoft.com/en-us/azure/architecture/networking/architecture/azure-dns-private-resolver)
- [Guide to Private Link and DNS in Azure Virtual WAN](https://learn.microsoft.com/en-us/azure/architecture/networking/guide/private-link-virtual-wan-dns-guide)
- [Private Link and DNS in Virtual WAN: single region workload](https://learn.microsoft.com/en-us/azure/architecture/networking/guide/private-link-virtual-wan-dns-single-region-workload)
- [Virtual hub extension pattern](https://learn.microsoft.com/en-us/azure/architecture/networking/guide/private-link-virtual-wan-dns-virtual-hub-extension-pattern)
- [Azure Firewall DNS settings](https://learn.microsoft.com/en-us/azure/firewall/dns-settings)
- [Azure Firewall DNS proxy details](https://learn.microsoft.com/en-us/azure/firewall/dns-details)
- [Name resolution for resources in Azure virtual networks](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-name-resolution-for-vms-and-role-instances)
- [Azure subscription and service limits, quotas, and constraints](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Private clusters in Azure Kubernetes Service](https://learn.microsoft.com/en-us/azure/aks/private-clusters)
- [API Server VNet Integration in Azure Kubernetes Service](https://learn.microsoft.com/en-us/azure/aks/api-server-vnet-integration)
- [App Service Environment networking](https://learn.microsoft.com/en-us/azure/app-service/environment/networking)
- [Private endpoints and DNS for virtual networks in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/private-endpoints-with-dns)
- [Connectivity architecture for Azure SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/connectivity-architecture-overview)
- [Azure Private Link for Azure SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/private-endpoint-overview)
- [Configure private link for Microsoft Foundry](https://learn.microsoft.com/en-us/azure/ai-foundry/how-to/configure-private-link)
- [Application Gateway DNS resolution](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-dns-resolution)
