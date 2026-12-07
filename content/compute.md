# Compute services

This page helps you choose where application code runs on Azure: virtual machines, App Service, Azure Functions, a container platform, Batch, or one of the specialized platforms. It also gives the questions to ask when a team proposes one of them, with particular attention to hosting plans, zone redundancy rules and what each option needs from the network.

## The decision in one minute

Microsoft's compute decision tree starts with one split: are you migrating an existing workload or building a new one? Then it asks how much control you need. Use the same order in a review.

1. **Is there a hard platform constraint?** Commercial off-the-shelf (COTS) software that the vendor supports only on a named operating system, a VMware estate you must move as-is, a tightly coupled high performance computing (HPC) job, an OpenShift standard. These decide the answer before any preference does.
2. **Do you need the operating system?** If the workload needs kernel settings, agents, installers, domain join or licensed software tied to a host, you are on virtual machines (VMs), or on Managed Instance on App Service for Windows web apps that only need installers, registry and Component Object Model (COM) components.
3. **Is it packaged as a container, and does the team need the Kubernetes API?** If yes to both, Azure Kubernetes Service (AKS). If containers without Kubernetes, Azure Container Apps. The detailed comparison is in [Containers: AKS, Container Apps and more](#/containers).
4. **Is it short-lived, event-driven code?** Azure Functions on the Flex Consumption plan is the default.
5. **Is it a web app or API in a supported language?** App Service, or Static Web Apps when the front end is static files.

Everything else on this page is refinement of those five questions.

{{tree:compute-selection}}

> [!NOTE]
> A workload is rarely one compute service. Evaluate each component separately: a typical design is a web tier on App Service or Container Apps, event handlers on Functions and a scheduled job on Container Apps jobs. Mixing is fine. Mixing five services for five components that one platform could host is an operations cost nobody has budgeted.

## At a glance

| Option | Control | Scaling model (scale to zero?) | Cold start | Network integration | Maximum execution time | Pricing model | Operational burden | Zone redundancy |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Virtual Machines | Full operating system | Manual. No built-in scaling | None once running | Deployed in your virtual network (VNet) | None | For the time the VM is allocated, plus disks. Reservations, savings plan, Spot | High | Zonal: one VM is pinned to one zone. Spread several VMs yourself |
| Virtual Machine Scale Sets | Full operating system | Autoscale on metrics or schedule | New instances take VM boot time. Standby pools reduce it | In your VNet | None | Same as VMs | High | Instances spread across zones |
| App Service | Runtime or container. No OS access, except Managed Instance | Manual, rule-based autoscale, or automatic scaling on Premium v2 to v4. No scale to zero | None on dedicated plans with Always On | Private endpoint inbound, VNet integration outbound. App Service Environment v3 is injected into your subnet | No process limit. HTTP requests time out after roughly 230 to 240 seconds | Per plan instance, busy or idle | Low | Premium v2 to v4 and Isolated tiers, minimum two instances |
| Functions, Flex Consumption | Code. Container image in preview | Event-driven, per function, up to 1,000 instances. Scales to zero | Reduced. Removed with always-ready instances | Private endpoint inbound, VNet integration outbound | Default 30 minutes, no enforced maximum. HTTP responses within 230 seconds | Per execution and GB-second. Always-ready instances add a baseline charge | Very low | Yes, in listed regions. A zone-redundant app does not scale to zero |
| Functions, Premium | Code or Linux container | Event-driven, up to 100 instances (the Linux limit varies by region). At least one instance always billed | None: prewarmed instances | Same as Flex | Same as Flex | Per core-second and memory across running and prewarmed instances | Low | Yes, minimum two always-ready instances |
| Container Apps | Container. No Kubernetes API | Scale rules on HTTP, TCP, events, CPU or memory. Up to 1,000 replicas. Scales to zero | Only when scaled to zero | Environment in your VNet, internal or external. Private endpoint on the environment | Apps unbounded. HTTP request timeout 240 seconds. Jobs have a configurable replica timeout | Per vCPU-second and GiB-second plus requests on Consumption. Per node on Dedicated | Low | Environment setting, fixed at creation, needs a VNet |
| AKS | Full Kubernetes API. Node access on AKS Standard | Pod autoscalers plus cluster autoscaler or node auto-provisioning. User node pools can scale to zero | None for running pods. Node provisioning delay on scale-out | Nodes in your VNet. Public or private API server | None | Node VMs plus a control plane tier | High on Standard, medium on Automatic | Control plane zone-spread automatically. Node pool zones fixed at creation |
| Container Instances | One container group. No orchestration | None built in | Image pull and start for every group. Standby pools reduce it | Optional delegated subnet | None. Restart policy decides | Per container group, for the resources requested while it runs | Very low | Zonal pinning only, Standard SKU |
| Batch | Full VM, or containers on VMs | Pool scaling. Pools can scale to zero after jobs finish | Node allocation plus start task | Pools optionally in your VNet | Task lifetime up to 180 days | VM cost only. No charge for Batch itself | Medium | Zonal node placement, set when the pool is created |
| Static Web Apps | Static files plus an API | Fully managed | None for static content | Private endpoint inbound on Standard. No outbound VNet path | API requests limited to 45 seconds | Free plan, or Standard plan with bandwidth overage | Very low | Static content is globally distributed |
| Azure Red Hat OpenShift | Full OpenShift | Pod and cluster autoscaling | None for running pods | Nodes in your VNet | None | VMs plus an OpenShift license component on worker nodes | High | Deployed across zones automatically where the region supports them |
| Azure VMware Solution | vSphere, vSAN, NSX | Add or remove hosts | Not applicable | ExpressRoute-attached (Generation 1) or in a VNet (Generation 2) | None | Per dedicated host | Medium | Single zone per private cloud. Stretched clusters are a separate design |

Scale limits change. The figures above come from the Microsoft compute decision tree and service pages listed under Sources. Check the [Azure subscription and service limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits) page before you commit to a number in a design.

> [!CHANGED]
> What moved since about 2023. Details are in the sections below.
>
> - **Functions:** Flex Consumption is the recommended serverless plan. The Consumption plan is labeled legacy, and Linux Consumption retires on 30 September 2028. The .NET in-process model reached end of support on 10 November 2026.
> - **App Service:** Premium v4 and Isolated v4 tiers exist. Managed Instance on App Service is generally available for Windows. Zone redundancy needs two instances, not three, and can be turned on for existing plans. Docker Compose multi-container apps retire on 31 March 2027 in favor of sidecars.
> - **Scale sets:** Flexible orchestration is the recommended mode and the default in the command-line tools.
> - **VM families:** v6 and v7 are the current generations. Dv2, Dv3, Ev3, F, Fsv2, older B and A series all have announced retirement dates between 2028 and 2029.
> - **Outbound access:** new virtual networks created with current API versions default to private subnets with no default outbound internet access.
> - **Retired or retiring:** Azure Spring Apps (31 March 2028), Cloud Services extended support (31 March 2027), App Service Environment v1 and v2 (retired 31 August 2024), App Service on Azure Arc (retired 31 March 2026), Azure HPC Cache (retired 30 September 2025), GPU container groups on Container Instances (retired 14 July 2025).
> - **Renamed:** Azure Stack HCI is now Azure Local. Windows 365 Frontline is now Windows 365 Flex.

## Virtual machines and scale sets

### Azure Virtual Machines

Infrastructure as a service (IaaS). You get a virtual machine in your virtual network and you own everything from the operating system up.

- **Best fit:** COTS software with host-level installers or vendor support statements that name an OS. Lift-and-shift migrations where the timeline does not allow refactoring. Databases and middleware with no managed equivalent. Workloads that need specific hardware: high memory, local NVMe, InfiniBand, graphics processing units (GPUs), confidential computing.
- **Avoid when:** The workload is a standard web app, API or container that a platform service can host. The team has no patching, backup and hardening process. "We might need the OS one day" is not a requirement.
- **Pros:** Widest choice of sizes and operating systems. Full control and portability. Every Azure network and storage feature is available. Predictable performance per instance.
- **Cons and trade-offs:** You patch, harden, back up, monitor and scale it. High availability is a design you build, not a setting. Capacity for a given size in a given zone is not guaranteed unless you reserve it.
- **Gotchas:** A VM pinned to a zone is zonal, not zone-redundant: on its own it does not survive a zone outage. New virtual networks default to private subnets, so a VM has no internet path until you add a NAT gateway, load balancer outbound rule, public IP or a route to a firewall. Trusted launch is the default security type for new Generation 2 VMs. Older size families have announced retirement dates and capacity growth restrictions, so check the family before approving a design that pins a size.
- **Cost model:** Billed for the time the VM is allocated, plus disks, public IPs and egress. Discounts come from reservations and savings plans (billing commitments), Azure Hybrid Benefit (existing licenses) and Spot (evictable capacity). See [Cost levers by service](#/cost-by-service).
- **Reliability:** Microsoft's guidance is to use scale sets in Flexible orchestration across zones for the widest feature set. The scale set documentation lists 99.95% for instances spread across fault domains and 99.99% for instances spread across multiple zones. Availability sets remain supported but do not protect against a zone failure. See [Reliability fundamentals](#/reliability-fundamentals).

#### Reading a VM size name

The name encodes family, vCPU count, feature letters and generation. `D8ps_v6` is the D (general purpose) family, 8 vCPUs, `p` for an Arm processor, `s` for Premium SSD support, generation 6. Useful letters: `a` AMD, `p` Arm, `d` local temporary disk, `s` premium storage capable, `b` higher remote storage throughput, `m` memory intensive, `l` low memory, `i` isolated, `e` confidential (Intel TDX), `r` remote direct memory access (RDMA) networking. No processor letter means Intel.

| Category | Families | Typical use |
| --- | --- | --- |
| General purpose | A, B, D, DC (confidential) | Web tiers, small databases, development |
| Compute optimized | F, FX | Batch, gaming, analytics, application servers |
| Memory optimized | E, Eb, EC (confidential), M | Relational databases, in-memory caches, SAP |
| Storage optimized | L | High local throughput and input/output |
| GPU accelerated | NC, ND, NG, NV | Model training and inference, rendering, virtual desktops |
| High performance compute | HB, HC, HX | Tightly coupled HPC with InfiniBand |

Microsoft now publishes a lifecycle for sizes: Current (v6 and v7 general purpose), Extended (v4 and v5), End of Life (v1 to v3 with an announced retirement) and Retired. Arm-based sizes run on Microsoft Cobalt processors: Cobalt 100 in the v6 "p" series and Cobalt 200 in the v7 "p" series.

> [!WARNING]
> Announced retirements that still show up in proposed designs: D, Ds, Dv2, Dsv2 and Ls series on 1 May 2028. Av2, original B, F, Fs, Fsv2, G, Gs and Lsv2 on 15 November 2028. Dv3, Dsv3, Ev3 and Esv3 on 15 November 2029. Many of these have had capacity growth restrictions since July 2026, and new subscriptions cannot deploy them. Treat any design that names one of them as needing a size change now. The current list is on the [VM size retirements page](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/lifecycle/retirements-and-capacity-restrictions).

#### Purchase and placement options

| Option | What it does | Use it when | Watch |
| --- | --- | --- | --- |
| Spot VMs | Unused capacity at a variable, lower price | Interruptible work: batch, build agents, stateless scale-out | Evicted with 30 seconds' notice. No service level agreement (SLA). B-series not supported. Cannot convert a VM to or from Spot |
| On-demand capacity reservation | Reserves capacity for one size in a region or zone, no term | You must be sure capacity exists for a failover or a launch | Billed at the VM rate whether used or not. Not for Spot, dedicated hosts or availability sets. A VM must reference the reservation group to use it |
| Reservations and savings plan | Billing discount for a commitment | Steady usage | A reservation is a discount only. It does not guarantee capacity |
| Azure Dedicated Host | A physical server for one subscription | Licensing by physical core, hardware isolation rules, control over maintenance timing | Billed per host regardless of VMs placed. One size series per host. A host group sits in one zone, so use at least two hosts |
| Confidential VMs | Memory encrypted by the processor (AMD SEV-SNP or Intel TDX) | Regulation or threat model requires protection from the host operator | No Azure Site Recovery and no live migration. Azure Backup support is in preview. Smaller set of sizes and regions |
| Azure Compute Fleet | One API call to launch a mix of Spot and standard VMs across sizes and zones | Large, flexible capacity requests | A building block, not a scheduler. Multi-region and attribute-based selection are in preview |

> [!TIP]
> Reservations and capacity reservations solve different problems and combine well. A disaster recovery (DR) design that assumes "we will start VMs in the second region when needed" has no capacity guarantee unless a capacity reservation exists there. Ask which one the team means. See [Disaster recovery strategies](#/dr-strategies).

### Virtual Machine Scale Sets

A scale set manages a group of VMs: it spreads them across zones or fault domains, replaces unhealthy ones and scales the count.

- **Best fit:** Any group of two or more VMs doing the same job, including ones that do not autoscale. Stateless tiers behind a load balancer. Worker fleets that mix Spot and standard capacity.
- **Avoid when:** Each VM is unique and hand-configured. A platform service already does the scaling for you.
- **Pros:** Zone spreading, automatic instance repair, autoscale, rolling upgrades. Flexible mode uses standard VM resources, so backup, Site Recovery and VM-level tooling work.
- **Cons and trade-offs:** You still own the image, patching and application deployment. Autoscale reacts in minutes, limited by VM boot and configuration time.
- **Gotchas:** The orchestration mode cannot be changed after creation. Flexible mode requires explicit outbound connectivity. Automatic zone balance deletes and recreates instances, so it suits stateless workloads only, and it is not a zone-down recovery mechanism.
- **Cost model:** Same as the VMs it contains.
- **Reliability:** Spread across three zones with enough instances to lose one zone and still carry peak load.

**Flexible or Uniform?** Flexible is Microsoft's recommended mode and has been the default for scale sets created with Azure CLI and PowerShell since November 2023.

| | Flexible | Uniform |
| --- | --- | --- |
| Instance type | Standard VMs. You can mix sizes, mix Spot and standard, attach existing VMs | Identical instances from one model |
| Scale | Up to 1,000 instances | Up to 1,000, or 600 from a custom image |
| Features only here | Instance mix, standby pools, Spot priority mix, Azure Backup and Site Recovery support | Required by Service Fabric. Automatic operating system image upgrade is generally available here and in preview on Flexible |
| Choose when | Default for everything new | A dependency requires it |

## App Service

### Azure App Service

A managed platform for HTTP workloads: web apps, APIs and their background jobs. You deploy code or a container. Microsoft runs the web servers, load balancer and operating system.

- **Best fit:** Web apps and APIs in .NET, Java, Node.js, Python or PHP. Teams that want deployment slots, built-in authentication, autoscale and managed certificates without learning a container platform. Containerized web apps that need none of the microservice features of Container Apps.
- **Avoid when:** The workload is not HTTP: queue processors with event-driven scale, raw TCP or UDP services, GPU work. You need scale to zero. You run many small services that should scale independently, because every app in a plan shares the plan's instances.
- **Pros:** Low operational burden. Deployment slots with warm-up and swap. Private endpoints and VNet integration from the Basic tier up. Mature diagnostics. Windows and Linux, code and containers.
- **Cons and trade-offs:** You pay for plan instances whether they are busy or idle. Less control than containers on a platform you can shape. Scaling is per plan unless you enable per-app scaling.
- **Gotchas:** HTTP requests are cut off after about 230 seconds on Windows and 240 seconds on Linux, so long operations need an asynchronous pattern. Premium v4 has no stable outbound IP addresses: use a NAT gateway if a downstream firewall needs a fixed address. A plan can only move to a newer tier, or enable zone redundancy, if the underlying scale unit supports it. Otherwise you redeploy to a new plan. A private endpoint does not remove public access by itself. Disable public access explicitly.
- **Cost model:** Per instance of the plan, per second, by tier and size. Slots, custom domains and managed certificates carry no extra charge, but slots consume the plan's capacity. Zone redundancy has no separate charge, but forces a minimum of two instances.
- **Reliability:** Zone redundancy on Premium v2 to v4 and Isolated tiers. Single region: multi-region needs a second plan and a global router. See [Load balancing and application delivery](#/load-balancing).

#### Plan tiers

| Tier | Compute | Scale-out and slots | Notes |
| --- | --- | --- | --- |
| Free, Shared | Shared VMs, CPU quota | None | Evaluation only |
| Basic | Dedicated | Manual, up to 3 instances. No slots | VNet integration and private endpoints are available. No autoscale |
| Standard | Dedicated | Rule-based autoscale, up to 10 instances. 5 slots | No zone redundancy. Field experience: new production work usually goes straight to a Premium tier |
| Premium v2, v3 | Dedicated | Up to 30 instances. 20 slots. Automatic scaling | Zone redundancy available. Windows containers run on Premium v3 or Isolated tiers |
| Premium v4 | Dedicated, newest hardware with NVMe local storage and memory-optimized sizes | Up to 30 instances. 20 slots. Automatic scaling | Windows code, Linux code and Linux containers. No Windows containers. Not in every region or scale unit |
| Isolated v2, Isolated v4 | Dedicated, inside an App Service Environment v3 | Up to 100 instances per plan | Single-tenant, in your subnet |

- **Scaling choices:** Rule-based autoscale (Standard and up) scales the whole plan on metrics or a schedule. Automatic scaling (Premium v2 to v4) scales each app on HTTP traffic with always-ready and prewarmed instances, billed per second. Use one method per plan. Automatic scaling is not supported for deployment slot traffic and disables session affinity.
- **Linux or Windows:** Choose Linux unless the app needs .NET Framework, Windows-only components or Windows containers. Sidecars are Linux only. Auto swap is Windows only. Managed Instance is Windows only. A plan is one operating system, so mixed estates need two plans.
- **Custom containers:** Linux containers run on Basic and above. Windows containers need Premium or Isolated tiers, and not Premium v4. Persistent shared storage under `/home` is off by default for Linux custom containers.
- **Sidecars:** A Linux app can run one main container and up to nine sidecar containers that share localhost. This replaces Docker Compose multi-container apps, which retire on 31 March 2027. Only ports 80 and 8080 are reachable from outside.
- **Deployment slots:** Standard, Premium and Isolated tiers. A swap warms the source slot with the target's settings before routing switches. App settings and connection strings swap unless marked as slot settings. Custom domains, scale settings, managed identities, VNet integration and private endpoints stay with the slot. See [Choose a deployment strategy](#/tree/deployment-strategy).

#### Zone redundancy rules

- Supported on Premium v2, v3, v4 and on Isolated tiers in an App Service Environment v3.
- Minimum two instances. The platform enforces the minimum.
- Can be enabled or disabled on an existing plan, but only when the plan's scale unit supports zones. If it does not, you redeploy to a new plan.
- Instances are spread across at least two zones, on a best-effort balance.
- With per-app scaling, plan-level zone redundancy does not guarantee that each app has instances in more than one zone.
- During a zone outage, Azure does not guarantee that scale-out requests succeed. Microsoft's guidance is to over-provision so the surviving zones carry the load.

> [!TRADEOFF]
> Zone redundancy on App Service is cheap to switch on and easy to under-size. Two instances across two zones means losing a zone halves capacity at the moment scale-out is least reliable. Size for the load you must carry with one zone gone.

### App Service Environment v3

A single-tenant deployment of App Service injected into a subnet of your virtual network. Versions 1 and 2 retired on 31 August 2024.

- **Best fit:** More than 30 instances per plan. A requirement for single-tenant compute or dedicated hosts. A fully internal platform with one inbound address and no multitenant front end. Many apps that share one network boundary.
- **Avoid when:** Private endpoints plus VNet integration on Premium tiers already meet the isolation requirement. That is most cases since private endpoints became available on multitenant plans.
- **Pros:** Up to 100 instances per Isolated plan and 200 across the environment. Hosts Windows and Linux apps, containers, Functions and Logic Apps Standard. No platform networking dependencies inside your VNet, so you can route all outbound traffic through a firewall and only allow what your apps need.
- **Cons and trade-offs:** Isolated tier pricing is higher per instance. An empty environment is still charged as one instance. Changing the zone redundancy setting takes 12 to 24 hours to complete.
- **Gotchas:** The subnet must be empty and delegated. Microsoft recommends a /24. Dedicated host environments cannot be zone redundant. Enabling zones raises any plan with fewer than three instances to three.
- **Cost model:** Per Isolated instance. An empty environment is billed as one Windows I1v2 instance. Dedicated host environments are billed for two hosts plus a per-core rate.
- **Reliability:** Zone redundancy is set on the environment and on each plan.

### Managed Instance on App Service

A plan-scoped option, generally available for Windows web apps on Premium v4 sizes in selected regions. It keeps the App Service management model but lets you customize the operating system with PowerShell install scripts, registry settings, mapped storage and COM or Windows Installer (MSI) components, with just-in-time Remote Desktop through Azure Bastion for diagnostics.

- **Best fit:** Legacy .NET Framework apps that would otherwise need VMs only because of an installer, a registry key or a COM dependency.
- **Avoid when:** The app needs domain join, Kerberos or NTLM: identity is Microsoft Entra ID and managed identity only. It needs WebJobs, non-HTTP listeners, Linux or containers. You need it inside an App Service Environment.
- **Gotchas:** Changes made over Remote Desktop do not persist. Everything permanent goes in the install scripts. Region availability is narrow, so check before promising it in a migration plan.

## Azure Functions

Event-driven code with triggers and bindings. The programming model is the same on every hosting option. The hosting plan decides scaling, networking, cold start and price, and choosing it is the real decision.

- **Best fit:** Short, event-driven work: queue and topic handlers, change feed processors, timers, webhooks, lightweight APIs. Orchestration with Durable Functions.
- **Avoid when:** The work is a long-running process with no natural event boundary: use a Container Apps job or Batch. The app is a full web application: use App Service or Container Apps. You need a workflow designer and hundreds of connectors: see [APIs, workflows and integration](#/integration).
- **Pros:** Scale follows events without configuration. Scale to zero. Bindings remove boilerplate for Azure services. The same code moves between plans.
- **Cons and trade-offs:** The host needs a storage account, which becomes a dependency to secure and to make resilient. Cold start exists on any plan that scales to zero. Debugging distributed, event-driven flows takes good telemetry.
- **Gotchas:** An HTTP-triggered function must respond within 230 seconds on every plan. Where there is no maximum timeout, running executions still get only a grace period: 60 minutes at scale-in on Flex Consumption and Premium, and 10 minutes at platform updates. You cannot move an app between plans in place: migrating to Flex Consumption creates a new app.
- **Cost model:** By plan, in the table below.
- **Reliability:** Functions is a single-region service. Microsoft's multi-region patterns are active-active for HTTP triggers behind Azure Front Door, and active-passive for other triggers, relying on the event source's own geo-recovery. See [Messaging and eventing](#/messaging).

| Hosting option | Status | Scale | Cold start | Networking | Timeout (default / maximum) | Billing | Choose when |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Flex Consumption | Generally available, Linux only | To zero, up to 1,000 instances per function group, per-function scaling | Reduced. Always-ready instances remove it | Private endpoints, VNet integration | 30 minutes / unbounded | Executions and GB-seconds, with a monthly free grant on demand. Always-ready adds a baseline | Default for new serverless apps |
| Premium (Elastic Premium) | Generally available, Windows and Linux, Linux containers | At least one instance, up to 100 | None: always-ready and prewarmed instances | Private endpoints, VNet integration, Hybrid Connections on Windows | 30 minutes / unbounded | Core-seconds and memory. At least one instance always billed | Windows is required, several apps should share a plan, or steady high load |
| Dedicated (App Service plan) | Generally available | Manual or rule-based autoscale | None with Always On | As App Service, including App Service Environment | 30 minutes / unbounded | App Service plan rates | Spare capacity on an existing plan, fixed cost, or an App Service Environment |
| Container Apps | Generally available hosting option, Linux containers only | To zero, up to 1,000 replicas | Only when minimum replicas is zero | As the Container Apps environment | 30 minutes / unbounded | Container Apps rates | Functions next to other containers, custom images, GPUs |
| Consumption (legacy) | Windows: available. Linux: retiring 30 September 2028 | To zero, up to 200 instances on Windows | Yes | No VNet integration, no private endpoints | 5 minutes / 10 minutes | Executions and GB-seconds | Existing Windows apps only |

### Flex Consumption

The recommended serverless plan. It adds what the old Consumption plan lacked: VNet integration, private endpoints, a choice of instance memory (512 MB, 2,048 MB or 4,096 MB), per-function scaling and optional always-ready instances.

- **Gotchas:** Linux only, so no .NET Framework. One app per plan. No deployment slots: deployments use a site update strategy, where recreate is the default and rolling updates are opt-in and still in preview in some regions. The in-process .NET model is not supported. A regional memory quota per subscription caps total running instances, so large estates need a quota request. Not every region, and not Azure Government.
- **Zone redundancy:** Generally available in listed regions. The platform keeps at least two always-ready instances per function group, so a zone-redundant Flex Consumption app does not scale to zero and has a standing cost. The host storage account must be zone-redundant storage.
- **Containers:** A worker-only container image model is in preview for apps that need OS-level dependencies. It has no Durable Functions support yet.

### Premium, Dedicated and Container Apps hosting

- **Premium:** Sizes EP1 to EP3. Use it when you need Windows, when several function apps should share warm capacity, or when cost is dominated by executions. Triggers that read from sources inside a VNet only scale beyond the prewarmed count when runtime scale monitoring is enabled. HTTP apps restricted to a private endpoint scale out to at most 20 instances. Zone redundancy needs two always-ready instances.
- **Dedicated:** Enable Always On, or the runtime goes idle after a few minutes without traffic. Scale is slower than the event-driven plans. Correct when the plan already exists and has headroom. Wrong as a default.
- **Container Apps:** Create the app as a container app with the Functions kind, the native model. The older integration through the App Service resource provider is documented as legacy. No deployment slots: use revisions. Each revision needs its own storage account. This is also the only Functions hosting with GPU support.
- **Kubernetes with KEDA:** Still documented, but as a community-supported open-source effort. Microsoft points to Container Apps hosting for a fully supported option.

{{tree:functions-hosting-plan}}

### Durable Functions and its backends

Durable Functions adds stateful orchestrations, activities and entities. State lives in a backend that you choose, and you cannot migrate data from one backend to another later.

| Backend | Status | Use when |
| --- | --- | --- |
| Durable Task Scheduler | Managed service, Microsoft's recommended backend. Dedicated SKU (capacity units, high availability needs three) and Consumption SKU (pay per action, no high availability option) | Default for new work. Built-in dashboard, managed identity, private endpoints |
| Azure Storage | Bring your own, the original default | Low volume, lowest cost, no extra service to approve |
| Microsoft SQL (MSSQL) | Bring your own | Disconnected or portable deployments, or existing SQL operations skills |
| Netherite | Bring your own. Support ends 31 March 2028 | Do not start new work on it |

The Durable Task SDKs let the same orchestration model run without Functions on Container Apps, AKS or VMs. They work only with Durable Task Scheduler.

> [!WARNING]
> Three retirements to look for in existing function apps: the .NET in-process model (support ended 10 November 2026: move to the isolated worker model), runtime version 1.x (support ended 14 September 2026) and Linux Consumption (retires 30 September 2028). A proposal to "lift the functions as they are" may hide all three.

## Container platforms in brief

The full comparison, with design decisions for each platform, is in [Containers: AKS, Container Apps and more](#/containers). The summary for compute selection:

### Azure Container Apps

- **Best fit:** Containerized APIs, microservices, event-driven workers and jobs where the team wants scale rules, revisions, service discovery and scale to zero without running Kubernetes. Microsoft's microservices guidance says to start here.
- **Avoid when:** You need the Kubernetes API, custom resource definitions (CRDs), operators, network policy between components, Windows containers or privileged containers.
- **Pros:** Low operational burden. Scale to zero. Jobs, Dapr, serverless GPUs. Workload profiles give dedicated hardware when needed.
- **Cons and trade-offs:** An environment is one security boundary with no finer-grained isolation inside it. Fewer knobs than AKS by design.
- **Gotchas:** Subnet size and zone redundancy are fixed when the environment is created. User-defined routes need a workload profiles environment.
- **Cost model:** Per vCPU-second and GiB-second with a monthly free grant on Consumption, per node on Dedicated profiles.
- **Reliability:** Zone redundancy per environment, with at least two replicas per app.

### Azure Kubernetes Service

- **Best fit:** Workloads that need the Kubernetes API and ecosystem, platform teams hosting many workloads on shared clusters, Windows containers at scale, GPU node pools, strict east-west controls.
- **Avoid when:** Nobody will own cluster upgrades, node images, ingress and policy. AKS Automatic removes much of this but not all.
- **Pros:** Most configurable. Any VM size. Full ecosystem.
- **Cons and trade-offs:** Highest operational burden of the application platforms. Upgrades are continuous and mandatory.
- **Gotchas:** Forced egress through a firewall needs a specific allow-list or the cluster breaks. Ingress and network plugin choices have changed and some have retirement dates.
- **Cost model:** Node VMs plus the control plane pricing tier.
- **Reliability:** Zone-spread control plane, node pools across zones, an uptime SLA on Standard and Premium tiers.

### Azure Container Instances

- **Best fit:** A single container group that runs and stops: a task, a build agent, a burst target for AKS virtual nodes, a confidential container.
- **Avoid when:** You need scaling, load balancing, rolling updates or more than a handful of instances. That is orchestration, and Container Instances does not provide it.
- **Gotchas:** GPU container groups were retired on 14 July 2025. Spot containers are in preview.

## Azure Batch

A scheduler and pool manager for large-scale parallel and HPC jobs. Batch creates pools of VMs, installs your application, queues tasks and retries them.

- **Best fit:** Thousands of independent tasks (rendering, simulation, risk calculation, media transcoding). Tightly coupled Message Passing Interface (MPI) jobs on RDMA-capable sizes. Work that needs specific VM families, including GPU and HPC sizes, and that should run on Spot capacity.
- **Avoid when:** The job is a small scheduled task: a Container Apps job is simpler. Work is event-driven and short: use Functions. The team already runs an HPC scheduler such as Slurm: use Azure CycleCloud.
- **Pros:** No charge for the service. Scales pools to zero between jobs. Any VM size. Container tasks supported on VM pools. Task dependencies, retries and job schedules built in.
- **Cons and trade-offs:** Command-line application model: you package executables, not services. You manage images, start tasks and pool lifecycle. Local and remote debugging are limited.
- **Gotchas:** Choose the pool allocation mode early. Batch service mode is the default. User subscription mode creates the VMs in your own subscription and needs a Key Vault and extra registration, so choose it only for a reason. Classic node communication retired on 31 March 2026: pools use simplified communication, which needs outbound port 443 to the Batch node management service tag and no inbound ports. Spot nodes have no SLA and can only be evicted for capacity.
- **Cost model:** You pay for the VMs, disks and data transfer only.
- **Reliability:** Zonal node placement is chosen when the pool is created and is best effort. You cannot control the split across zones. Batch is single region: a second account and pool in another region is your DR design.

## Azure Static Web Apps

Hosting for static front ends (single-page applications and static site generators) with globally distributed content, pull request preview environments and an optional API.

- **Best fit:** JavaScript front ends and documentation sites with a small API, deployed from GitHub or Azure DevOps.
- **Avoid when:** The site is server-rendered by a framework that needs a long-running process, the API needs WebSockets, or the API backend must be network isolated.
- **Pros:** Very low cost and effort. Built-in authentication, staging environments, free certificates.
- **Cons and trade-offs:** The API is reached only through the `/api` route, HTTP only, with a 45-second request limit. Tight plan quotas on app size and custom domains.
- **Gotchas:** A private endpoint (Standard plan) removes public access and also removes the global distribution: the app is then served only from the region of the endpoint. Private endpoints cannot be combined with enterprise-grade edge. Linked "bring your own" backends (Functions, App Service, Container Apps, API Management) need the Standard plan and cannot be network isolated. The Dedicated plan was retired on 31 October 2025, and the database connections feature ended on 30 November 2025.
- **Cost model:** Free plan with no SLA, or a flat Standard plan per app with bandwidth overage.
- **Reliability:** Static content is globally distributed by the platform. The API has the reliability of whichever backend you link.

## Specialized and adjacent platforms

**Azure Virtual Desktop and Windows 365.** Both deliver Windows desktops, and they are not general application hosting. Azure Virtual Desktop is a virtualization service on Azure VMs that you size and run in host pools, either personal (one user per session host) or pooled (multi-session Windows, which is exclusive to this service). You bring eligible per-user licenses and pay for the Azure infrastructure, so cost follows usage and your scaling discipline. Windows 365 is software as a service: a Cloud PC per user at a fixed monthly price, with Enterprise, Business and Flex (formerly Frontline) editions. Choose Azure Virtual Desktop for pooled desktops, published applications and control over the VMs. Choose Windows 365 for predictable per-user cost and minimal operations. Session hosts need outbound access to a published list of service endpoints, which matters behind a central firewall.

**Azure Red Hat OpenShift.** A managed OpenShift cluster, jointly engineered, operated and supported by Microsoft and Red Hat. Choose it when the organization has standardized on OpenShift, not as a general alternative to AKS. Details are in [Containers](#/containers).

**Azure Service Fabric.** A distributed systems platform with a strong focus on stateful services. It is supported and has no retirement date, and managed clusters are the simpler resource model, but Microsoft's compute decision tree now lists it only under specialty workloads ("complex, intermixed state and compute with opinionated programming models") and its microservices guidance no longer mentions it. Keep existing Service Fabric applications where the programming model earns its place. Do not select it for new work without a specific reason, and expect a reviewer to ask for one.

**Azure Spring Apps.** Retiring. All plans entered a three-year retirement period on 17 March 2025 and retire on 31 March 2028. No new customers have been accepted since March 2025. Microsoft recommends Azure Container Apps or AKS as the replacement, with App Service as an alternative. Any design that still proposes Spring Apps should be rejected.

**Azure Cloud Services.** Cloud Services (classic) is gone. Cloud Services (extended support) is deprecated and retires on 31 March 2027. Any remaining deployment needs a funded migration plan now.

**Azure VMware Solution.** Private clouds of VMware vSphere, vSAN and NSX on dedicated bare-metal hosts, with a minimum of three hosts and up to 16 per cluster. Use it to move a VMware estate without converting VMs, to exit a datacenter on a deadline, or to keep VMware-based tooling and skills. It is not a target for new cloud-native work. Generation 1 private clouds attach through ExpressRoute. Generation 2 private clouds, on the AV64 host type only, sit directly in a virtual network. Since 1 November 2025 new purchases no longer include the VMware Cloud Foundation license, so you bring a portable subscription. That changes the cost comparison with native VMs and should be modeled explicitly.

**HPC.** Three layers. HPC VM families (HB and HX with InfiniBand, plus GPU families) are the hardware. Azure Batch is the managed scheduler. Azure CycleCloud is for teams that want to run their own scheduler (Slurm, PBS Professional, LSF, Grid Engine, HTCondor) with Azure doing the provisioning, and CycleCloud Workspace for Slurm is a marketplace template that deploys a working Slurm environment. For shared high-throughput storage, Azure Managed Lustre is the managed parallel file system. Azure HPC Cache retired on 30 September 2025. The HC and HBv2 series retire on 31 May 2027.

**GPU compute.** GPU capacity is offered as VM families (NC, ND, NV, NG), AKS GPU node pools, Container Apps serverless GPUs and dedicated GPU profiles, Batch pools and Azure Machine Learning compute. The choice is mostly an AI hosting decision, covered in [Models, deployment types and capacity](#/ai-models) and the [AI hosting compute tree](#/tree/ai-hosting-compute).

**Azure Arc.** A control plane, not a compute service. It projects servers, Kubernetes clusters and SQL Server instances that run elsewhere into Azure Resource Manager, so Azure Policy, Microsoft Defender for Cloud, Azure Monitor and role-based access control apply to them. Some Azure services can then run on Arc-enabled Kubernetes, including Azure Container Apps and data services. App Service, Functions and Logic Apps on Arc were retired on 31 March 2026 without leaving preview. The Arc control plane is free, and the attached services are charged.

**Azure Local.** The new name for Azure Stack HCI: Microsoft's infrastructure for running VMs, AKS and Azure Virtual Desktop session hosts on hardware you own, managed through Arc. Priced per physical core. Use it when data residency, latency to plant or site equipment, or limited connectivity keeps the workload out of an Azure region. A disconnected operations option exists for eligible customers. It is not cheaper cloud: you carry hardware, facilities and lifecycle.

**AKS on Azure Local and at the edge.** Microsoft now groups its non-cloud Kubernetes offers as AKS Hybrid and Edge: AKS on Azure Local (included with Azure Local, no SLA), AKS Edge Essentials for small Windows devices, and AKS on Windows Server. They share tooling with AKS but have a narrower feature set and their own support matrix, so do not assume a cloud AKS design ports unchanged.

**Azure Logic Apps.** A workflow service, not a place to run arbitrary code. It appears in compute discussions because it competes with Functions for integration work. See [APIs, workflows and integration](#/integration) and the [integration service tree](#/tree/integration-service).

## Head-to-head

### App Service or Container Apps?

| Question | App Service | Container Apps |
| --- | --- | --- |
| What do you deploy? | Code or a container | Containers only |
| Workload shape | Web apps and HTTP APIs, with WebJobs for background work | HTTP, TCP, event-driven workers, jobs |
| Scale | Per plan, 1 to 30 instances on Premium. No scale to zero | Per app, 0 to 1,000 replicas, event-driven rules |
| Release | Deployment slots with swap | Revisions with traffic splitting |
| Service-to-service | Through the network, like any client | Built-in service discovery, optional Dapr and mutual TLS |
| Windows | Yes | No |
| Pricing fit | Steady load on a few apps | Many small or spiky services |

Choose App Service for one or a few web apps with steady traffic, especially code deployments, Windows workloads, or teams that already use it. Choose Container Apps when there are several services that scale independently, when anything is queue-driven or scheduled, or when scale to zero matters. Field experience: teams often pick Container Apps for a single always-on web app because containers feel modern, then recreate slots, authentication and diagnostics that App Service gave them for free. The reverse mistake is ten microservices packed into one App Service plan with no independent scaling.

### Functions, Container Apps jobs or Logic Apps?

| | Functions | Container Apps jobs | Logic Apps |
| --- | --- | --- | --- |
| Unit of work | A function invoked per event | A container that runs to completion | A workflow of connector actions |
| Triggers | Many bindings: queues, topics, events, timers, HTTP | Manual, schedule, or event-driven | Connectors, schedules, HTTP |
| Authoring | Code | Any container image | Designer first |
| Duration | Minutes typical, 60-minute grace at scale-in | Long-running, bounded by a replica timeout you set | Long-running stateful workflows |
| Choose when | Per-event processing where bindings save code | Existing executables or scripts, long or heavy tasks, self-hosted build runners | Integration across software as a service and enterprise systems |

Rule of thumb: per-message logic goes to Functions, run-to-completion tasks go to jobs, and system-to-system integration with connectors goes to Logic Apps. Jobs do not support ingress or Dapr. Microsoft's own comparison calls Functions the best choice for most code-first scenarios and reserves WebJobs for code that must live with an existing App Service app.

### Virtual machines or a scale set?

If there are two or more VMs doing the same job, use a scale set in Flexible mode, even with autoscale off. You get zone spreading, instance repair and a single model for upgrades, and each instance is still a normal VM. Keep standalone VMs for machines that are one of a kind: a license server, a domain controller, a clustered database node with its own identity. Availability sets are for regions without zones or software that requires them.

### App Service or Static Web Apps?

Static Web Apps is right when the front end is static files and the API is small. App Service is right when the server renders pages, holds connections open, needs VNet integration for the front end itself, or needs deployment slots and full diagnostics. A common and sound combination is Static Web Apps for the front end linked to an App Service or Container Apps API. The private endpoint behavior of Static Web Apps (regional only once private) pushes fully internal applications towards App Service.

### Batch, AKS or Container Apps jobs for batch work?

| | Batch | AKS | Container Apps jobs |
| --- | --- | --- | --- |
| Best at | Very large parallel runs and HPC on specific VM sizes | Batch work on a cluster you already operate, with Kubernetes-native schedulers | Scheduled and event-driven tasks of modest size |
| Hardware | Any VM size, InfiniBand, GPUs, Spot | Any VM size, GPUs, Spot node pools | Workload profile sizes, serverless GPUs |
| Scheduling | Built in: jobs, tasks, dependencies, retries | Bring your own or use Kubernetes Jobs | Parallelism and retries per job |
| Operations | Pool and image management | Full cluster ownership | Minimal |

Start with Container Apps jobs for ordinary scheduled work. Move to Batch when the task count, VM size requirements or MPI push past what a job replica can do. Choose AKS only when the cluster already exists and the team wants one platform. Standing up Kubernetes just to run nightly jobs is the expensive answer.

## Networking implications

How a service attaches to the network decides whether it survives contact with a landing zone where all egress is forced through a central firewall. Three attachment models exist:

- **Injection:** the service's compute runs in a subnet you own (VMs, scale sets, AKS, App Service Environment v3, Container Apps environments, Batch pools in a VNet). Your route tables and network security groups apply to it, including to the platform's own management traffic.
- **Integration:** the service runs in Microsoft's network and reaches into your VNet for outbound calls (App Service and Functions VNet integration). Platform management traffic never enters your VNet.
- **Private endpoint:** an inbound-only private address for a multitenant service. It does nothing for outbound traffic.

| Service | Private inbound | Outbound through your VNet | Needs Microsoft-managed endpoints through your firewall? |
| --- | --- | --- | --- |
| VMs and scale sets | Native | Native | No platform requirement to run. Operating system updates, license activation, extensions and agents need their endpoints or private equivalents |
| App Service (multitenant) | Private endpoint, Basic tier and up | VNet integration. Enable routing of all traffic and decide separately for image pull, content share, backup and Key Vault reference traffic | No fixed platform list. Allow what the app calls, including Microsoft Entra ID and certificate revocation endpoints. Linux build automation needs its package sources |
| App Service Environment v3 | Internal load balancer mode | Native | No. Microsoft states there are no networking dependencies in your VNet |
| Functions | Private endpoint on Flex Consumption, Premium and Dedicated | VNet integration. On Flex Consumption all traffic is routed through the VNet | The host storage account must be reachable, ideally through private endpoints for blob, file, table and queue. Extension bundles are downloaded from a Microsoft content delivery endpoint |
| Container Apps | Internal environment, or private endpoint on the environment | Injected. User-defined routes only in workload profiles environments | Yes. Microsoft Artifact Registry and platform endpoints, plus Entra ID endpoints for managed identity. See [Containers](#/containers) |
| AKS | Internal load balancer or ingress, private API server | Injected | Yes. A documented list of fully qualified domain names (FQDNs) and ports, or a network isolated cluster. See [Containers](#/containers) |
| Container Instances | Delegated subnet | Injected | Microsoft's VNet page says a NAT gateway is the only supported outbound configuration. An older how-to still shows a route to Azure Firewall. Confirm current support before relying on firewall egress |
| Batch | Pools without public IPs | Injected | Yes. Outbound 443 to the Batch node management service tag, or a node management private endpoint |
| Static Web Apps | Private endpoint, Standard plan | None | Not applicable |
| Azure Red Hat OpenShift | Private cluster | Injected | Egress lockdown is on by default and proxies required calls through the service. One support policy page still asks for outbound access to Azure Resource Manager and logging endpoints, so verify for your version |
| Azure Virtual Desktop | Not covered here | Session hosts are VMs | Yes. A published list of required FQDNs for session hosts |

> [!WARNING]
> The failure pattern: a platform team applies a default route to the firewall on every spoke subnet, and an injected service (AKS, Container Apps, Batch) fails to provision or silently stops scaling weeks later when it needs a new image. Each of those services publishes the endpoints it needs. Get the list into the firewall policy before the first deployment, and prefer the service's FQDN tag or service tag over hand-copied addresses. See [Network security and inspection](#/network-security) and the [egress design tree](#/tree/egress-design).

Two smaller points that reviews miss. First, VNet integration on App Service and Functions sends only private-range traffic into the VNet unless all-traffic routing is on, so "we integrated with the VNet" does not mean internet-bound calls pass the firewall. Second, Premium v4 plans and Container Apps environments do not have fixed outbound addresses by default: partner allow-lists need a NAT gateway. See [Private connectivity to PaaS](#/private-connectivity).

## Common mistakes

- **Choosing VMs for a web app "for control".** Nobody lists which control is needed. Ask for the specific OS-level requirement. If there is none, it is a platform service.
- **Choosing AKS for three services.** The cluster becomes the project. See the head-to-head in [Containers](#/containers).
- **Putting everything in one App Service plan.** Slots, WebJobs and every app compete for the same instances, and a noisy neighbor is another app from the same team.
- **Zone redundancy claimed, not configured.** A Premium plan with one instance, a zonal VM described as "zone redundant", a Container Apps environment created without the zone setting, an AKS node pool created without zones. All four need a rebuild or a setting change, and three of them cannot be changed in place.
- **New function apps on the legacy Consumption plan,** or on a Dedicated plan without Always On.
- **Assuming scale to zero is free of consequences.** The first request pays the cold start, and zone-redundant Flex Consumption does not scale to zero at all.
- **Designing DR on capacity that is not reserved.** Starting VMs or scaling a plan in the secondary region during a regional incident competes with everyone else doing the same.
- **Pinning retiring VM sizes** in templates copied from older projects.
- **Ignoring the 230-second HTTP limit** on App Service and Functions for report generation, exports and large model calls.
- **Treating Spot as a discount.** It is a different availability class with a 30-second eviction notice and no SLA.
- **Proposing retired platforms:** Azure Spring Apps, Cloud Services, App Service Environment v2, App Service on Arc, Docker Compose on App Service.

> [!REVIEW]
> Questions to ask when a design names a compute service:
>
> - Which requirement rules out the next simpler option? (VMs over App Service, AKS over Container Apps, Premium over Flex Consumption.)
> - Who patches the operating system and runtime, and how often? If the answer is "the platform", is that true for this tier?
> - What is the hosting plan or tier, exactly? Does it support the zone redundancy, private networking and scale the design claims?
> - How many instances run in steady state, in how many zones, and can the remaining zones carry peak load if one is lost?
> - What happens on the first request after idle? Is cold start acceptable, or are always-ready or minimum instances budgeted?
> - What is the longest request or execution, and what limit applies to it on this plan?
> - How does outbound traffic leave? Has the service's required endpoint list been agreed with whoever runs the firewall?
> - Is every inbound path private where it needs to be, and is public access actually disabled?
> - For VMs: which size family and generation, is it current, and is capacity reserved where the recovery plan depends on it?
> - For Functions: which plan, which Durable backend, and is the host storage account secured and resilient?
> - What does a second region need: a second plan, cluster or environment, a global router, replicated images and configuration?
> - Does the cost model match the load shape: per instance for steady load, consumption for spiky load, Spot only for interruptible work?
> - Is anything in the design on a retirement path?

## Related decision trees

- [Choose a compute service](#/tree/compute-selection)
- [Choose a container platform](#/tree/container-platform)
- [Choose an Azure Functions hosting plan](#/tree/functions-hosting-plan)
- [Choose a scaling strategy](#/tree/scaling-strategy)
- [Choose a modernization pattern](#/tree/modernization-pattern)
- [All decision trees](#/trees)

## Sources

- [Choose an Azure compute service](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/compute-decision-tree)
- [Choose an Azure compute option for microservices](https://learn.microsoft.com/en-us/azure/architecture/microservices/design/compute-options)
- [Azure subscription and service limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Sizes for virtual machines in Azure](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/overview)
- [Azure VM sizes naming conventions](https://learn.microsoft.com/en-us/azure/virtual-machines/vm-naming-conventions)
- [VM size retirements and capacity restrictions](https://learn.microsoft.com/en-us/azure/virtual-machines/sizes/lifecycle/retirements-and-capacity-restrictions)
- [Azure Spot Virtual Machines](https://learn.microsoft.com/en-us/azure/virtual-machines/spot-vms)
- [On-demand capacity reservation](https://learn.microsoft.com/en-us/azure/virtual-machines/capacity-reservation-overview)
- [Azure Dedicated Hosts](https://learn.microsoft.com/en-us/azure/virtual-machines/dedicated-hosts/overview)
- [About Azure confidential VMs](https://learn.microsoft.com/en-us/azure/confidential-computing/confidential-vm-overview)
- [Trusted launch for Azure virtual machines](https://learn.microsoft.com/en-us/azure/virtual-machines/trusted-launch)
- [Azure Compute Fleet overview](https://learn.microsoft.com/en-us/azure/azure-compute-fleet/overview)
- [Reliability in Azure Virtual Machines](https://learn.microsoft.com/en-us/azure/reliability/reliability-virtual-machines)
- [Orchestration modes for Virtual Machine Scale Sets](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-orchestration-modes)
- [Default outbound access in Azure](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access)
- [Azure App Service plans](https://learn.microsoft.com/en-us/azure/app-service/overview-hosting-plans)
- [Configure Premium v4 tier for App Service](https://learn.microsoft.com/en-us/azure/app-service/app-service-configure-premium-v4-tier)
- [Managed Instance on Azure App Service](https://learn.microsoft.com/en-us/azure/app-service/overview-managed-instance)
- [Reliability in Azure App Service](https://learn.microsoft.com/en-us/azure/reliability/reliability-app-service)
- [App Service Environment overview](https://learn.microsoft.com/en-us/azure/app-service/environment/overview)
- [App Service Environment networking](https://learn.microsoft.com/en-us/azure/app-service/environment/networking)
- [Sidecars in Azure App Service](https://learn.microsoft.com/en-us/azure/app-service/overview-sidecar)
- [Configure a custom container for App Service](https://learn.microsoft.com/en-us/azure/app-service/configure-custom-container)
- [Set up staging environments in App Service](https://learn.microsoft.com/en-us/azure/app-service/deploy-staging-slots)
- [App Service networking features](https://learn.microsoft.com/en-us/azure/app-service/networking-features)
- [Integrate your app with an Azure virtual network](https://learn.microsoft.com/en-us/azure/app-service/overview-vnet-integration)
- [Use private endpoints for App Service apps](https://learn.microsoft.com/en-us/azure/app-service/overview-private-endpoint)
- [Automatic scaling in App Service](https://learn.microsoft.com/en-us/azure/app-service/manage-automatic-scaling)
- [App Service on Azure Arc](https://learn.microsoft.com/en-us/azure/app-service/overview-arc-integration)
- [Azure Functions scale and hosting](https://learn.microsoft.com/en-us/azure/azure-functions/functions-scale)
- [Azure Functions Flex Consumption plan](https://learn.microsoft.com/en-us/azure/azure-functions/flex-consumption-plan)
- [Azure Functions Consumption plan hosting (legacy)](https://learn.microsoft.com/en-us/azure/azure-functions/consumption-plan)
- [Azure Functions Premium plan](https://learn.microsoft.com/en-us/azure/azure-functions/functions-premium-plan)
- [Azure Functions on Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/functions-overview)
- [Azure Functions networking options](https://learn.microsoft.com/en-us/azure/azure-functions/functions-networking-options)
- [Reliability in Azure Functions](https://learn.microsoft.com/en-us/azure/reliability/reliability-functions)
- [Azure Functions runtime versions](https://learn.microsoft.com/en-us/azure/azure-functions/functions-versions)
- [Durable Task storage providers](https://learn.microsoft.com/en-us/azure/durable-task/common/durable-task-storage-providers)
- [Durable Task Scheduler](https://learn.microsoft.com/en-us/azure/durable-task/scheduler/durable-task-scheduler)
- [Integration and automation platform options in Azure](https://learn.microsoft.com/en-us/azure/azure-functions/functions-compare-logic-apps-ms-flow-webjobs)
- [Jobs in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/jobs)
- [Azure Batch technical overview](https://learn.microsoft.com/en-us/azure/batch/batch-technical-overview)
- [Batch simplified compute node communication](https://learn.microsoft.com/en-us/azure/batch/simplified-compute-node-communication)
- [Reliability in Azure Batch](https://learn.microsoft.com/en-us/azure/reliability/reliability-batch)
- [Azure Static Web Apps hosting plans](https://learn.microsoft.com/en-us/azure/static-web-apps/plans)
- [API support in Azure Static Web Apps](https://learn.microsoft.com/en-us/azure/static-web-apps/apis-overview)
- [Configure private endpoint in Azure Static Web Apps](https://learn.microsoft.com/en-us/azure/static-web-apps/private-endpoint)
- [Azure Spring Apps retirement announcement](https://learn.microsoft.com/en-us/azure/spring-apps/basic-standard/retirement-announcement)
- [Overview of Azure Service Fabric](https://learn.microsoft.com/en-us/azure/service-fabric/service-fabric-overview)
- [Cloud Services (extended support) overview](https://learn.microsoft.com/en-us/azure/cloud-services-extended-support/overview)
- [Azure Red Hat OpenShift overview](https://learn.microsoft.com/en-us/azure/openshift/intro-openshift)
- [Azure VMware Solution introduction](https://learn.microsoft.com/en-us/azure/azure-vmware/introduction)
- [Azure CycleCloud overview](https://learn.microsoft.com/en-us/azure/cyclecloud/overview)
- [Azure Virtual Desktop overview](https://learn.microsoft.com/en-us/azure/virtual-desktop/overview)
- [Required FQDNs and endpoints for Azure Virtual Desktop](https://learn.microsoft.com/en-us/azure/virtual-desktop/required-fqdn-endpoint)
- [Windows 365 overview](https://learn.microsoft.com/en-us/windows-365/overview)
- [Azure Arc overview](https://learn.microsoft.com/en-us/azure/azure-arc/overview)
- [Azure Local overview](https://learn.microsoft.com/en-us/azure/azure-local/overview)
- [AKS Hybrid and Edge overview](https://learn.microsoft.com/en-us/azure/aks-hybrid-edge/aks-overview)
