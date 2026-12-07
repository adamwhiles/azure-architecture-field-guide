# Containers: AKS, Container Apps and more

This page helps you choose between Azure Kubernetes Service (AKS), Azure Container Apps, App Service containers, Azure Container Instances, Azure Red Hat OpenShift and Functions in containers, and then make or review the design decisions inside AKS and Container Apps that are hard to reverse: network plugin, ingress, egress through a firewall, private access, upgrades and zone redundancy.

## The decision in one minute

1. **Do you need the Kubernetes API?** Custom resource definitions (CRDs), operators, Helm charts from a vendor, DaemonSets, a service mesh you configure, network policy between components. If yes, AKS. If the organization has standardized on OpenShift, Azure Red Hat OpenShift.
2. **If not, is it more than one web app?** Several services, queue workers, scheduled jobs, scale to zero: Azure Container Apps.
3. **Is it one HTTP container, or a team that already runs App Service?** App Service with a custom container.
4. **Is it a single task or a building block for something else?** Azure Container Instances.
5. **Is the code written to the Azure Functions model but must ship as a container?** Functions on Container Apps.

Microsoft's own guidance says the same thing in different words: start with Container Apps, and choose AKS when you need Kubernetes API access. The rest of this page is about the cases where that simple rule is not enough.

{{tree:container-platform}}

## At a glance

| Option | Best fit | Kubernetes API | Scaling (scale to zero?) | Networking | Windows containers | GPU | Pricing model | Operational burden |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| AKS Standard | Platform teams, shared clusters, anything needing full Kubernetes control | Full | Pod autoscalers plus cluster autoscaler or node auto-provisioning. User pools can scale to zero nodes | Nodes in your virtual network (VNet). You choose plugin, ingress, egress | Yes | Yes, GPU node pools | Node VMs plus control plane tier (Free, Standard, Premium) | High: you own upgrades, node images, add-ons, policy |
| AKS Automatic | Teams that need Kubernetes without running the cluster | Full, with enforced safeguards | Node auto-provisioning, KEDA, horizontal and vertical pod autoscalers preconfigured | Managed or custom VNet. Azure CNI Overlay with Cilium, managed NAT gateway by default | No | Yes | Node VMs plus Standard tier control plane | Medium: Azure runs nodes, upgrades and system components |
| Container Apps | Microservices, APIs, workers and jobs without Kubernetes | None | Rules on HTTP, TCP, events, CPU, memory. To zero, up to 1,000 replicas | Environment optionally in your VNet, internal or external | No | Serverless GPUs and dedicated GPU profiles | Per vCPU-second and GiB-second, or per dedicated node | Low |
| App Service (Web App for Containers) | One or a few HTTP containers, existing App Service teams | Not applicable | Plan-level manual, rule-based or automatic scaling. No scale to zero | Private endpoint inbound, VNet integration outbound | Yes, on Premium v3 and Isolated tiers | No | Per plan instance | Low |
| Container Instances | Single container groups: tasks, agents, burst capacity | None | None built in | Optional delegated subnet | Yes, single-container groups | Retired | Per container group while running | Very low, but you build everything around it |
| Azure Red Hat OpenShift | Organizations standardized on OpenShift | Full OpenShift and Kubernetes | Pod and cluster autoscaling | Nodes in your VNet | No Windows worker nodes | Yes | VMs plus OpenShift license component on worker nodes | High, with the platform itself operated jointly by Microsoft and Red Hat |
| Functions on Container Apps | Functions code that needs a custom image or sits beside other containers | None | Event-driven through KEDA, to zero, up to 1,000 replicas | As the Container Apps environment | No | Yes, through the environment | Container Apps rates | Low |

Differences that Microsoft's comparison guide calls out and that often decide the choice:

| Capability | Container Apps | AKS | Web App for Containers |
| --- | --- | --- | --- |
| Network policies between workloads | No | Yes | No |
| Runtime threat protection (Defender for Containers) | No | Yes | No |
| Ingress protocols | HTTP, HTTPS, TCP | Any TCP or UDP port | HTTP, HTTPS |
| User-defined routes and NAT gateway | Workload profiles environments only | Yes | Yes |
| Control plane and host patching | Platform | You (platform on AKS Automatic) | Platform |
| Health probes | Startup, readiness, liveness over HTTP or TCP | All Kubernetes probe types, including gRPC | Liveness, partial startup, no readiness. One-minute interval |
| Zero-downtime release | Revisions with rolling update and traffic split | Any Kubernetes strategy | Deployment slots |
| Hosting model | One workload per environment (one security boundary) | Many workloads per cluster, isolated by namespace and policy | One workload per plan recommended |

> [!CHANGED]
> What moved since about 2023:
>
> - **AKS Automatic** is generally available and Microsoft calls it the recommended production default for most workloads.
> - **Network plugins:** Azure CNI Overlay is the default and the general recommendation. Kubenet retires on 31 March 2028. Azure Network Policy Manager is being retired (Windows support ended 30 September 2026, Linux ends 30 September 2028).
> - **Ingress:** the upstream Ingress NGINX project retired, and Microsoft's security patch support for the managed NGINX in the application routing add-on ran through November 2026. Gateway API is the stated long-term standard. Application Gateway for Containers is generally available. The Application Gateway Ingress Controller remains available, with migration advised.
> - **Node provisioning:** node auto-provisioning (Karpenter based) is out of preview. Virtual Nodes v2 is in preview.
> - **Upgrades:** long-term support covers all Kubernetes versions on the Premium tier. From 1 June 2027 AKS automatically upgrades clusters left on unsupported versions.
> - **Container Apps:** workload profiles environments are the default and Consumption-only environments are legacy. New: serverless GPUs, private endpoints, premium ingress, planned maintenance windows, a Flexible profile (preview), an Express environment mode and Sandboxes.
> - **Container Instances:** GPU container groups retired on 14 July 2025. New: standby pools, NGroups (preview).
> - **Container Registry:** zone redundancy is on by default in every tier. Docker Content Trust is being removed (31 March 2028).
> - **Retiring platforms:** Azure Spring Apps (31 March 2028), the Open Service Mesh add-on (30 September 2027), pod-managed identity (support ended September 2025).

## The options

### Azure Kubernetes Service

A managed Kubernetes control plane with worker nodes as VMs in your subscription. It comes as two experiences: AKS Standard, where you configure and operate the cluster, and AKS Automatic, where Azure preconfigures and operates most of it.

- **Best fit:** Workloads that depend on the Kubernetes API or ecosystem. A platform team hosting many applications on shared clusters with namespace isolation. Windows containers. GPU workloads. Requirements for deny-by-default traffic rules between components, custom ingress or a service mesh.
- **Avoid when:** The application is a handful of stateless services and no one on the team has run Kubernetes in production. The reason given is "portability" or "it is the standard" without a named feature.
- **Pros:** The broadest configurability on Azure. Any VM size, including Spot, Arm and GPU. A large ecosystem. Runtime threat protection. Strong multi-tenancy tools.
- **Cons and trade-offs:** The cluster is a product you operate: Kubernetes versions, node images, add-ons, ingress controllers, certificates, policy, capacity. Microsoft's guide notes that teams new to Kubernetes face a significant learning curve.
- **Gotchas:** Several early choices cannot be changed in place or are painful to change: network plugin mode, node pool zones, API server integration mode. Routing egress through a firewall without the required allow-list breaks node bootstrap and upgrades. Kubernetes minor versions fall out of support about a year after release.
- **Cost model:** Node VMs, disks, load balancers and egress, plus the control plane tier. System node pools and platform add-ons are overhead on every cluster, so many small clusters cost more than they appear to.
- **Reliability:** The control plane is spread across zones automatically in regions that have them. Node pools must be created across zones. The Standard and Premium tiers carry an uptime service level agreement (SLA) for the API server: 99.95% with availability zones, 99.9% without. The control plane and node SLAs are separate and must be combined.

