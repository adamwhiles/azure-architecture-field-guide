# Operational excellence

This page helps you decide how a workload is deployed, released, observed and operated: which infrastructure as code tool, which pipeline platform, which release strategy on each compute platform, and how to design Azure Monitor so it is useful and affordable. It also lists what to look for when a proposed design says little about operations.

## What the pillar asks for

The Well-Architected Framework operational excellence pillar has five design principles and a checklist of eleven recommendations (OE:01 to OE:11).

| Principle | In practice |
|---|---|
| Embrace DevOps culture | Shared ownership between development and operations, blameless improvement |
| Establish development standards | Quality gates, source control, consistent change management |
| Evolve operations with observability | Decisions driven by telemetry and health models |
| Automate for efficiency | Replace repetitive manual tasks with tested automation |
| Adopt safe deployment practices | Small changes, automated pipelines, progressive exposure, recovery plans |

| Checklist item | Subject | Where this page covers it |
|---|---|---|
| OE:01, OE:02, OE:03 | Team practices, standard routine and emergency operations, formalized lifecycle | Incident management and readiness |
| OE:04 | Development and quality assurance practices and tools | CI/CD |
| OE:05 | Standardized infrastructure as code, declarative preferred | Infrastructure as code |
| OE:06 | Workload supply chain through automated pipelines | CI/CD |
| OE:07 | Monitoring stack | Observability |
| OE:08 | Structured incident management | Incident management and readiness |
| OE:09 | Testing aligned with business objectives | Testing |
| OE:10 | Reliable, secure automation | Operations tooling |
| OE:11 | Safe deployment practices | Safe deployment practices |