### Azure Container Apps

A managed container platform built on Kubernetes, KEDA, Dapr and Envoy that does not expose the Kubernetes API. You deploy container apps and jobs into an environment.

- **Best fit:** Line-of-business APIs and microservices, queue and event processors, scheduled and event-driven jobs, workloads that should scale to zero, teams that want revisions and traffic splitting without running a cluster.
- **Avoid when:** You need Kubernetes resources directly, network policy between apps, Windows or privileged containers, UDP, or more than one security boundary inside a shared platform.
- **Pros:** Scaling, ingress, certificates, service discovery and revisions are built in. Consumption billing with scale to zero. Dedicated workload profiles when you need bigger or reserved hardware. Jobs, serverless GPUs and Functions hosting in the same environment.
- **Cons and trade-offs:** The environment is the only isolation boundary: communication inside it is unrestricted and all apps share one Log Analytics workspace. Fewer hardware and probe options than AKS. You accept Microsoft's opinions on how the platform works.
- **Gotchas:** Network type, subnet size and zone redundancy are fixed when the environment is created. An idle environment with no activity for more than 90 days can be deleted automatically. Outbound addresses can change unless you use a NAT gateway.
- **Cost model:** Consumption: per vCPU-second and GiB-second plus requests, with a monthly free grant and a lower idle rate for minimum replicas. Dedicated: per profile node plus a plan management charge.
- **Reliability:** Zone redundancy is an environment setting and needs at least two replicas per app. The service is single region, so a second environment behind a global router is the multi-region design.

### App Service with custom containers

Web App for Containers is App Service running your image instead of your code.

- **Best fit:** A single containerized web app or API, especially when the team already uses App Service, needs Windows containers, or wants deployment slots and built-in authentication.
- **Avoid when:** The workload is not HTTP, needs independent scaling per service, needs scale to zero, or needs readiness probes and fine-grained health control.
- **Pros:** The same low-effort model as App Service code deployments. Sidecars on Linux for agents and proxies.
- **Cons and trade-offs:** Health probing is coarse. All apps in a plan share compute.
- **Gotchas:** Windows containers are not available on Premium v4. Mixed Windows and Linux needs separate plans. Docker Compose multi-container apps retire on 31 March 2027: use sidecars.
- **Cost model:** Per plan instance.
- **Reliability:** Zone-redundant plans on Premium v2 to v4. See [Compute services](#/compute).

### Azure Container Instances

A single container group (the equivalent of one pod) on demand, with hypervisor isolation and no cluster. A building block.

- **Best fit:** Run-once tasks, build and test agents, short burst capacity for AKS through virtual nodes, confidential containers that need hardware attestation.
- **Avoid when:** You need replicas, load balancing, rolling updates or autoscale. Scaling to five instances means creating five container groups yourself.
- **Pros:** Starts without any platform to maintain. Linux and Windows. Managed identity. Confidential SKU.
- **Cons and trade-offs:** No orchestration, no ingress features, no certificates. You assemble those from other services.
- **Gotchas:** GPU container groups were retired on 14 July 2025. Multi-container groups are Linux only. In a VNet there is no public IP, and Microsoft's VNet page names NAT gateway as the only supported outbound configuration. Images must be x64.
- **Cost model:** Billed for the vCPU and memory requested by the group while it runs.
- **Reliability:** A container group can be pinned to a zone (Standard SKU), which is zonal, not zone-redundant. Spreading and replacing instances is your job, or that of NGroups (preview).

### Azure Red Hat OpenShift

A managed OpenShift cluster, jointly engineered, operated and supported by Microsoft and Red Hat.

- **Best fit:** Organizations that have standardized on OpenShift on-premises or in other clouds and want the same developer experience, operators and support contract on Azure.
- **Avoid when:** There is no existing OpenShift investment. AKS is the lower-cost managed Kubernetes when you do not need the OpenShift layer.
- **Pros:** One support path covering the platform and Red Hat software. Built-in registry, pipelines and developer console. A 99.95% availability SLA stated in the product overview. Managed identity clusters are generally available.
- **Cons and trade-offs:** A license component is charged on worker nodes on top of VM cost. Standard clusters run control plane nodes as VMs in your subscription, with a minimum of three control plane and three worker nodes.
- **Gotchas:** A newer hosted control planes architecture (generally available since November 2026) moves the control plane out of your subscription and lowers the node minimum, but existing clusters cannot be migrated to it. No Windows worker nodes. Clusters created with a service principal cannot be converted to managed identity.
- **Cost model:** Azure VM pricing for all nodes, plus the OpenShift license on worker nodes. Reservations apply.
- **Reliability:** Spread across availability zones automatically in regions that support them. Single region per cluster.

### Functions in containers

The Azure Functions runtime ships as a base image, so function code can run wherever containers run. The supported choices are narrower than that suggests.

- **Functions on Container Apps:** the supported, managed option. Event-driven scale through KEDA with rules generated for you, scale to zero, GPU access, and other containers alongside. No deployment slots (use revisions), and each revision needs its own storage account.
- **Premium and Dedicated plans:** accept a custom Linux container and keep the App Service feature set.
- **Flex Consumption:** a worker-only container image model is in preview.
- **Functions on AKS with KEDA:** documented as an open-source effort with best-effort community support. Microsoft points to Container Apps hosting for a fully supported option.

See the [Functions hosting plan tree](#/tree/functions-hosting-plan) and [Compute services](#/compute).

## AKS design decisions

### AKS Automatic or AKS Standard

Automatic is a set of preconfigured, enforced choices on top of the same service. What matters in a review is what you can no longer change.

| Area | AKS Automatic | AKS Standard |
| --- | --- | --- |
| Control plane tier | Standard tier, with uptime SLA and a pod readiness SLA | Free by default. Standard or Premium by choice |
| Nodes | Node auto-provisioning. System node pools created and run by AKS | You create and manage system and user pools. Manual scaling by default |
| Node operating system | Azure Linux for system components. Azure Linux or Ubuntu for workloads | Ubuntu by default. Azure Linux or Windows Server optional |
| Network | Azure CNI Overlay with Cilium. Managed or custom VNet | Your choice of plugin |
| Egress | Managed NAT gateway with a managed VNet. Load balancer, your own NAT gateway or user-defined routing with a custom VNet | Load balancer by default. Any outbound type |
| Ingress | Gateway API through the application routing add-on on new clusters from Kubernetes 1.36 | Optional. Bring your own if you prefer |
| API server | API server VNet integration preconfigured | Optional |
| Identity | Azure role-based access control (RBAC) for Kubernetes authorization, workload identity | Local accounts by default. Microsoft Entra options are opt-in |
| Policy | Deployment safeguards in enforce mode, baseline pod security standards | Optional, warn or enforce |
| Upgrades | Automatic: stable channel for Kubernetes, node image channel for the operating system | Manual by default. Channels optional |
| Monitoring | Managed Prometheus and container log collection enabled when created through the portal or command line | Optional |

### Control plane pricing tiers

| Tier | Use for | SLA | Notes |
| --- | --- | --- | --- |
| Free | Development, test, evaluation | None. Best effort | Microsoft recommends it for clusters with fewer than 10 nodes |
| Standard | Production | API server uptime: 99.95% with zones, 99.9% without | Up to 5,000 nodes. Preconfigured on AKS Automatic |
| Premium | Production that cannot follow the normal upgrade cadence | Same as Standard | Adds long-term support (LTS): about two years per Kubernetes version. Must be enabled together with the LTS support plan |

> [!WARNING]
> A production cluster on the Free tier has no SLA, and the cost analysis add-on is unavailable. This is the most common AKS finding in reviews, because Free is the default on AKS Standard.

### Node pools and node provisioning

- **System and user pools:** Keep system components on a dedicated Linux system pool, tainted so application pods stay off it. A system pool needs at least two nodes (three recommended) of at least 4 vCPUs. B-series sizes are not supported for system pools. Microsoft's compute guide counts three system nodes plus three per user pool as the production minimum.
- **Cluster autoscaler:** Adds and removes nodes in pools you defined. It is not zone-aware, so for workloads that must balance across zones or use zonal disks, create one pool per zone.
- **Node auto-provisioning (NAP):** Karpenter based. It reads pending pod requests, picks a VM size and creates nodes, then consolidates onto cheaper sizes. Preconfigured on Automatic, optional on Standard. Limits: no Windows node pools, no cluster stop, the outbound type cannot be changed after creation, not supported with Azure CNI Pod Subnet dynamic IP allocation or Calico.
- **Spot node pools:** User pools only. No SLA, tainted by default, no surge nodes during upgrade. Use for interruptible work with a regular pool as the floor.
- **Virtual nodes:** Burst pods onto Container Instances. The original add-on has many restrictions (no init containers, DaemonSets, persistent volumes or managed identity). Virtual Nodes v2 (preview) lifts several but does not support Azure CNI Overlay or bring-your-own VNets. Treat as a niche tool, not a scaling strategy.
- **Zones:** Chosen per node pool at creation and cannot be changed. From Kubernetes 1.29 the default storage classes use zone-redundant disks. Locally redundant disks tie a pod to one zone.
- **Operating system lifecycles:** Node images retire too. Ubuntu 22.04 node pools lose support on 30 June 2027 and Windows Server 2022 on 30 June 2028. Windows Server 2019 and Azure Linux 2.0 are already unsupported.

### Network plugin

| Option | Pod addresses | Choose when | Limits and status |
| --- | --- | --- | --- |
| Azure CNI Overlay | Private range separate from the VNet. Outbound traffic is translated to the node address | Default. Microsoft's general recommendation | Up to 5,000 nodes and 250 pods per node. Pods are not directly reachable from outside the cluster |
| Azure CNI Pod Subnet | VNet addresses from a dedicated pod subnet, allocated dynamically or in static blocks | Something outside the cluster must reach pod IPs directly, or you need to avoid translation | Larger address plan. Dynamic allocation is not supported with node auto-provisioning |
| Azure CNI Node Subnet | VNet addresses from the node subnet, reserved up front | Legacy. Only when you need it for compatibility | Wasteful of address space |
| Kubenet | Private range with route tables | Do not choose | Retires 31 March 2028. No Windows. 400 node limit |
| Bring your own CNI | Your plugin | You have a contract and skills for a specific plugin | Microsoft does not support plugin issues |

- **Data plane:** Azure CNI Powered by Cilium replaces kube-proxy with eBPF, enforces network policy efficiently and is Microsoft's recommended policy engine. It is Linux only.
- **Network policy:** Cilium, or Calico. Azure Network Policy Manager is retiring and new subscriptions cannot enable it. Clusters with Windows node pools are left with Calico.
- **Advanced Container Networking Services:** A paid add-on. Network observability on any data plane, and on Cilium: filtering by fully qualified domain name (FQDN), layer 7 policy and WireGuard encryption between nodes. Cilium mutual TLS is in preview.
- **Address planning:** Overlay needs VNet addresses for nodes only. Flat modes need addresses for every pod plus surge during upgrades. Running out of addresses mid-upgrade is a classic failure, and changing plugin mode later is a migration.

### Ingress

| Option | What it is | Status | Choose when |
| --- | --- | --- | --- |
| Application routing add-on with Gateway API | Managed in-cluster gateway built on an Istio control plane, without sidecars | Default on new AKS Automatic clusters from Kubernetes 1.36 | You want a managed in-cluster ingress and standard Gateway API resources |
| Application routing add-on with managed NGINX | Managed NGINX ingress controller | Upstream project retired. Microsoft's security patch support ran through November 2026 | Do not start here. Migrate existing use |
| Application Gateway for Containers | Azure-hosted layer 7 load balancer outside the cluster, driven by a controller in the cluster. Ingress API and Gateway API | Generally available | You want the data plane off the cluster, a web application firewall (WAF), traffic splitting and mutual TLS at the edge |
| Application Gateway Ingress Controller | Controller that programs a classic Application Gateway | Remains available. Microsoft recommends beginning the move to Application Gateway for Containers | Existing deployments only |
| Istio add-on gateways | Ingress gateway or Gateway API through the managed Istio add-on | Supported | You already run the mesh |
| Self-managed controller | Any controller you install | Your support burden | A specific feature is required |

> [!WARNING]
> Any cluster still using NGINX ingress, whether the managed add-on or a self-installed copy of the community controller, is now running an ingress with no upstream maintenance. Treat a migration plan to Gateway API or Application Gateway for Containers as a review requirement, not a suggestion.

Application Gateway for Containers has limits worth checking: listeners on ports 80 and 443 only, no support on kubenet, and its WAF supports a specific managed rule set. The application routing Gateway API implementation cannot coexist with the Istio add-on on the same cluster. For what sits in front of the cluster, see [Load balancing and application delivery](#/load-balancing).

### Egress and forced tunneling through a firewall

Pick the outbound type deliberately. It decides the cluster's source address, its port capacity and whether a firewall sees the traffic.

| Outbound type | Behavior | Choose when |
| --- | --- | --- |
| Load balancer | Outbound through the cluster's public Standard Load Balancer. Default on AKS Standard | Simple clusters with modest outbound connection counts |
| Managed NAT gateway, user-assigned NAT gateway | Outbound through a NAT gateway, which has far more ports per address than a load balancer. Default on AKS Automatic | High outbound connection volume, stable egress addresses |
| User-defined routing | No public egress resource. A route table sends traffic to a firewall or appliance | Landing zones that force egress through a hub firewall |
| None | No egress path required. Generally available | Network isolated clusters |
| Block | AKS blocks public egress with network security group rules (preview) | Network isolated clusters on a managed VNet |

The outbound type can now be changed after creation on most paths, but the change disrupts connectivity and changes the egress address.

```mermaid
flowchart LR
  nodes["AKS node and pod subnets"] --> udr["Route table: default route to firewall"]
  udr --> fw["Hub firewall"]
  fw --> req["Required AKS endpoints"]
  fw --> app["Application dependencies"]
  nodes --> pe["Private endpoints: registry, Key Vault, monitoring"]
```

When egress is forced through a firewall, AKS nodes still need to reach a set of Microsoft endpoints to bootstrap, pull system images, authenticate and upgrade. These dependencies are defined by FQDN and have no static addresses, so network security groups cannot express them. For the public cloud the required set is:

| Destination | Port | Why |
| --- | --- | --- |
| `*.hcp.<region>.azmk8s.io` | HTTPS 443 | Node to API server. Not needed on private clusters. The firewall must pass Application-Layer Protocol Negotiation (ALPN) unmodified |
| `mcr.microsoft.com`, `*.data.mcr.microsoft.com`, `mcr-0001.mcr-msedge.net` | HTTPS 443 | System images from Microsoft Artifact Registry and its content delivery network |
| `management.azure.com` | HTTPS 443 | Kubernetes operations against Azure Resource Manager |
| `login.microsoftonline.com` | HTTPS 443 | Microsoft Entra authentication |
| `packages.microsoft.com` | HTTPS 443 | Microsoft package repository |
| `acs-mirror.azureedge.net`, `packages.aks.azure.com` | HTTPS 443 | Kubernetes and network plugin binaries. The second name is replacing the first, so allow both |
| Region addresses on UDP 1194 and TCP 9000 | Network rule | Older node to control plane tunnel. Not needed on private clusters or clusters using the Konnectivity agent |
| Custom DNS servers on TCP and UDP 53 | Network rule | Both protocols are required |
| API server address on TCP 443 | Network rule | Only for pods that call the API server by address. Not needed on private clusters |

Then add what your configuration uses:

- **Node operating system updates:** Ubuntu security and archive hosts are recommended, not required. Without them nodes are patched only through node image upgrades.
- **GPU nodes:** `nvidia.github.io`, `us.download.nvidia.com`, `download.docker.com`.
- **Windows nodes:** `onegetcdn.azureedge.net`, `go.microsoft.com`, and over HTTP `*.mp.microsoft.com`, `www.msftconnecttest.com`, `ctldl.windowsupdate.com`.
- **Defender for Containers:** `*.ods.opinsights.azure.com`, `*.oms.opinsights.azure.com`, `*.cloud.defender.microsoft.com`.
- **Azure Monitor:** the AzureMonitor service tag on 443 plus the monitoring ingestion and control endpoints, or private link ingestion.
- **Azure Policy add-on:** `data.policy.core.windows.net`, `store.policy.core.windows.net`.
- **Key Vault secrets provider:** `vault.azure.net`, or a private endpoint.
- **Cluster extensions** such as Flux: `<region>.dp.kubernetesconfiguration.azure.com` and marketplace registry endpoints.
- **Your own images:** your container registry and its data endpoints, or a private endpoint.

> [!TIP]
> With Azure Firewall, use the `AzureKubernetesService` FQDN tag in an application rule. It contains the required FQDNs and Microsoft keeps it current. With another firewall, copy the list from the Microsoft page and subscribe to its changes: the `packages.aks.azure.com` addition is exactly the kind of change that breaks clusters with hand-maintained rules.

Failure modes to check in a firewalled design:

- **Asymmetric routing.** A public load balancer service receives traffic on its public address, but the reply follows the default route to the firewall, which drops it. Publish through the firewall with a destination NAT rule, or use internal load balancers behind an application gateway.
- **Transport Layer Security (TLS) inspection** on the API server path can break the node tunnel, which fails if ALPN is blocked or rewritten. Exclude platform endpoints from inspection.
- **Firewall port exhaustion.** Microsoft advises planning for at least 20 frontend addresses on Azure Firewall for production AKS egress.
- **Blocking traffic inside the cluster subnet** with network security groups is not supported. Use network policies.
- **Pods outside the system namespaces that call the API server** need either the extra network rule or the pod annotation that makes them use the API server's domain name.

**Network isolated clusters** remove most of this list. The cluster pulls system images through a private container registry cache (managed by AKS or your own) and needs no egress path at all. Limits today: no Windows node pools, no kubenet, fewer node operating system upgrade channels, and some extensions (Flux, Dapr, Azure Machine Learning) are not supported. For regulated landing zones this is now the cleaner starting point. See [Network security and inspection](#/network-security) and the [egress design tree](#/tree/egress-design).

### Private clusters and API server access

| Model | How the API server is reached | Notes |
| --- | --- | --- |
| Public cluster with authorized IP ranges | Public endpoint, filtered | Simplest for hosted pipelines. Weakest posture |
| Private cluster (Private Link) | Private endpoint in the node subnet plus a private DNS zone | Zone can be system-managed, a zone you own, or none. No Microsoft-hosted Azure DevOps agents |
| API server VNet integration | API server projected into a delegated subnet behind an internal load balancer. Nodes talk to it directly, no tunnel | Generally available, preconfigured on Automatic. Public access can be switched on or off without redeploying. Enabling it on an existing cluster is one-way |

- **DNS in hub and spoke:** a private cluster's zone is linked only to the cluster's VNet. If the spokes use custom DNS servers in a hub, those servers must resolve the zone, through a conditional forwarder to Azure DNS or a private resolver in a VNet linked to the zone. Decide who owns that zone before the first cluster. See [DNS design](#/dns).
- **Pipeline access:** use self-hosted agents or runners with a network path to the API server. The `command invoke` feature runs commands through Azure Resource Manager and suits break-glass use. Microsoft says it is not for programmatic access.
- **API server VNet integration** needs its own delegated subnet of at least /28 and is not supported together with virtual network encryption.

### Identity and access

- **Cluster access:** Microsoft Entra ID authentication is the recommendation. Local accounts are enabled by default on AKS Standard and bypass Entra, so disable them in production.
- **Authorization:** either Kubernetes RBAC with Entra groups, or Azure RBAC for Kubernetes authorization, where role assignments in Azure control access to Kubernetes resources. Azure RBAC gives one place to audit and is preconfigured on Automatic.
- **Workload access to Azure:** Microsoft Entra Workload ID, which federates a Kubernetes service account with a managed identity. Pod-managed identity is deprecated and its support ended in September 2025. A managed identity accepts at most 20 federated credentials, which matters when many clusters share an identity. Identity bindings address this but are not yet supported with API server VNet integration.
- **Image pull:** attach the registry with the kubelet managed identity. No pull secrets.

See [Identity with Microsoft Entra](#/identity) and the [workload identity tree](#/tree/workload-identity).

### Upgrades and maintenance

AKS supports the three most recent generally available Kubernetes minor versions. Each stays supported for about a year. Staying current is part of running AKS, not optional work.

- **Cluster auto-upgrade channels:** none (the default on Standard), patch, stable (latest patch of the previous minor version, used by Automatic) and rapid. The node-image channel is legacy.
- **Node operating system channels:** None, Unmanaged, SecurityPatch and NodeImage (weekly new images, the default for new Standard clusters).
- **Maintenance windows:** three schedules: one for weekly AKS releases, one for cluster auto-upgrades and one for node operating system upgrades. Microsoft recommends windows of four hours or more and describes them as best effort.
- **Safer rollouts:** set max surge for production pools (Microsoft suggests 33%), a drain timeout that matches your slowest graceful shutdown, node soak time between batches, and pod disruption budgets that allow at least one pod to move. Blue-green node pool upgrades are in preview. AKS stops an upgrade when it detects use of removed Kubernetes APIs.
- **Platform-initiated upgrades:** from 1 June 2027, clusters left on an unsupported version past the grace period are upgraded automatically, outside your maintenance window and able to override pod disruption budgets.
- **Long-term support:** every supported version is eligible. It needs the Premium tier and gives one extra year beyond community support.

> [!TRADEOFF]
> LTS buys time, not safety. A cluster that upgrades once every two years makes a larger, riskier jump each time and loses the muscle for doing it. Use LTS for workloads with real revalidation cost, such as regulated or vendor-certified stacks, not as a way to avoid upgrade work.

### Multi-cluster with Azure Kubernetes Fleet Manager

Fleet Manager coordinates many clusters. Without a hub it orchestrates Kubernetes and node image upgrades across member clusters in stages, with approvals, at no charge. With a hub cluster it also places Kubernetes resources and namespaces on selected members and offers cross-cluster load balancing, part of which is still in preview. Use it when you have more than a few clusters, when upgrade order matters (development before production, one region before the next), or when the same baseline must exist everywhere. Arc-enabled clusters can join, with workload placement as the supported capability. Fleet Manager does not replace a global load balancer for user traffic. See [Disaster recovery strategies](#/dr-strategies).

### Observability

The current Microsoft stack is Azure Monitor managed service for Prometheus for metrics, container log collection into Log Analytics for logs, and either Azure Managed Grafana or Azure Monitor dashboards with Grafana for visualization. Control plane logs need a diagnostic setting.

- Log cost is the usual surprise. Use the cost-optimized collection preset, exclude noisy namespaces, and send container logs to the Basic logs tier where interactive query is rare.
- For audit, collect `kube-audit-admin` instead of the full audit log, in resource-specific tables.
- With firewalled egress, use private link ingestion or allow the monitoring endpoints.

See [Operational excellence](#/operations).

### Security

- **Microsoft Defender for Containers:** agentless discovery and vulnerability assessment for registries and running images, a sensor for runtime threat detection, and gated deployment rules. Runtime protection is available only for AKS among the container platforms.
- **Deployment safeguards:** Azure Policy based checks for Kubernetes best practice, in warn or enforce mode. Enforced on Automatic, optional on Standard. The wider Azure Policy add-on applies built-in and custom Gatekeeper policies.
- **Supply chain:** Image Integrity for signature verification is still in preview. Image Cleaner removes stale vulnerable images from nodes.
- **Isolation:** pod sandboxing with Kata containers is generally available for hostile multi-tenancy. Confidential containers on AKS remain in preview.
- **Secrets and data:** the Key Vault provider for the Secrets Store CSI driver for secrets, and KMS data encryption for etcd, which is always on for new clusters from Kubernetes 1.37.
- **Guard rails:** node resource group lockdown stops direct changes to cluster-managed resources.

See [Security architecture](#/security).

### Service mesh, GitOps and backup

- **Service mesh:** The Istio-based add-on is the supported managed mesh. It does not yet support ambient mode, multi-cluster meshes or Windows containers, and minor version upgrades are yours to trigger through canary revisions. The Open Service Mesh add-on loses support on 30 September 2027. Field experience: adopt a mesh for a named requirement, such as mutual TLS everywhere or fine-grained traffic policy, because it adds an upgrade stream and a failure domain.
- **GitOps:** Flux v2 through the `microsoft.flux` cluster extension, or the Argo CD extension, which is generally available for AKS.
- **Backup:** Azure Backup for AKS protects cluster resources and disk-based persistent volumes through a backup extension. It does not cover every volume type. See [Backup and recovery](#/backup-recovery). For most stateless clusters, the recovery plan is redeploy from Git plus restore data services, and backup is for the exceptions.

### Cost levers

- Right-size requests first. Node count follows pod requests, and node auto-provisioning or the cluster autoscaler can only pack what requests allow.
- Spot node pools for interruptible work, Arm-based sizes where images support them, reservations or a savings plan for the steady base.
- Scale user pools to zero and stop non-production clusters out of hours. Stop is not available with node auto-provisioning.
- Fewer, larger shared clusters reduce system pool and add-on overhead. More clusters increase isolation. Decide on purpose.
- The cost analysis add-on gives namespace-level cost on Standard and Premium tiers.

See [Cost levers by service](#/cost-by-service).

### GPU node pools

Create GPU sizes as dedicated user pools with taints so only GPU workloads land there. Microsoft recommends AKS-managed GPU node pools, which install the driver, device plugin and metrics exporter. The AI toolchain operator add-on automates model deployment on GPU nodes. GPU on Windows node pools is in preview. Behind a firewall, GPU nodes need the NVIDIA endpoints listed earlier. Capacity, not configuration, is usually the constraint: see [Models, deployment types and capacity](#/ai-models).

## Container Apps design decisions

### Environments and workload profiles

An environment is the boundary for networking, logging and Dapr configuration. Apps in one environment can call each other freely. Use one environment per workload and per security boundary, not one for the whole organization.

| Environment or profile | What you get | Notes |
| --- | --- | --- |
| Workload profiles environment | The default. Hosts the Consumption profile and any Dedicated profiles side by side | Required for user-defined routes, NAT gateway, private endpoints, serverless GPUs |
| Consumption-only environment | Legacy type | No user-defined routes or NAT gateway. Needs a much larger subnet. Do not create new ones |
| Express environment mode | A newer streamlined mode for HTTP web apps with fast provisioning | HTTP only. No jobs, Dapr, custom domains, GPUs or workload profiles. Microsoft may select compatible existing environments for automatic migration, with notice and an opt-out |
| Consumption profile | Serverless, up to 4 vCPUs and 8 GiB per replica, scale to zero | Billed per second of use |
| Dedicated profiles | General purpose, memory optimized, GPU and confidential node types, several apps per node | Billed per node plus a plan management charge |
| Flexible profile (preview) | Consumption-style billing on single-tenant compute with larger replicas and maintenance windows | Apps cannot scale to zero. Needs a larger subnet |

### Networking

- **Accessibility:** an external environment has a public address. An internal environment is reachable only through an internal load balancer in your VNet. Choose internal for anything fronted by Application Gateway, API Management or a private endpoint. The network type cannot be changed later.
- **Subnet:** a workload profiles environment needs a dedicated subnet delegated to the service, with a minimum of /27. The platform reserves addresses for itself, each dedicated node takes one and Consumption replicas share them. The subnet cannot be resized, so size for peak replicas plus revision overlap during deployments.
- **Private endpoints:** supported on workload profiles environments for private inbound access, including from Azure Front Door Premium. Public network access must be disabled. They incur the plan management charge.
- **Egress:** user-defined routes to a firewall and NAT gateway are supported in workload profiles environments. Outbound addresses are not guaranteed stable without a NAT gateway.
- **Managed resources:** with a custom VNet the platform creates a managed resource group holding a load balancer and, for external environments, public addresses. These are billed to you.

When egress goes through a firewall, the environment needs:

| Scenario | Allow |
| --- | --- |
| Always | `mcr.microsoft.com`, `*.data.mcr.microsoft.com`, `packages.aks.azure.com`, `acs-mirror.azureedge.net`, or the Microsoft container registry and Front Door first-party service tags |
| Azure Container Registry | Your registry address, `*.blob.core.windows.net`, `login.microsoft.com` |
| Managed identity | `*.identity.azure.net`, `login.microsoftonline.com`, `*.login.microsoftonline.com`, `*.login.microsoft.com` |
| Key Vault references | Your vault address and `login.microsoft.com` |

Apps on the Consumption profile also need the platform DNS service tag allowed. Check the Microsoft page for the current list before writing rules.

### Ingress

- HTTP ingress supports HTTP/1.1, HTTP/2, WebSockets and gRPC with TLS termination, managed certificates for public custom domains, IP restrictions, client certificates, cross-origin rules, session affinity and built-in authentication.
- The default request timeout is 240 seconds. Premium ingress, which runs the ingress proxies on a dedicated profile, allows longer idle timeouts.
- TCP ingress is available. Exposing it externally requires a VNet. An app can open a small number of additional TCP ports.
- There is no built-in WAF. Put Application Gateway in front of an internal environment, or Front Door Premium with a private link. See [Load balancing and application delivery](#/load-balancing).
- Traffic between apps is not encrypted by default. Peer-to-peer encryption is an environment setting.

### Revisions and traffic splitting

A revision is an immutable snapshot created when the app template changes (image, environment variables, scale rules). Configuration changes such as secrets and ingress settings apply to all revisions and do not create one.

- **Single revision mode** (default): a new revision replaces the old after it is ready. This is a zero-downtime rolling replacement.
- **Multiple revision mode:** several revisions run at once and you split traffic by percentage or address a revision by label. Use it for blue-green and canary releases.
- Session affinity works only in single revision mode. Secrets are shared, so a secret change does not version with a revision.

### Scaling and scale to zero

Scaling is KEDA under the surface. Rules can be HTTP concurrency, TCP connections, CPU, memory, or any supported event source such as Service Bus queue length. Defaults are zero to 10 replicas, with a ceiling of 1,000.

- Scale to zero needs a rule that can observe demand while no replica runs: HTTP or an event source. An app with no ingress and no event rule that reaches zero has no way to start again.
- Set minimum replicas to one or more for latency-sensitive apps, and to two or more for zone redundancy. Idle minimum replicas are billed at a lower idle rate on Consumption.
- Scale rules for Azure sources support managed identity, which removes connection strings from scale configuration.
- There is no vertical autoscaling.

### Jobs

Jobs run containers to completion and stop. Triggers are manual, a schedule in cron format, or an event source. Each execution can run replicas in parallel with a retry limit and a replica timeout. Jobs have no ingress and no Dapr. Typical uses are scheduled data tasks, queue-drained batch work and self-hosted pipeline runners. Platform maintenance can interrupt a long-running replica, so set a retry limit of at least one and make jobs restartable.

### Dapr

Dapr is offered as a managed sidecar with supported building blocks for service invocation, state, publish and subscribe, bindings, actors, secrets and configuration. Not everything in open-source Dapr is present: the workflow building block is not among the supported APIs, and component support is tiered, with only the first tier fully supported. Dapr versions are updated by the platform. Adopt it when the abstraction pays for itself, for example portable publish and subscribe across brokers. It is optional, and most line-of-business apps do not need it.

### Serverless GPUs, dynamic sessions and sandboxes

- **Serverless GPUs:** NVIDIA T4 and A100 on Consumption GPU profiles in workload profiles environments, billed per second with scale to zero. One container per app can use the GPU. Good for bursty inference. Dedicated GPU profiles exist for steady use.
- **Dynamic sessions:** pools of hypervisor-isolated sandboxes for running untrusted code, such as code generated by a language model, through a built-in code interpreter or your own container.
- **Sandboxes:** a newer resource for the same class of problem with suspend and resume. Microsoft now points new projects to Sandboxes over dynamic sessions. Its reliability guide says Sandboxes carry no availability SLA and no zone redundancy, so treat them as a utility, not a tier of your application.

See [Agents and orchestration](#/ai-agents).

### What you cannot do

- Call the Kubernetes API, install CRDs, operators or DaemonSets.
- Run privileged containers or anything needing host access.
- Run Windows containers. Images must be Linux on x64.
- Apply network policy between apps in an environment.
- Use exec or gRPC health probes.
- Mount Blob storage or Azure NetApp Files. Volumes are ephemeral storage or Azure Files.
- Expose UDP.
- Pick arbitrary VM sizes. You choose from workload profiles.

If two or more of these are requirements, the answer is AKS.

### Zone redundancy and reliability

- Enable zone redundancy when the environment is created. It cannot be added later, and it requires a VNet.
- It has no extra charge, but each app needs at least two replicas to benefit, so scale-to-zero apps are not zone-resilient at zero.
- Jobs running in a failed zone are marked failed. Design retries.
- Planned maintenance windows can be set per environment for apps on Dedicated profiles. Critical updates can still happen at any time.
- The SLA depends on your scale rules. Read the SLA document before quoting a number.
- Multi-region is two environments, a global router and a geo-replicated registry.

## Container Instances in more detail

- **Container groups:** containers that share a host, network and volumes, like a pod. Restart policy is always, never or on failure.
- **SKUs:** Standard, Confidential (hardware-attested trusted execution on AMD SEV-SNP, with an enforced policy listing what may run) and Spot (preview, with tight limits and no VNet support).
- **Standby pools:** pre-provisioned container groups that cut start time for workloads that need instances quickly.
- **NGroups (preview):** manages a set of container groups with rolling updates and zone spreading. It narrows the gap to an orchestrator but is still in preview.
- **Virtual nodes:** let an AKS cluster schedule pods onto Container Instances.
- **Networking:** a delegated subnet that holds only container groups. In a VNet, groups have no public address. For outbound, Microsoft's page states NAT gateway is the only supported configuration.

Use Container Instances when another service is orchestrating it for you, or when the thing you need is exactly one isolated container for a short time.

## Azure Container Registry

Every container platform depends on a registry at deployment, scale-out and node replacement. If the registry is unreachable, running containers continue but nothing new can start.

| Capability | Basic | Standard | Premium |
| --- | --- | --- | --- |
| Zone redundancy | Yes, default | Yes, default | Yes, default |
| Private endpoints | No | No | Yes |
| Geo-replication | No | No | Yes |
| Artifact cache rules | No | Yes | Yes |
| Customer-managed keys | No | No | Yes |
| Dedicated agent pools for Tasks | No | No | Yes (preview) |
| Connected registry | No | No | Yes |

- **Tier choice:** Premium for any production estate with private networking or more than one region. Microsoft's reliability guidance for production also says Premium.
- **Zone redundancy:** now enabled by default in all tiers in regions with availability zones, at no extra cost, and it cannot be turned off. Older documents and templates that set it as a Premium option are out of date.
- **Geo-replication:** one registry name with replicas in several regions, all writable, eventually consistent, each billed separately. The global endpoint routes to the best healthy replica. During a home region outage, push and pull continue, but configuration changes and Tasks do not. Replication is not a backup: a deleted image is deleted everywhere.
- **Private access:** private endpoints with the registry private DNS zone. Each endpoint uses several addresses, because data endpoints are separate, one per replica. Disabling public access stops hosted build agents and the quick build command unless you use a dedicated agent pool. Clients behind a firewall need the registry login server and its data endpoints.
- **Artifact cache:** pull-through cache for public and private upstream registries. It removes runtime dependency on Docker Hub and similar registries, and their rate limits, and it is what network isolated AKS clusters use for system images.
- **Tasks:** cloud builds, base image update triggers and scheduled runs. Tasks are tied to the home region and do not use availability zones.
- **Access control:** use Microsoft Entra identities. The admin user is off by default and should stay off. Repository-scoped permissions through attribute-based access control are available in all tiers and use new repository roles.
- **Signing:** Docker Content Trust is deprecated, can no longer be enabled on registries that did not already use it, and is removed on 31 March 2028. The replacement is Notary Project signing.
- **Still in preview:** soft delete, retention policy, artifact streaming, continuous patching.

> [!TIP]
> In a DR plan, treat the registry as a tier-zero dependency. A two-region application with a single-region registry cannot scale or redeploy when it most needs to. Replicate to every region that runs the workload, and import the public images you depend on into your own registry.

## Head-to-head

### AKS or Container Apps?

The honest answer for most line-of-business applications is Container Apps. A typical business system is a few APIs, a front end, some queue workers and a couple of scheduled jobs. Container Apps runs all of that with scaling, ingress, certificates and zero-downtime releases included, and nobody has to own a cluster. Microsoft's microservices guidance now says to start there.

Choose AKS when you can name the requirement:

- A dependency that ships as a Helm chart, operator or CRD.
- Deny-by-default network policy between components, or a mesh you control.
- Windows containers, privileged containers, UDP, custom node configuration.
- A platform team hosting many teams on shared clusters with namespace isolation and policy.
- Specific VM families, sustained GPU fleets, or very high density where node-level tuning pays.
- Runtime threat detection inside the container host as a compliance control.

| | Container Apps | AKS |
| --- | --- | --- |
| Team needs | Container basics | Kubernetes administration, or AKS Automatic plus Kubernetes literacy |
| Day-two work | Almost none | Upgrades, node images, add-ons, ingress, policy |
| Isolation unit | Environment | Namespace, node pool or cluster |
| Flexibility | Opinionated | Nearly unlimited |
| Cost shape | Follows usage, scales to zero | Baseline of system nodes and add-ons per cluster |

Field experience: "we might outgrow Container Apps" is rarely true for line-of-business systems, and moving a containerized app from Container Apps to AKS later is a manifests-and-pipeline exercise, not a rewrite. Moving the other way is just as feasible. The expensive mistake is running AKS for years for an application that never needed it. The second most expensive is forcing a platform with real Kubernetes needs into several Container Apps environments held together by workarounds.

### Container Apps or App Service?

- **App Service** when it is one web app or API, when you deploy code instead of images, when you need Windows, or when deployment slots and the App Service toolset are already part of how the team works.
- **Container Apps** when there are several services, any non-HTTP workers or jobs, a need for scale to zero, or per-service scaling.
- Both give private inbound access, VNet egress and managed certificates. Container Apps gives readiness probes and traffic-split revisions. App Service gives slots with swap and warm-up.
- Cost: App Service charges for plan instances all the time. Container Apps Consumption charges for use. A steady, always-busy app can be cheaper on a small App Service plan or a Dedicated profile. Many small or idle services are cheaper on Consumption.

### AKS Automatic or AKS Standard?

Start with Automatic unless something on this list applies. Microsoft describes it as the recommended production default.

- You need Windows node pools.
- You need a network plugin other than Azure CNI Overlay with Cilium, or a network policy engine other than Cilium.
- You must control node pools precisely: fixed sizes, custom node configuration, your own system pool.
- You need long-term support on the Premium tier, or cannot accept automatic upgrades on the stable channel. Automatic clusters are created on the Standard tier.
- Deployment safeguards in enforce mode would reject workloads you cannot change, such as vendor charts that need privileged settings.
- An organizational standard dictates ingress, egress or identity settings that Automatic preconfigures differently.

Automatic still supports custom VNets, private clusters and user-defined routing, so "we have a landing zone" is not by itself a reason for Standard. What Automatic gives in return is real: managed system node pools, node auto-provisioning, automatic upgrades and a pod readiness SLA that exists only there.

## Common mistakes

- **AKS chosen by default** for a small application, with no one assigned to operate it.
- **Production on the Free control plane tier.**
- **Firewall-forced egress without the AKS or Container Apps allow-list,** discovered when nodes fail to join or images stop pulling.
- **TLS inspection applied to platform traffic.**
- **Kubenet or Azure CNI Node Subnet in new designs,** copied from old templates.
- **NGINX ingress in new designs,** or no migration plan for existing ones.
- **Node pools created without zones,** or a single pool across zones for workloads with zonal disks.
- **Local accounts left enabled,** and secrets used where workload identity would do.
- **No upgrade plan:** no auto-upgrade channel, no maintenance window, pod disruption budgets that block drains, clusters months out of support.
- **Address space sized for today,** in flat network modes, with no room for surge.
- **One Container Apps environment for unrelated workloads,** treated as if it had internal boundaries.
- **Container Apps environment created without zone redundancy or with a minimal subnet,** both fixed at creation.
- **Scale to zero on a latency-sensitive API,** or on an app with no rule that can wake it.
- **Container Instances used as a production application host** with home-made scaling.
- **A single-region, Basic tier registry** behind a multi-region workload, or reliance on public registries at runtime.
- **Private cluster with no agreed DNS design,** so pipelines and operators cannot resolve the API server.

> [!REVIEW]
> Questions to ask when a design uses containers:
>
> - Which specific requirement needs the Kubernetes API? If none, why not Container Apps?
> - Who operates the platform, and what is their upgrade process and cadence? Which auto-upgrade and node image channels are set, and when are the maintenance windows?
> - AKS Automatic or Standard, and what did the team need that Automatic does not allow?
> - Which control plane tier? Is there an uptime SLA?
> - Which network plugin and data plane, and how many addresses are needed at peak, including upgrade surge?
> - What is the outbound type? If egress is through a firewall, where is the allow-list, who maintains it, and has a node scale-out and an upgrade been tested through it? Was a network isolated cluster considered?
> - How is the API server reached, by people and by pipelines? Who owns the private DNS zone?
> - Which ingress, and is it on a supported path? Where is the WAF?
> - How do workloads authenticate to Azure and to each other? Are local accounts disabled?
> - Are node pools or the environment spread across zones, and can the workload lose a zone at peak? Are disks zone-redundant or pods zone-pinned?
> - For Container Apps: workload profiles environment, internal or external, subnet size, zone redundancy set at creation, minimum replicas per app?
> - What cannot scale to zero, and what is the cold start for what can?
> - Which registry tier, is it private, is it replicated to every region that runs the workload, and are public images imported?
> - What is the recovery plan: redeploy from source, or restore? Has it been run? See [Backup and recovery](#/backup-recovery).
> - How are images scanned, signed and admitted? What detects a compromised container at runtime?
> - What is the cost floor of the platform with zero traffic?

## Related decision trees

- [Choose a container platform](#/tree/container-platform)
- [Choose a compute service](#/tree/compute-selection)
- [Choose an Azure Functions hosting plan](#/tree/functions-hosting-plan)
- [Design egress](#/tree/egress-design)
- [Choose a deployment strategy](#/tree/deployment-strategy)
- [All decision trees](#/trees)

## Sources

- [Choose an Azure container service](https://learn.microsoft.com/en-us/azure/architecture/guide/choose-azure-container-service)
- [General architectural considerations for choosing an Azure container service](https://learn.microsoft.com/en-us/azure/architecture/guide/container-service-general-considerations)
- [Comparing Container Apps with other Azure container options](https://learn.microsoft.com/en-us/azure/container-apps/compare-options)
- [Choose an Azure compute option for microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/design/compute-options)
- [Introduction to AKS Automatic](https://learn.microsoft.com/en-us/azure/aks/intro-aks-automatic)
- [AKS Free, Standard and Premium pricing tiers](https://learn.microsoft.com/en-us/azure/aks/free-standard-pricing-tiers)
- [Long-term support for AKS](https://learn.microsoft.com/en-us/azure/aks/long-term-support)
- [Supported Kubernetes versions in AKS](https://learn.microsoft.com/en-us/azure/aks/supported-kubernetes-versions)
- [Node auto-provisioning in AKS](https://learn.microsoft.com/en-us/azure/aks/node-auto-provisioning)
- [Cluster autoscaler overview](https://learn.microsoft.com/en-us/azure/aks/cluster-autoscaler-overview)
- [System node pools in AKS](https://learn.microsoft.com/en-us/azure/aks/use-system-pools)
- [Spot node pools in AKS](https://learn.microsoft.com/en-us/azure/aks/spot-node-pool)
- [Virtual nodes in AKS](https://learn.microsoft.com/en-us/azure/aks/virtual-nodes)
- [Configure availability zones in AKS](https://learn.microsoft.com/en-us/azure/aks/reliability-availability-zones-configure)
- [AKS CNI networking overview](https://learn.microsoft.com/en-us/azure/aks/concepts-network-cni-overview)
- [AKS legacy container networking interfaces](https://learn.microsoft.com/en-us/azure/aks/concepts-network-legacy-cni)
- [Azure CNI Overlay networking](https://learn.microsoft.com/en-us/azure/aks/concepts-network-azure-cni-overlay)
- [Azure CNI Powered by Cilium](https://learn.microsoft.com/en-us/azure/aks/azure-cni-powered-by-cilium)
- [Network policies in AKS](https://learn.microsoft.com/en-us/azure/aks/use-network-policies)
- [Advanced Container Networking Services](https://learn.microsoft.com/en-us/azure/aks/advanced-container-networking-services-overview)
- [Application routing add-on](https://learn.microsoft.com/en-us/azure/aks/app-routing)
- [Application routing add-on with Gateway API](https://learn.microsoft.com/en-us/azure/aks/app-routing-gateway-api)
- [What is Application Gateway for Containers](https://learn.microsoft.com/en-us/azure/application-gateway/for-containers/overview)
- [Migrate from Application Gateway Ingress Controller to Application Gateway for Containers](https://learn.microsoft.com/en-us/azure/application-gateway/for-containers/migrate-from-agic-to-agc)
- [Outbound types in AKS](https://learn.microsoft.com/en-us/azure/aks/egress-outboundtype)
- [Outbound network and FQDN rules for AKS clusters](https://learn.microsoft.com/en-us/azure/aks/outbound-rules-control-egress)
- [Control egress traffic using Azure Firewall in AKS](https://learn.microsoft.com/en-us/azure/aks/limit-egress-traffic)
- [Network isolated AKS clusters](https://learn.microsoft.com/en-us/azure/aks/concepts-network-isolated)
- [Private AKS clusters](https://learn.microsoft.com/en-us/azure/aks/private-clusters)
- [API Server VNet Integration](https://learn.microsoft.com/en-us/azure/aks/api-server-vnet-integration)
- [Access and identity options for AKS](https://learn.microsoft.com/en-us/azure/aks/concepts-identity)
- [Microsoft Entra Workload ID with AKS](https://learn.microsoft.com/en-us/azure/aks/workload-identity-overview)
- [Automatically upgrade an AKS cluster](https://learn.microsoft.com/en-us/azure/aks/auto-upgrade-cluster)
- [Node OS image auto-upgrade](https://learn.microsoft.com/en-us/azure/aks/auto-upgrade-node-os-image)
- [Planned maintenance for AKS](https://learn.microsoft.com/en-us/azure/aks/planned-maintenance)
- [Platform-initiated upgrades in AKS](https://learn.microsoft.com/en-us/azure/aks/platform-initiated-upgrades)
- [Azure Kubernetes Fleet Manager overview](https://learn.microsoft.com/en-us/azure/kubernetes-fleet/overview)
- [Kubernetes monitoring in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/containers/kubernetes-monitoring-overview)
- [Microsoft Defender for Containers](https://learn.microsoft.com/en-us/azure/defender-for-cloud/defender-for-containers-introduction)
- [Deployment safeguards in AKS](https://learn.microsoft.com/en-us/azure/aks/deployment-safeguards)
- [Istio-based service mesh add-on](https://learn.microsoft.com/en-us/azure/aks/istio-about)
- [GitOps with Flux v2](https://learn.microsoft.com/en-us/azure/azure-arc/kubernetes/conceptual-gitops-flux2)
- [GitOps with Argo CD](https://learn.microsoft.com/en-us/azure/azure-arc/kubernetes/tutorial-use-gitops-argocd)
- [AKS backup overview](https://learn.microsoft.com/en-us/azure/backup/azure-kubernetes-service-backup-overview)
- [AKS cost best practices](https://learn.microsoft.com/en-us/azure/aks/best-practices-cost)
- [AKS-managed GPU node pools](https://learn.microsoft.com/en-us/azure/aks/aks-managed-gpu-nodes)
- [Container Apps environments](https://learn.microsoft.com/en-us/azure/container-apps/environment)
- [Workload profiles in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/workload-profiles-overview)
- [Container Apps express overview](https://learn.microsoft.com/en-us/azure/container-apps/express-overview)
- [Networking in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/networking)
- [Virtual network configuration for Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/custom-virtual-networks)
- [Use Azure Firewall with Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/use-azure-firewall)
- [Ingress in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/ingress-overview)
- [Revisions in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/revisions)
- [Scaling in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/scale-app)
- [Jobs in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/jobs)
- [Dapr in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/dapr-overview)
- [Serverless GPUs in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/gpu-serverless-overview)
- [Dynamic sessions in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/sessions)
- [Containers in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/containers)
- [Billing in Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/billing)
- [Reliability in Container Apps](https://learn.microsoft.com/en-us/azure/reliability/reliability-container-apps)
- [Azure Functions on Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/functions-overview)
- [Azure Container Instances overview](https://learn.microsoft.com/en-us/azure/container-instances/container-instances-overview)
- [Virtual network scenarios for Container Instances](https://learn.microsoft.com/en-us/azure/container-instances/container-instances-virtual-network-concepts)
- [Reliability in Container Instances](https://learn.microsoft.com/en-us/azure/reliability/reliability-container-instances)
- [Azure Container Registry service tiers](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-skus)
- [Geo-replication in Container Registry](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-geo-replication)
- [Zone redundancy in Container Registry](https://learn.microsoft.com/en-us/azure/container-registry/zone-redundancy)
- [Reliability in Container Registry](https://learn.microsoft.com/en-us/azure/reliability/reliability-container-registry)
- [Artifact cache in Container Registry](https://learn.microsoft.com/en-us/azure/container-registry/artifact-cache-overview)
- [Docker Content Trust deprecation](https://learn.microsoft.com/en-us/azure/container-registry/container-registry-content-trust-deprecation)
- [Azure Red Hat OpenShift overview](https://learn.microsoft.com/en-us/azure/openshift/intro-openshift)
- [Azure Red Hat OpenShift release notes](https://learn.microsoft.com/en-us/azure/openshift/azure-redhat-openshift-release-notes)