See the [Well-Architected Framework](#/waf-overview) page for how the pillars trade off against each other.

## Infrastructure as code

The decision is rarely technical. Both main options can deploy anything in Azure. Choose on scope (Azure only or multicloud), existing skills and how you want to handle state.

### At a glance

| Option | Language | State | New Azure features | Preview before apply | Scope | Support |
|---|---|---|---|---|---|---|
| Bicep | Declarative, Azure specific | None. Azure is the source of truth | Immediate, all API versions | What-if | Azure | Microsoft Support |
| Terraform with AzureRM | HashiCorp Configuration Language (HCL) | State file you must store and protect | Can lag the platform | `terraform plan` | Multicloud | Open-source provider |
| Terraform with AzAPI | HCL over Azure REST APIs | State file | Immediate, all API versions | `terraform plan`, optional preflight | Azure, alongside AzureRM | Open-source provider from Microsoft |
| ARM JSON templates | JSON | None | Immediate | What-if | Azure | Microsoft Support |
| Pulumi (Azure Native provider) | General-purpose languages | Pulumi state backend | Built from Azure Resource Manager APIs | `pulumi preview` | Multicloud | Pulumi. Not covered in Microsoft's framework guidance |

### Bicep

- **Best fit:** Azure-only estates, platform teams close to Microsoft tooling, teams that do not want to run state storage.
- **Avoid when:** The same tool must manage other clouds, SaaS platforms or on-premises systems.
- **Pros:** No state file. Day-zero support for every resource type and API version. Deployment is processed by Azure, so Azure Policy violations are caught in preflight before anything is created. Deployment stacks manage lifecycle and deletion. Microsoft recommends Bicep over ARM JSON.
- **Cons and trade-offs:** Azure only (extensions exist for Microsoft Graph, which is generally available, and Kubernetes, which still requires an experimental feature flag). Without deployment stacks, removing a resource from a file does not delete it.
- **Gotchas:** What-if output can be noisy and has limits on nested templates. Local snapshots validate template output but do not detect drift in Azure.
- **Cost model:** Free.
- **Reliability:** No state to lose or corrupt. Deployment history lives in Azure.

### Terraform (AzureRM and AzAPI providers)

- **Best fit:** Organizations standardized on Terraform across clouds and SaaS providers, or with strong existing module libraries and skills.
- **Avoid when:** Nobody will own state storage, locking, access control and recovery.
- **Pros:** One workflow for many providers. `plan` shows exact changes against state. Large ecosystem. AzAPI gives the same day-zero coverage as Bicep.
- **Cons and trade-offs:** State is a sensitive, critical artifact. Policy violations surface at apply time unless AzAPI preflight is enabled. Changes made outside Terraform must be imported or reconciled.
- **Gotchas:** Microsoft and HashiCorp's joint guidance is to choose AzureRM for stability and simplicity, and AzAPI when you need the latest APIs or fine control. They are designed to be used together. Azure Export for Terraform generates HCL and state from existing resources. Store state in Azure Storage with locking, Microsoft Entra ID authentication, versioning and deletion protection.
- **Cost model:** The tool is free. Managed state and policy platforms are a separate commercial choice.
- **Reliability:** Plan for state loss: versioned storage and a tested restore.

### ARM JSON templates

Still fully supported and what Bicep compiles to. Do not start new work in JSON. Complete mode deployments are being gradually deprecated in favor of deployment stacks.

### Pulumi

Infrastructure defined in TypeScript, Python, C#, Go or Java. It suits software teams who want loops, types and unit tests in a real language. The Azure Native provider is generated from Azure Resource Manager APIs. The trade-off is a smaller talent pool and a state backend to choose. Microsoft's Well-Architected guidance names Bicep, ARM templates and Terraform as the supported options and does not cover Pulumi.

### Bicep or Terraform?

| If | Choose |
|---|---|
| Azure only, small platform team, want no state | Bicep |
| Multicloud or many non-Azure providers | Terraform |
| Existing Terraform skills and modules | Terraform, with AzAPI for gaps |
| Need policy failures before deployment | Bicep, or Terraform with AzAPI preflight |
| Need lifecycle deletion and locking without state | Bicep with deployment stacks |

Do not run both for the same resources. Mixed estates are fine when the boundary is clear, for example platform landing zones in one tool and workloads in another.

### Supporting building blocks

- **Azure Verified Modules (AVM):** Microsoft's standard for Bicep and Terraform modules, with resource modules and pattern modules. Since October 2026 it is owned by Azure engineering. Use AVM modules before writing your own, and pin versions. The Cloud Adoption Framework landing zone accelerators are built on them. See [Governance and landing zones](#/governance-landing-zones).
- **Deployment stacks:** a resource that tracks everything a Bicep deployment created. Resources removed from the template can be detached or deleted, and deny settings block changes or deletion outside the stack. They work at resource group, subscription and management group scope. They do not manage resources created implicitly or Microsoft Graph objects.
- **Template specs:** versioned templates stored in Azure and shared through role-based access control. Useful for publishing approved building blocks to teams that do not consume a module registry.
- **What-if:** preview of changes for Bicep and ARM deployments. Run it in pull requests and before production stages.

> [!CHANGED]
> Azure Blueprints retires on 31 January 2027 (extended from July 2026). Microsoft's replacement is deployment stacks, with template specs for packaging. Any design that still references Blueprints needs a migration item.

### State and drift

| Approach | How drift is detected | How it is prevented |
|---|---|---|
| Bicep | What-if against live resources | Deployment stack deny settings, Azure Policy deny and modify effects |
| Terraform | `plan` against state after refresh | Pipeline-only credentials, Azure Policy, resource locks |

Detection without a decision is noise. Agree what happens when drift is found: revert automatically, raise a work item, or adopt the change into code. The strongest prevention is removing standing write access for people in production. See [Identity with Microsoft Entra](#/identity).

### Policy as code

Keep Azure Policy definitions, initiatives and assignments in source control and deploy them through a pipeline. Microsoft's workflow is: assign new policy with enforcement mode disabled, review compliance results, remediate, then enable enforcement ring by ring. Enterprise Policy as Code (EPAC) is an open-source project maintained by Microsoft employees that manages policy as a desired state. Policy is the control. Infrastructure as code is the convenience. A review should confirm both exist.

## CI/CD

### GitHub Actions or Azure Pipelines?

Microsoft's guidance lists both without ranking them. Choose by where the code and work tracking live.

| Aspect | GitHub Actions | Azure Pipelines |
|---|---|---|
| Best fit | Code in GitHub, wide use of marketplace actions | Code or work items in Azure DevOps, complex multi-stage release orchestration |
| Stages and approvals | Environments with required reviewers, wait timers and branch rules | Environments and checks on resources: approvals, branch control, business hours, Azure Monitor alert queries, exclusive locks |
| Azure authentication | OpenID Connect (OIDC) federated credential | Workload identity federation service connection |
| Private build agents | Self-hosted runners, or GitHub-hosted larger runners with Azure private networking | Self-hosted agents, Managed DevOps Pools |

Field experience: the pipeline platform matters less than using one consistently, with reusable templates owned by a platform team.

### Federated credentials instead of secrets

Pipelines should not hold client secrets. Both platforms can exchange a short-lived OIDC token for a Microsoft Entra ID token.

- **GitHub Actions:** a federated credential on an app registration or a user-assigned managed identity, scoped to a repository and to a branch, tag or environment.
- **Azure Pipelines:** Microsoft recommends workload identity federation for Azure Resource Manager service connections and labels secret-based options as not recommended. New connections use the Microsoft Entra issuer by default, and the older Azure DevOps issuer retires on 1 July 2027.

Check the scope of each identity. One identity with Owner on a management group is still a critical exposure, with or without secrets. Use separate identities per environment, least-privilege roles, and tie production identities to protected branches or environments. See the [workload identity decision tree](#/tree/workload-identity).

### Agents and runners in private networks

When deployment targets have no public endpoints, the pipeline needs a network path.

| Option | Notes |
|---|---|
| Managed DevOps Pools | Generally available. Microsoft-managed agent pools for Azure DevOps that can join your virtual network. Microsoft recommends them over self-managed scale set agents |
| GitHub-hosted larger runners with Azure private networking | The runner's network interface is placed in your subnet. Larger runners only |
| Self-hosted runners or agents on Azure Container Apps jobs | Event-driven, scale to zero. Cannot run Docker inside the container |
| Self-hosted on virtual machines or AKS | Full control. You patch, scale and secure them |

Build agents are privileged: they hold deployment identities and reach production networks. Treat them as production assets, keep them ephemeral where possible and isolate production pools.

### Environments and approvals

Model each stage as an environment with its own identity, secrets and protection rules. Put approvals on the environment or resource, not inside pipeline code that the requester can edit. Prefer automated gates (tests, policy checks, health queries) and keep manual approval for production exposure decisions.

## Safe deployment practices

Microsoft's guidance comes down to: make changes small, expose them progressively, watch health between steps, and know in advance how you will recover.

### Release strategies

| Strategy | How it works | Rollback | Cost during release | Needs |
|---|---|---|---|---|
| Recreate | Stop old, start new | Redeploy old version | None | A downtime window |
| Rolling | Replace instances in batches | Roll back in batches, slow | Small surge | Backward-compatible versions, health probes |
| Blue-green | Stand up a full new environment, switch traffic | Switch back, fast | Up to double during the release | Traffic switch, data compatibility |
| Canary | Send a small share of real traffic to the new version, then increase | Set weight to zero, fast | Small | Enough traffic and good health signals |
| Ring-based with feature flags | Deploy to successive audiences or regions with bake time. Release features separately from deployments | Turn the flag off, or stop the rollout | Depends | Flag management, health model, ownership of rings |

> [!TRADEOFF]
> Canary only works when the canary slice receives enough traffic to show a problem within the bake time. On a low-volume service a 5 percent canary proves nothing. Use blue-green with synthetic tests instead.

{{tree:deployment-strategy}}

### How each compute platform implements them

| Platform | Mechanism | Notes |
|---|---|---|
| Azure App Service and Functions | Deployment slots. Swap warms the slot before switching. Slot traffic percentage for canary | Slots need Standard tier or higher: 5 slots on Standard, 20 on Premium and Isolated. Slot-specific settings must be marked sticky. Auto swap is not supported on Linux or custom containers |
| Azure Container Apps | Revisions. Single revision mode replaces the old revision only when the new one is ready. Multiple revision mode splits traffic by weight or label | Blue-green is assembled from revisions, labels and weights. A deployment labels mode is in preview |
| Azure Kubernetes Service (AKS) | Kubernetes rolling updates by default. Canary and blue-green through traffic splitting with Application Gateway for Containers or the Istio add-on, and progressive delivery tools such as Flagger or Argo Rollouts | Node pool upgrades are a separate concern: Microsoft recommends a 33 percent max surge for production pools. Blue-green node pool upgrade is in preview. Azure Kubernetes Fleet Manager orchestrates upgrades across clusters in stages with approval gates |
| Virtual Machine Scale Sets | Upgrade policy: manual, automatic or rolling. Rolling upgrades proceed in batches with health checks and optional max surge | Rolling needs the Application Health extension or a load balancer probe. Automatic mode can take all instances down together, so it is for development and test only |
| Azure Front Door and Traffic Manager | Weighted routing across two origins or endpoints | Front Door weights apply per request. Traffic Manager is DNS based, so caching makes the split approximate and the switch slower |

For whole-stamp or whole-region releases, weighted routing at the global layer is the common mechanism for all platforms. See [Load balancing and application delivery](#/load-balancing) and [Containers: AKS, Container Apps and more](#/containers).

### Feature flags with Azure App Configuration

Feature flags separate deployment from release. Azure App Configuration supports on-off switches, rollout by percentage, targeted users or groups and time windows, and variant flags for experiments. Tiers are Free, Developer, Standard and Premium. Geo-replication, soft delete and customer-managed keys need Standard or Premium, and Free and Developer have no SLA.

Rules that keep flags safe:

- Every flag has an owner and a removal date. Old flags are untested code paths.
- The application must behave sensibly if the flag store is unreachable: cache the last known value and define defaults.
- A production flag store is a production dependency. Use a tier with an SLA and replication.

### Database schema changes: expand and contract

Schema changes break rollback more often than code does. Use expand, migrate, contract:

1. **Expand:** add new columns or tables in a backward-compatible way. The old application version keeps working.
2. **Migrate:** deploy application versions that write to both shapes, backfill data, then read from the new shape.
3. **Contract:** remove the old shape in a later release, once no running version uses it.

Each application version must work with the current schema and the previous one. With that rule, slots, revisions, canaries and rollbacks all remain possible. Without it, any strategy other than recreate is unsafe. The same applies to message and event schemas: see [Messaging and eventing](#/messaging).

### Rollback or roll forward?

| | Rollback | Roll forward |
|---|---|---|
| What | Return to the last known good version | Ship a fix as a new release |
| Fast when | The previous version is still deployed (slot, revision, blue environment) | The pipeline is fast and the fix is small |
| Unsafe when | Data or schema changed incompatibly | The cause is not understood |

Decide per change type before release, and write it in the deployment plan. Microsoft's guidance also expects a defined emergency path: a hotfix still goes through the pipeline, with shortened bake times instead of manual changes in the portal.

## Observability

### Azure Monitor today

Azure Monitor has two store types and one collection model.

- **Log Analytics workspace:** logs and traces, queried with Kusto Query Language (KQL).
- **Azure Monitor workspace:** Prometheus and OpenTelemetry metrics, queried with PromQL.
- **Platform metrics and the activity log** are collected automatically. **Resource logs** need a diagnostic setting per resource. **Guest operating system data** needs the Azure Monitor Agent with data collection rules (DCRs). **Custom sources** use the Logs ingestion API, also defined by DCRs.
- **Application Insights** provides application performance monitoring on top of a Log Analytics workspace.

> [!CHANGED]
> The Log Analytics agent (also known as MMA or OMS) was retired on 31 August 2024, and Microsoft states ingestion from it can stop without notice after 2 March 2026. The Azure Monitor Agent replaces it. Classic Application Insights resources are retired: all resources are workspace-based. The classic .NET Application Insights SDK is deprecated and retires on 31 March 2027. Change Analysis now runs on Azure Resource Graph.

### Log Analytics workspace design: one or many

Microsoft's advice is to start with a single workspace and add more only for a stated reason. Valid reasons:

| Reason to split | Comment |
|---|---|
| Data residency or sovereignty | A workspace is regional |
| Separate Microsoft Entra tenants | Required |
| Security and operational data | A workspace with Microsoft Sentinel enabled is charged at Sentinel rates for all data in it. Many organizations keep a separate security workspace |
| Split billing or data ownership | When chargeback by resource tags is not enough |
| Different retention or commitment tier needs | Only when table-level settings cannot solve it |

Do not split only to control access. Use resource-context access (users see logs for resources they can read) and granular role-based access control at table and row level, which is generally available. A single shared workspace with everyone as Log Analytics Contributor is the opposite mistake.

Resilience options: workspace replication to a second region with manual switchover (you pay to replicate ingested data, and alert rules need attention), and availability zone support that depends on the region. Dedicated clusters start at a commitment of 100 GB per day and add customer-managed keys, double encryption and availability zone support in more regions. See [Service resiliency matrix](#/service-resiliency-matrix).

### Table plans

Each table in a workspace has a plan. Choosing plans per table is the main cost lever.

| | Analytics | Basic | Auxiliary |
|---|---|---|---|
| Use for | Data you query and alert on continuously | Verbose data for troubleshooting | Audit, compliance and rarely queried data |
| Query | Full KQL, included | Full KQL, charged per query | Full KQL, charged per query, slower |
| Alerts | All log alert types | Simple log alerts | No |
| Insights and workbooks that depend on the table | Yes | No | No |
| Interactive retention | 30 days by default (90 for Application Insights and Sentinel), up to 2 years | 30 days | Total retention period |
| Long-term retention | Up to 12 years | Up to 12 years | Up to 12 years |

Data past interactive retention is reached with search jobs or restore. Summary rules can aggregate cheap Basic or Auxiliary data into a small Analytics table for dashboards and alerts.

### Cost control for telemetry

- **Collect less.** Filter and transform in DCRs before ingestion. Review diagnostic settings: do not send every category from every resource to Analytics tables.
- **Choose table plans.** Move verbose, low-value tables to Basic or Auxiliary.
- **Sample application telemetry.** The OpenTelemetry distro samples by default. Tune it instead of turning it off.
- **Commitment tiers** start at 100 GB per day and apply to Analytics ingestion, with a 31-day commitment.
- **Set retention per table,** not only per workspace.
- **Daily cap** is a safety stop, not a cost strategy. Microsoft says not to use it to reduce cost, because you lose data when it triggers.
- **Alert on ingestion anomalies** so a noisy deployment is caught in hours.

See [Cost optimization](#/cost-optimization) and [Cost levers by service](#/cost-by-service).

### Application Insights and OpenTelemetry

Microsoft positions Application Insights as an OpenTelemetry feature of Azure Monitor. For new instrumentation use an OpenTelemetry distro: the Microsoft OpenTelemetry Distro for .NET, Node.js and Python, and the Azure Monitor OpenTelemetry Distro for Java. Azure Monitor can also ingest OpenTelemetry Protocol (OTLP) data through an OpenTelemetry Collector (generally available since June 2026). Use connection strings with Microsoft Entra authentication for ingestion. Views for AI agent telemetry are in preview: see [AI workload architecture](#/ai-architecture).

OpenTelemetry instrumentation also keeps the door open to third-party backends without re-instrumenting code.

### Prometheus and Grafana

- **Azure Monitor managed service for Prometheus** stores metrics in an Azure Monitor workspace with 18 months of retention included, and collects from AKS and Azure Arc-enabled Kubernetes. Self-managed Prometheus can remote-write to it.
- **Azure Monitor dashboards with Grafana** are built into the Azure portal at no cost, with Azure Monitor, managed Prometheus and Resource Graph as data sources. No Grafana alerting, private networking or extra data sources.
- **Azure Managed Grafana** is a dedicated Grafana instance. Use it when you need other data sources, Grafana alerting, private networking or team features. The Essential tier can no longer be created and is scheduled for removal by 31 March 2027: use Standard.

### Alerts and action groups

| Alert type | Source | Use for |
|---|---|---|
| Metric | Platform and custom metrics | Fast, cheap signals on resources |
| Log search | KQL over a workspace | Complex conditions and correlation |
| Simple log search | Row-by-row match, works on Basic tables | Specific error events |
| Activity log | Control-plane events, Service Health, Resource Health | Platform incidents and administrative changes |
| Prometheus | PromQL rule groups | Kubernetes workloads |
| Smart detection | Application Insights | Anomalies in failures and performance |

Action groups define who or what is notified (email, SMS, push, webhook, Logic Apps, Functions, Automation runbooks, IT service management connectors, Event Hubs). Alert processing rules suppress or reroute alerts during maintenance. Azure Monitor Baseline Alerts provide a policy-driven starting set for platform resources.

Every workload should have Service Health alerts (outages, planned maintenance and advisories for the services and regions it uses) and Resource Health alerts (the health of its own resources). They are free and they are frequently missing.

### Health models and SLO-based alerting

Microsoft's guidance is to alert on health state transitions from a health model that combines signals, not on isolated metric thresholds. Two platform features support this:

- **Azure Monitor health models** define entities, signals and roll-up to Healthy, Degraded and Unhealthy, and alert on state. They are billed per monitored signal.
- **Service level indicators** in Azure Monitor (generally available since June 2026) track a request-based or window-based indicator against a target, with fast and slow burn-rate alerts and error-budget views. They are scoped to a service group, and Azure service groups are in public preview.

Practical approach (field experience): define two or three service level objectives (SLOs) per user journey, page on error-budget burn rate, and send everything else to a queue or dashboard. A page should mean a human must act now.

### Azure Monitor pipeline for edge

Azure Monitor pipeline runs on Azure Arc-enabled Kubernetes, receives syslog and OTLP locally, filters and buffers, and forwards to Azure Monitor. Use it for sites with intermittent connectivity or high-volume network device logs. Syslog collection is generally available. Several configuration and deployment options remain in preview.

### Azure Monitor or a third-party observability platform?

Datadog, Dynatrace, Elastic and New Relic are available as Azure Native Integrations: provisioned from the Azure portal, single sign-on with Microsoft Entra ID, billed through Azure Marketplace, with resource logs and metrics forwarded automatically and agents installable on virtual machines and App Service. Choose a third party when the organization already runs one across clouds, or needs its specific application performance or user experience features. Choose Azure Monitor when the estate is mostly Azure and you want native integration with platform diagnostics, role-based access control and policy. Avoid paying twice: if a third party is the primary tool, send it only what it needs and keep a minimal Azure Monitor footprint for platform alerts.

## Operations tooling

- **Azure Update Manager:** patch assessment and scheduled patching for Azure virtual machines and Azure Arc-enabled servers, with maintenance configurations and hotpatch support. It does not depend on Log Analytics or Automation. It replaced Automation Update Management, which was retired on 31 August 2024.
- **Azure Automation:** PowerShell and Python runbooks, with extension-based Hybrid Runbook Workers for private networks. Automation State Configuration retires on 30 September 2027: move to Azure Machine Configuration. For event-driven automation, Functions and Logic Apps are often simpler.
- **Change Tracking and Inventory:** tracks software, files, registry and services on machines through the Azure Monitor Agent.
- **Azure Resource Graph:** KQL queries over resources across subscriptions, including resource change history. Use it for inventory, compliance questions and "what changed" during incidents.
- **Azure Copilot:** the assistant in the Azure portal and tools. It includes agents for deployment, observability and troubleshooting, with optimization and resiliency agents in preview. The observability agent is billed by consumption.
- **Azure SRE Agent:** investigates incidents, proposes or executes mitigations according to its run mode, and integrates with Azure Monitor, incident tools and source control. It is billed in agent units. Treat it as a privileged identity: scope its permissions, start in a review-before-act mode and log its actions.

> [!WARNING]
> Any agent that can act on production needs the same controls as a human operator: least privilege, approval for destructive actions, audit trail and a way to stop it. Ask who is accountable for an action the agent takes. See [Agents and orchestration](#/ai-agents).

## Testing

- **Azure Load Testing:** managed load generation (Apache JMeter, Locust, URL-based), now part of Azure App Testing alongside Playwright Workspaces. Supports private endpoints and multi-region load.
- **Azure Chaos Studio:** fault injection against Azure resources. The current model is workspaces and prebuilt scenarios such as a zone outage. The earlier experiments model is now called classic.
- **Azure Deployment Environments:** self-service, template-based environments. It retires on 22 February 2027. Do not adopt it for new work.
- **Microsoft Dev Box:** cloud developer workstations. It retires on 18 September 2028, and Microsoft's recommended path is Windows 365.

Test what the business objectives say matters: load to the stated peak, failure of each dependency, and recovery within the stated recovery time objective (RTO). See [Reliability fundamentals](#/reliability-fundamentals) and [Performance efficiency](#/performance).

## Incident management and operational readiness

A design is ready for production when the team can answer these without improvising:

- **Detection:** which alert fires for each failure mode in the failure mode analysis, and who receives it.
- **Ownership:** a named on-call rota for the workload, with escalation to platform and vendor support. "The operations team" is not an owner unless they have agreed and been trained.
- **Runbooks:** written, tested steps for the top failure modes: failover and failback, restore, scale-out, credential rotation, certificate renewal and dependency outage. Automate the ones that are run under pressure.
- **Communication:** who informs users and stakeholders, and through which channel when the primary one is down.
- **Learning:** blameless post-incident reviews with tracked actions.

An operational readiness review before go-live should check: infrastructure as code and pipeline for every environment, a rollback tested, alerts mapped to runbooks, dashboards for the SLOs, a completed DR test, access model reviewed, backup restore tested, cost alerts set and support plan confirmed. See [How to review an architecture](#/review-method), [Checklists and templates](#/checklists) and [Disaster recovery strategies](#/dr-strategies).

## Environments strategy

- **Parity:** staging must match production in topology, network controls, identity model and data shape. It can be smaller in scale. Differences in private networking and policy are the usual cause of "worked in test".
- **Separate subscriptions** for production and non-production, so policy, access and quotas differ cleanly. See [Governance and landing zones](#/governance-landing-zones).
- **Ephemeral environments:** create an environment per pull request or test run from the same code, and delete it afterwards. This proves the code can build an environment from nothing, which is also your recovery path.
- **Production-like data:** masked or synthetic. Never copy production data to lower environments without controls.
- **Cost:** shut down or scale to zero outside working hours, and use development pricing where offered.

## Common mistakes in proposed designs

- **No infrastructure as code.** Environments built in the portal, so they cannot be reproduced, reviewed or recovered.
- **Infrastructure as code for the first deployment only,** followed by manual changes. Drift makes the next deployment risky.
- **Manual hotfixes in production** with no path back into source control.
- **Pipeline secrets** with broad roles and no expiry, instead of federated credentials.
- **One deployment identity for all environments.**
- **Terraform state** in an unprotected storage account, or with access keys shared among engineers.
- **No rollback plan.** The plan is "we will fix it quickly".
- **Schema changes deployed with the code that depends on them,** so rollback is impossible.
- **Canary on a service with too little traffic** to produce a signal.
- **A single shared Log Analytics workspace with no access model,** or dozens of workspaces with no way to correlate.
- **Diagnostic settings missing,** or everything sent to Analytics tables with default retention.
- **Alert noise.** Hundreds of threshold alerts, no owner, on-call ignores them.
- **No Service Health or Resource Health alerts.**
- **Dashboards without SLOs.** Lots of charts, no statement of what good looks like.
- **Staging without private networking or policy,** unlike production.
- **Feature flags never removed.**
- **Dependence on retired or retiring tooling:** Log Analytics agent, Azure Blueprints, Automation Update Management, Automation State Configuration, Azure Deployment Environments.

> [!REVIEW]
> Questions to ask about operations in any design:
>
> - Can every environment be created from source control with one pipeline run? When was that last proven?
> - Which infrastructure as code tool, where is state (if any), who can read and change it?
> - How do pipelines authenticate to Azure, and what can each identity do?
> - Can a person change production outside the pipeline? How would you know?
> - What is the release strategy for this platform, and what triggers a stop?
> - How long does rollback take, and has it been tested with a schema change in the release?
> - What are the SLOs, and which alerts page a human?
> - Who is on call, and which runbook do they open for each alert?
> - Which workspace receives logs, who can query it, what are the table plans and retention, and what is the expected daily ingestion?
> - Are Service Health and Resource Health alerts configured for the subscriptions and regions in use?
> - How are operating systems, runtimes, cluster versions and certificates kept current?
> - What load, failure and recovery tests gate a release?
> - Does anything depend on a product with an announced retirement date?

## Sources

- [Operational excellence design principles](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/principles)
- [Operational excellence checklist](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/checklist)
- [Safe deployment practices](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/safe-deployments)
- [Infrastructure as code design](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/infrastructure-as-code-design)
- [Workload supply chain](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/workload-supply-chain)
- [Observability in operational excellence](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/observability)
- [Incident management](https://learn.microsoft.com/en-us/azure/well-architected/operational-excellence/incident-response)
- [Health modeling](https://learn.microsoft.com/en-us/azure/well-architected/design-guides/health-modeling)
- [Comparing Terraform and Bicep](https://learn.microsoft.com/en-us/azure/developer/terraform/comparing-terraform-and-bicep)
- [Terraform AzAPI provider overview](https://learn.microsoft.com/en-us/azure/developer/terraform/overview-azapi-provider)
- [Store Terraform state in Azure Storage](https://learn.microsoft.com/en-us/azure/developer/terraform/store-state-in-azure-storage)
- [Bicep overview](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/overview)
- [Deployment stacks](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deployment-stacks)
- [Bicep what-if](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deploy-what-if)
- [Template specs](https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/template-specs)
- [Azure Blueprints retirement](https://learn.microsoft.com/en-us/azure/governance/blueprints/blueprint-retirement)
- [Azure Policy as code](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/policy-as-code)
- [Azure Verified Modules](https://azure.github.io/Azure-Verified-Modules/)
- [Connect GitHub Actions to Azure with OpenID Connect](https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure-openid-connect)
- [Connect Azure Pipelines to Azure](https://learn.microsoft.com/en-us/azure/devops/pipelines/library/connect-to-azure)
- [Managed DevOps Pools overview](https://learn.microsoft.com/en-us/azure/devops/managed-devops-pools/overview)
- [Azure Pipelines approvals and checks](https://learn.microsoft.com/en-us/azure/devops/pipelines/process/approvals)
- [Self-hosted runners and agents on Container Apps jobs](https://learn.microsoft.com/en-us/azure/container-apps/tutorial-ci-cd-runners-jobs)
- [App Service deployment slots](https://learn.microsoft.com/en-us/azure/app-service/deploy-staging-slots)
- [Container Apps revisions](https://learn.microsoft.com/en-us/azure/container-apps/revisions)
- [Container Apps blue-green deployment](https://learn.microsoft.com/en-us/azure/container-apps/blue-green-deployment)
- [AKS node pool rolling upgrades](https://learn.microsoft.com/en-us/azure/aks/upgrade-aks-node-pools-rolling)
- [Fleet Manager update orchestration](https://learn.microsoft.com/en-us/azure/kubernetes-fleet/concepts-update-orchestration)
- [Blue-green deployment of AKS clusters](https://learn.microsoft.com/en-us/azure/architecture/guide/aks/blue-green-deployment-for-aks)
- [Scale set upgrade policy modes](https://learn.microsoft.com/en-us/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-upgrade-policy)
- [Front Door routing methods](https://learn.microsoft.com/en-us/azure/frontdoor/routing-methods)
- [Traffic Manager routing methods](https://learn.microsoft.com/en-us/azure/traffic-manager/traffic-manager-routing-methods)
- [App Configuration feature management](https://learn.microsoft.com/en-us/azure/azure-app-configuration/concept-feature-management)
- [Zero-downtime versioned service updates](https://learn.microsoft.com/en-us/devops/operate/achieving-no-downtime-versioned-service-updates)
- [Azure Monitor overview](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/overview)
- [Azure Monitor Agent migration](https://learn.microsoft.com/en-us/azure/azure-monitor/agents/azure-monitor-agent-migration)
- [Design a Log Analytics workspace architecture](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/workspace-design)
- [Manage access to Log Analytics workspaces](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/manage-access)
- [Azure Monitor Logs overview and table plans](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-platform-logs)
- [Data retention in Log Analytics](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/data-retention-configure)
- [Azure Monitor Logs cost calculations](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/cost-logs)
- [Azure Monitor cost optimization best practices](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/best-practices-cost)
- [Workspace replication](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/workspace-replication)
- [Enable OpenTelemetry in Application Insights](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable)
- [Azure Monitor managed service for Prometheus](https://learn.microsoft.com/en-us/azure/azure-monitor/metrics/prometheus-metrics-overview)
- [Azure Managed Grafana overview](https://learn.microsoft.com/en-us/azure/managed-grafana/overview)
- [Azure Monitor dashboards with Grafana](https://learn.microsoft.com/en-us/azure/azure-monitor/visualize/visualize-grafana-overview)
- [Azure Monitor alerts overview](https://learn.microsoft.com/en-us/azure/azure-monitor/alerts/alerts-overview)
- [Azure Service Health overview](https://learn.microsoft.com/en-us/azure/service-health/overview)
- [Azure Monitor health models](https://learn.microsoft.com/en-us/azure/azure-monitor/health-models/overview)
- [Azure Monitor pipeline overview](https://learn.microsoft.com/en-us/azure/azure-monitor/data-collection/pipeline-overview)
- [What's new in Azure Monitor](https://learn.microsoft.com/en-us/azure/azure-monitor/fundamentals/whats-new)
- [Azure Native Integrations overview](https://learn.microsoft.com/en-us/azure/partner-solutions/overview)
- [Azure Update Manager overview](https://learn.microsoft.com/en-us/azure/update-manager/overview)
- [Azure Automation State Configuration overview](https://learn.microsoft.com/en-us/azure/automation/automation-dsc-overview)
- [Azure Resource Graph overview](https://learn.microsoft.com/en-us/azure/governance/resource-graph/overview)
- [Azure Copilot overview](https://learn.microsoft.com/en-us/azure/copilot/overview)
- [Azure SRE Agent overview](https://learn.microsoft.com/en-us/azure/sre-agent/overview)
- [Azure App Testing overview](https://learn.microsoft.com/en-us/azure/app-testing/overview-what-is-azure-app-testing)
- [Azure Chaos Studio overview](https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-overview)
- [Azure Deployment Environments retirement guide](https://learn.microsoft.com/en-us/azure/deployment-environments/deployment-environments-retirement-guide)
- [Microsoft Dev Box retirement guide](https://learn.microsoft.com/en-us/azure/dev-box/dev-box-retirement-guide)
