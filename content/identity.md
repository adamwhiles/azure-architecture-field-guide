# Identity with Microsoft Entra

This page helps you choose how workloads and users authenticate and get authorized: which Microsoft Entra product applies, which credential type a workload should use, which protocol flow fits an application, and what to do about legacy protocols, external users, hybrid identity and identity outages.

## The Microsoft Entra family at a glance

Microsoft Entra is the product family. Microsoft Entra ID is the directory inside it. Most review confusion comes from features that sit in different licenses, so know which product a design depends on.

| Product | What it is for | Licensing at a high level |
| --- | --- | --- |
| Microsoft Entra ID Free | Directory, single sign-on (SSO), security defaults multifactor authentication (MFA), app registrations, managed identities, basic business-to-business (B2B) guests | Included with Azure and Microsoft 365 subscriptions |
| Microsoft Entra ID P1 | Adds Conditional Access, application proxy, group-based app assignment, custom directory roles, password writeback, authentication strengths, token protection | Per user. Included in Microsoft 365 E3, E5, E7 and Business Premium |
| Microsoft Entra ID P2 | Adds ID Protection (risk-based Conditional Access), Privileged Identity Management (PIM), access reviews and core entitlement management | Per user. Included in Microsoft 365 E5 and E7 |
| Microsoft Entra ID Governance | Lifecycle workflows, advanced entitlement management, machine-learning assisted access reviews, PIM for Groups reviews | Per user product on top of Entra ID. Included in Entra Suite |
| Microsoft Entra ID Protection | Detects user and sign-in risk and feeds risk-based policies | Needs Entra ID P2. Included in Entra Suite |
| Microsoft Entra Suite | Bundle for workforce access: Private Access, Internet Access, ID Governance, ID Protection, Verified ID premium features | Per user. Requires Entra ID P1. Standalone or included in Microsoft 365 E7 |
| Microsoft Entra External ID | B2B collaboration in a workforce tenant, and customer identity and access management (CIAM) in an external tenant | Monthly active users (MAU). Core features free for the first 50,000 MAU. Add-ons have no free tier |
| Microsoft Entra Workload ID | Identity and access for applications, services and containers | Free edition covers managed identities, federation and app management policies. Premium is per workload identity per month and adds Conditional Access, ID Protection and access reviews for workload identities |
| Global Secure Access: Microsoft Entra Private Access | Identity-centric zero trust network access to private apps on any port and protocol, as a VPN replacement | Standalone or in Entra Suite. Users also need Entra ID P1 or P2 |
| Global Secure Access: Microsoft Entra Internet Access | Identity-based secure web gateway for internet and software as a service (SaaS) traffic, including prompt injection protection and shadow AI discovery | Standalone or in Entra Suite. The Microsoft traffic profile is included in Entra ID P1 or P2 |
| Microsoft Entra Verified ID | Issue and verify credentials based on decentralized identity standards | Core included with any Entra ID tenant, including Free. Face Check is an add-on, included in Entra Suite |
| Microsoft Entra Agent ID | Identity constructs for AI agents: agent identities, blueprints and optional agent user accounts | The platform is available to all Entra customers. Applying Conditional Access, ID Protection and governance to agents requires Microsoft Agent 365 (included in Microsoft 365 E7) |
| Microsoft Entra Domain Services | Managed domain with Kerberos, NTLM, Lightweight Directory Access Protocol (LDAP), group policy and domain join | Billed per hour by SKU (Standard, Enterprise, Premium), per replica set |
| Microsoft Entra application proxy | Publish on-premises web apps with pre-authentication and SSO | Entra ID P1 or P2 |
| Microsoft Entra Connect Sync and Cloud Sync | Synchronize Active Directory Domain Services (AD DS) with Entra ID | The sync tools need no extra license. Connect Health needs P1 |
| Microsoft Entra Permissions Management | Was the multicloud entitlement management product | Retired. See the callout below |

> [!CHANGED]
> Changes since older exam material:
> - Azure Active Directory is now Microsoft Entra ID. Azure AD Connect is Microsoft Entra Connect.
> - **Permissions Management** stopped being sold on April 1, 2025 and was retired on November 1, 2025. Do not accept it in a new design.
> - **Azure AD B2C** is not available to new customers since May 1, 2025. Existing customers are supported until at least May 2030. The B2C P2 tier was discontinued on March 15, 2026. New customer-facing apps use External ID in an external tenant.
> - **Global Secure Access** (Private Access and Internet Access) is generally available.
> - **Entra Agent ID** is generally available. The agent registry is converging into Microsoft Agent 365.
> - **Cloud Sync** is Microsoft's stated strategic direction for hybrid synchronization.

> [!TIP]
> In a review, ask which license each identity control depends on. A design that assumes Conditional Access needs P1 for every user in scope. Risk-based policies and PIM need P2 or ID Governance. Conditional Access for service principals needs Workload ID Premium. Agent policies need Agent 365.

## Workload identity: how applications authenticate

The rule: **no secrets where a managed identity works**. Microsoft's guidance for app credentials gives the order of preference: a managed identity, then a federated credential from a trusted platform, then a certificate. Its wording on client secrets is "Don't use password credentials".

### Options at a glance

| Option | Credential you manage | Best fit | Main limit |
| --- | --- | --- | --- |
| System-assigned managed identity | None | One Azure resource with its own permissions | Cannot be shared or created ahead of the resource |
| User-assigned managed identity | None | Shared identity, pre-provisioned access, compute that is replaced often | Separate lifecycle to manage. Shared identities widen blast radius |
| Workload identity federation | None (trust in an external token issuer) | GitHub Actions, Azure Pipelines, GitLab, Kubernetes, other clouds | Maximum 20 federated credentials per app or user-assigned identity |
| Microsoft Entra Workload ID on Azure Kubernetes Service (AKS) | None | Pods calling Azure resources | Federation limit per identity. Not supported on virtual nodes |
| Managed identity as a federated credential on an app registration | None | Cross-tenant access and any case that needs an app registration | User-assigned identity only. App and identity in the same tenant |
| Arc-enabled server managed identity | None | Servers on-premises or in other clouds | Requires the Azure Arc agent. System-assigned by default |
| Service principal with certificate | Certificate and its rotation | Hosts with no managed identity and no trusted token issuer | You own storage, rotation and expiry |
| Service principal with client secret | Secret and its rotation | Last resort where the client supports nothing else | Easy to leak. Block or cap lifetime with app management policies |

### System-assigned or user-assigned managed identity?

Microsoft's overview calls user-assigned identities "the recommended managed identity type for Microsoft services". Its best practice page still recommends system-assigned when you want audit logs tied to one resource and permissions that die with it.

| Question | System-assigned | User-assigned |
| --- | --- | --- |
| Lifecycle | Created and deleted with the resource | Independent. Must be deleted explicitly |
| Sharing | One resource only | Many resources can use it |
| Grant access before deployment | No. The identity does not exist yet | Yes. Create it and assign roles in advance |
| Compute replaced often (slots, blue-green, scale sets) | Each new resource gets a new identity and needs new role assignments | Role assignments survive replacement |
| Audit | Activity maps to exactly one resource | Shared identities blur which resource acted |
| Least privilege | Natural: one resource, one set of permissions | Needs discipline. Do not share one identity across unrelated apps |
| Use as federated credential or for cross-tenant | No | Yes |
| Region outage | Tied to the resource | An outage in the identity's home region affects control plane changes only. Resources already using it keep working |

**Field experience:** use one user-assigned identity per workload component per environment. Avoid a single "platform" identity that many apps share, because every app then holds the union of all permissions.

**Gotchas that apply to both types:**

- **Token caching.** The managed identity back end caches tokens per resource URI for around 24 hours. Changes to role or group membership can take several hours to apply, and you cannot force a refresh. Prefer direct role assignments over group membership for managed identities, and plan permission changes ahead of cutovers.
- **Clean-up.** Role assignments are not deleted when the identity is deleted. Remove them in the same change.
- **No cross-tenant.** Managed identities do not work across directories on their own. See the cross-tenant pattern below.
- **Policy coverage.** Managed identities are not covered by Conditional Access or ID Protection for workload identities. Control them with role scope, network restrictions on the target and monitoring.
- **Throttling.** The instance metadata endpoint limits managed identity requests. Cache tokens with the Azure Identity or Microsoft Authentication Library (MSAL) client libraries and do not request a token per call.

### App registrations, enterprise applications and service principals

- An **app registration** is the application object. It is the global definition of the app (redirect URIs, exposed scopes, app roles, credentials) and lives in the home tenant.
- An **enterprise application** is the service principal. It is the local instance of the app in one tenant and is what you assign users, roles and Conditional Access to.
- One application object has one service principal per tenant where it is used. A multitenant app gets a service principal in each customer tenant when consent is given.
- A managed identity is a service principal with no application object.

When a service principal needs its own credential, use a certificate, keep the private key in Key Vault or a hardware security module (HSM), and automate rotation. Use **app management policies** (included in the free Workload ID edition) to block new secrets or cap credential lifetimes tenant-wide.

### Workload identity federation

Federation lets an external token issuer stand in for a secret. Entra ID trusts tokens from the issuer for a specific subject and exchanges them for Entra tokens.

- **Supported scenarios:** GitHub Actions, Azure Pipelines service connections, Kubernetes (AKS, Amazon EKS, Google GKE, on-premises), Google Cloud, Amazon Web Services, and SPIFFE-based platforms.
- **Limits:** 20 federated identity credentials per application or user-assigned identity. No wildcards in the standard model.
- **Flexible federated identity credentials (preview)** allow expression-based subject matching for GitHub, GitLab and Terraform Cloud tokens.
- **Not supported:** tokens issued by Entra ID itself cannot be used as the incoming federated token, except through the managed identity pattern below.

**Pipeline guidance:** continuous integration and delivery (CI/CD) pipelines authenticate with federation, not stored secrets. Scope the subject claim to a repository and environment or branch, and give the pipeline identity a role at the narrowest scope that deploys the workload.

### AKS workload identity

Microsoft Entra Workload ID for AKS uses the cluster as an OpenID Connect (OIDC) issuer. A Kubernetes service account is annotated with the client ID of a user-assigned identity, and a federated credential on that identity trusts the service account. Pods exchange the projected service account token for an Entra token.

- AKS Automatic preconfigures the OIDC issuer and workload identity.
- **Pod-managed identity is deprecated** (October 24, 2022) and the managed add-on was supported only through September 2025. Reject new designs that use it.
- The 20 credential limit matters when many clusters share one identity. **Identity bindings** let multiple clusters share a user-assigned identity with one federated credential. Check its release status and SDK support before relying on it.

### Where a managed identity does not work

| Situation | Use instead |
| --- | --- |
| Call resources in another Entra tenant | A multitenant app registration with a user-assigned managed identity as its federated credential. The app is provisioned into the other tenant and granted roles there. No secret exists anywhere |
| Server outside Azure | Onboard it to Azure Arc. Arc-enabled servers get a system-assigned managed identity served from a local endpoint. User-assigned support is in preview |
| Kubernetes outside Azure | Workload identity federation with the cluster's OIDC issuer. Arc-enabled Kubernetes also documents workload identity federation, with inconsistent preview labeling across pages, so verify status |
| Other cloud or SaaS runtime with its own token issuer | Workload identity federation |
| Host with no agent and no token issuer | Service principal with a certificate held in an HSM or protected store |
| Target does not accept Entra tokens (third-party API, legacy database login) | Keep the target's secret in Key Vault and read it with a managed identity. See [Data protection and key management](#/data-protection) |
| Developer workstation | Developer sign-in through the Azure Identity library credential chain. Never copy a production secret locally |

{{tree:workload-identity}}

## Authentication protocols and flows

Use MSAL for every new application. The Azure AD Authentication Library (ADAL) has ended support.

| Application type | Flow | Notes |
| --- | --- | --- |
| Server-rendered web app | OAuth 2.0 authorization code (confidential client) with OIDC sign-in | Cache tokens server-side. Credential is a managed identity federated credential or a certificate |
| Single-page app (SPA) | Authorization code with Proof Key for Code Exchange (PKCE) | Public client. No secret in the browser |
| Web API calling another API as the user | On-behalf-of (OBO) | The middle tier exchanges the incoming user token for a downstream token. Preserves user identity end to end |
| Daemon, job or service | Client credentials | Use a managed identity where possible. Application permissions need admin consent |
| Mobile or desktop app | Authorization code with PKCE, interactive through the system browser or broker | Public client |
| Input-constrained device or CLI | Device code | Phishing-prone. Restrict it with Conditional Access where it is not needed |
| Commercial or legacy app that only speaks SAML | Security Assertion Markup Language (SAML) 2.0 | Fine for SSO to packaged apps. Prefer OIDC for anything you build |

**Do not use:**

- **Implicit grant.** Microsoft's guidance is to use authorization code with PKCE instead.
- **Resource owner password credentials (ROPC).** Deprecated. It cannot satisfy MFA or Conditional Access, so mandatory MFA breaks automation built on it.

> [!WARNING]
> A user account used as a "service account" with a stored password is the most common legacy pattern that mandatory MFA breaks. Migrate these to managed identities or service principals.

## Authorization

### Azure role-based access control

Azure role-based access control (RBAC) answers "who can do what on which Azure resource".

- **Scopes:** management group, subscription, resource group, resource. Assignments inherit downward and the model is additive.
- **Built-in before custom.** Custom roles are for gaps, not convenience. There is a tenant-wide limit on custom roles and a fixed limit on role assignments per subscription (5,000 as documented, and 500 per management group). Assign roles to groups to stay inside it.
- **Control plane and data plane are separate.** `Actions` manage the resource. `DataActions` read and write the data inside it. Contributor does not grant blob or Key Vault secret access when the service uses Entra authorization. It does grant indirect access where account keys or access policies remain enabled, which is one reason to disable shared keys and use Key Vault RBAC.
- **Privileged roles:** Owner, User Access Administrator and Role Based Access Control Administrator can create role assignments. Add a condition to constrain which roles and principal types a delegate (for example a deployment pipeline) can assign.

### Attribute-based access control conditions

Attribute-based access control (ABAC) adds a condition to a role assignment. Conditions currently apply to role assignments that have Blob Storage or Queue Storage data actions. They can test resource attributes (container name, blob index tags, path), request attributes, environment attributes (private link, time) and custom security attributes on the principal.

- **Best fit:** one storage account shared by several teams or tenants where container-per-team role assignments would exceed limits.
- **Avoid when:** you need an explicit deny. Conditions only narrow an allow.

### Microsoft Entra roles

Entra roles (Global Administrator, Application Administrator and so on) control the directory, not Azure resources. The two systems meet only when a Global Administrator elevates access to the root scope. Custom Entra roles and administrative units need P1 for the assigned administrators.

### Privileged Identity Management

PIM gives just-in-time, time-bound, approved activation for Entra roles, Azure resource roles and group membership (PIM for Groups). It needs Entra ID P2 or ID Governance for every user with an eligible assignment. Eligible assignments do not count toward the subscription role assignment limit.

**Field experience:** make human access to production eligible, not permanent, and activate through a group so one activation grants a coherent set of roles.

### App roles and groups claims

| | App roles | Groups claim |
| --- | --- | --- |
| Defined in | The app registration | The tenant |
| Portability across tenants | Moves with the app | Breaks. Group IDs differ per tenant |
| Token size risk | Low | Overage: the claim is cut off at 200 groups in a JSON Web Token and 150 in a SAML assertion, and the app must call Microsoft Graph |
| Works for daemons | Yes (application permissions) | No |

Choose app roles for apps you build, especially multitenant ones. If you must emit groups, emit only groups assigned to the application. Assigning groups to app roles needs P1, and nested groups are not expanded for assignment.

### Least privilege patterns for workloads

- One identity per component. The web tier and the worker do not share an identity.
- Assign data plane roles (for example Storage Blob Data Reader) at the resource or container, not Contributor at the resource group.
- Separate the deployment identity (control plane rights, no data rights) from the runtime identity (data rights, no control plane rights).
- No Owner for pipelines. Use a constrained Role Based Access Control Administrator assignment if the pipeline must assign roles.
- Prefer delegated access with OBO over application permissions when the action is on behalf of a user, so the user's own permissions bound what the app can do.

## Conditional Access essentials for architects

Conditional Access is the policy engine for sign-ins. It needs P1. Risk-based conditions need P2. Tenants without it rely on security defaults.

**Baseline to expect in any tenant hosting production workloads:**

- MFA for all users, with phishing-resistant authentication strength (passkeys, Windows Hello for Business, certificate-based authentication) for administrators.
- Legacy authentication blocked.
- Device compliance or approved location for administrative portals and sensitive apps.
- At least two emergency access accounts, excluded from blocking policies and monitored.

### Mandatory MFA for Azure sign-ins

Microsoft now enforces MFA at the platform, independent of your policies.

| Phase | Started | Scope |
| --- | --- | --- |
| Phase 1 | October 2024 (Microsoft 365 admin center from February 2025) | Azure portal, Microsoft Entra admin center, Microsoft Intune admin center: any create, read, update or delete operation |
| Phase 2 | October 1, 2025 | Azure CLI, Azure PowerShell, Azure mobile app, infrastructure as code tools, SDKs and the Azure Resource Manager REST API: create, update and delete operations. Read operations do not require MFA |

- Postponement was available until September 30, 2025 for Phase 1 and July 1, 2026 for Phase 2. Both windows have passed.
- Phase 2 is enforced by Azure Resource Manager, so it applies to any client that calls the management endpoint with a user token.
- **Workload identities are not affected.** Managed identities and service principals carry on. User accounts used for automation fail.
- **Emergency access accounts must also use MFA.** Give them passkeys (FIDO2) or certificate-based authentication.
- There is no opt-out. Enforcement applies to the public cloud only.

### Continuous access evaluation

Continuous access evaluation (CAE) lets resource providers reject a token before it expires when a critical event occurs: account disabled or deleted, password change, MFA enabled, refresh tokens revoked, or high user risk. Location policy changes are enforced immediately. Other events can take up to 15 minutes to propagate.

- CAE-capable sessions get long-lived tokens (up to 28 hours), which improves resilience during an Entra outage.
- Coverage is limited to supporting resource providers such as Exchange Online, SharePoint Online, Teams and Microsoft Graph. Your own APIs need to implement claims challenges to take part.
- CAE for workload identities covers single-tenant service principals calling Microsoft Graph and needs Workload ID Premium. Managed identities are not supported.

### Token protection

Token protection is a Conditional Access session control that binds sign-in session tokens to the device, to reduce token theft and replay. It is generally available for native apps on Windows, iOS, iPadOS and macOS, with browser support in preview for Azure Resource Manager web apps. It covers Exchange Online, SharePoint Online and Teams, plus Azure Virtual Desktop and Windows 365 on Windows. It needs P1.

### Conditional Access for workload identities and agents

- **Service principals:** policies apply only to single-tenant service principals registered in your tenant. Block is the only grant control, with location and service principal risk as conditions. Needs Workload ID Premium.
- **Agents (preview):** policies can target agent identities and agent users. Block is the only control and agent risk the main condition. Needs Agent 365.

## External users and customers

| Who signs in | Solution | Where identities live |
| --- | --- | --- |
| Partners and suppliers using your internal apps | B2B collaboration (External ID in the workforce tenant) | Guest objects in your workforce tenant. They authenticate at home |
| Partners in Teams shared channels only | B2B direct connect | No guest object. Mutual trust through cross-tenant access settings |
| Your own users spread across several tenants | Multitenant organization with cross-tenant synchronization | Synchronized as B2B users. Source users need P1 |
| Consumers or business customers of an app you publish | External ID in an **external tenant** | A separate tenant holding only customer accounts and the app registrations |
| Customers who are organizations with their own Entra tenant | A **multitenant app** registered in your tenant | Users stay in their home tenants. Each customer consents and gets a service principal |
| Existing consumer app on Azure AD B2C | Stay, and plan migration | B2C tenant. No new customers since May 1, 2025 |

### B2B collaboration

- **Best fit:** a bounded set of partner users who need your SharePoint sites, line-of-business apps or Azure resources.
- **Avoid when:** you expect consumer scale or self-service sign-up by the public. Do not fill a workforce directory with customers.
- **Pros:** your Conditional Access applies. Cross-tenant access settings let you trust the partner's MFA and device claims. Entitlement management automates onboarding and expiry.
- **Cons and trade-offs:** guests are directory objects that need lifecycle management. Stale guests are a standing audit finding.
- **Gotchas:** guests are not covered by the backup authentication system and CAE does not support guest accounts.
- **Cost model:** MAU billing for external users.

### External ID in an external tenant

- **Best fit:** customer-facing web and mobile apps that need self-service sign-up, social identity providers, branded sign-in and customer MFA.
- **Avoid when:** you depend on features it lacks. ID Protection and ID Governance are not supported in external tenants, Conditional Access conditions are limited, and it is available in public clouds only.
- **Pros:** same Entra platform and MSAL libraries as workforce apps. User flows replace most B2C custom policies. Custom authentication extensions cover sign-up validation and token enrichment. Federation supports Apple, Facebook, Google, OIDC and SAML or WS-Federation providers. MFA methods include email one-time passcode, SMS, time-based one-time passwords and passkeys.
- **Cons and trade-offs:** not feature-equivalent to B2C custom policies. Native authentication V2 and bring-your-own user experience are in preview.
- **Gotchas:** a default object limit applies per external tenant (documented as 300,000 objects, raised through support) and there is a per-tenant request rate limit. Size these before a launch.
- **Cost model:** MAU, first 50,000 free for core features. SMS, machine-to-machine and other add-ons are charged from the first use.
- **Reliability:** inherits the Entra ID platform. The backup authentication system does not cover B2B or B2C style scenarios.

### Multitenant apps

- **Best fit:** SaaS sold to organizations that already use Entra ID. Each customer's administrators keep control through consent, user assignment and their own Conditional Access.
- **Avoid when:** customers have no Entra tenant, or you need to own the sign-up experience.
- **Gotchas:** validate the issuer and tenant ID claims and map tenants to customers in your own data. Use app roles, not group IDs. Application permissions always need the customer administrator's consent. Multitenant apps do not span national clouds.

### B2B guests or an external tenant?

Use guests when the people are collaborators who need your internal resources and should fall under your workforce policies. Use an external tenant when the people are customers of an application and should never appear in the workforce directory. If the same person is both, they get both.

{{tree:user-identity}}

## Legacy authentication needs in the cloud

Kerberos, NTLM and LDAP do not disappear when an application moves to Azure. First ask whether the app can be changed to use OIDC or SAML. If not, choose the smallest legacy footprint that works.

| Option | What it provides | Best fit | Does not provide | Operational burden |
| --- | --- | --- | --- | --- |
| Microsoft Entra Domain Services | Managed domain: domain join, group policy, LDAP, Kerberos, NTLM | Lift-and-shift apps in Azure that need a domain and have no need for the on-premises forest | Domain Admin or Enterprise Admin rights, schema extensions, account-based constrained delegation | Low. Microsoft runs the domain controllers |
| AD DS domain controllers on Azure VMs | Full Active Directory, as an extension of an existing forest or a new one | Apps that need the existing forest, schema extensions, full delegation or complex trusts | Nothing. It is full AD DS | High. You patch, back up, monitor and secure tier 0 servers |
| Microsoft Entra Kerberos | Entra ID acts as a Kerberos Key Distribution Center for specific services | Azure Files, Azure Virtual Desktop profiles, SQL Managed Instance Windows authentication, Windows Hello cloud Kerberos trust | General-purpose Kerberos for arbitrary apps, LDAP, NTLM, group policy | Very low |
| Microsoft Entra application proxy | Publishes on-premises web apps with Entra pre-authentication and SSO | Web apps using Windows integrated authentication, headers or SAML | Non-web protocols. NTLM as an SSO method | Low. Outbound-only connectors |
| Microsoft Entra Private Access | Identity-based access to any private TCP or UDP resource | Replacing VPN access to legacy apps, including Kerberos SSO to on-premises resources | A directory. The apps still authenticate against AD DS | Low to medium. Connectors plus client on devices |

### Microsoft Entra Domain Services

- **Best fit:** a small number of legacy apps in Azure where a self-contained managed domain is enough.
- **Avoid when:** the app needs the on-premises forest's schema extensions, Domain Admin rights or writeback to on-premises AD.
- **Pros:** no domain controllers to run. Users and groups arrive by one-way synchronization from Entra ID.
- **Cons and trade-offs:** one managed domain per Entra tenant. Synchronization is one-way. Only resource-based Kerberos constrained delegation. Trusts are forest trusts and need the Enterprise SKU or higher.
- **Gotchas:** cloud-only users must change their password before they can sign in to the managed domain, because legacy password hashes are generated at that point. Federated tenants without password hash synchronization cannot use it. Microsoft positions it as a transitional capability.
- **Cost model:** per hour by SKU, multiplied by the number of replica sets.
- **Reliability:** replica sets place the domain in more regions (up to five including the first, Enterprise SKU or higher, fully meshed virtual network peering required).

### AD DS domain controllers on Azure VMs

- **Best fit:** existing forest extended to Azure for apps that need it, or disaster recovery (DR) for on-premises AD.
- **Avoid when:** the only driver is file share access or Azure Virtual Desktop profiles. Entra Kerberos covers those.
- **Pros:** complete compatibility. Same forest, same group policy, same service accounts.
- **Cons and trade-offs:** you run tier 0 infrastructure in the cloud: patching, backup, hardened administration paths and site topology.
- **Gotchas:** place domain controllers in at least two availability zones, in an identity subscription isolated from workloads. Do not expose them. See [Governance and landing zones](#/governance-landing-zones).
- **Cost model:** VM, disk and license cost, plus operations.
- **Reliability:** your design. AD replication gives multi-region resilience if you place controllers in each region.

### Microsoft Entra Kerberos

- **Best fit:** identity-based Server Message Block (SMB) access to Azure Files, FSLogix profiles and SQL Managed Instance Windows authentication without domain controllers in Azure.
- **Avoid when:** you need Kerberos for arbitrary services, or guest users must authenticate.
- **Gotchas:** cloud-only identity support is in preview. Hybrid identity scenarios may still need line of sight to a domain controller for some steps. Azure Files with Entra Kerberos does not support MFA, so exclude the storage app from MFA policies as documented.

### Application proxy or Private Access?

Application proxy is for web apps only and gives pre-authentication, Conditional Access and SSO at the HTTP layer. Private Access builds on the same connector and extends access to any port and protocol, with per-app segmentation and Kerberos SSO when domain controllers are published. Choose application proxy when browser access to a few web apps is all you need and you have P1. Choose Private Access when you are replacing a VPN or need non-web protocols, and you have the license.

## Hybrid identity

**Current recommendation:** cloud authentication with password hash synchronization (PHS). Enable PHS whichever method you pick, because it also enables leaked credential detection and gives a fallback.

| Method | Use when | Trade-off |
| --- | --- | --- |
| Password hash synchronization | Default | Hashes of hashes are stored in the cloud. Simplest and most resilient |
| Pass-through authentication | Policy requires on-premises validation of every sign-in | Sign-in depends on on-premises agents and network. Failover to PHS is not automatic |
| Federation (Active Directory Federation Services or third party) | A requirement no cloud method meets | Most complex to run and secure. An on-premises outage stops cloud sign-in |

### Connect Sync or Cloud Sync?

Microsoft states that Cloud Sync is its strategic direction and that new features are built there first.

| | Connect Sync | Cloud Sync |
| --- | --- | --- |
| Architecture | Server with sync engine and SQL database on-premises | Lightweight agents. Configuration and engine in the cloud |
| High availability | Active server plus a staging server you maintain | Multiple agents |
| Disconnected forests | No | Yes |
| Scale per domain | No stated limit | 150,000 objects as documented |
| Large groups | 250,000 members | 50,000 members |
| Advanced sync rules, cross-forest references, device writeback | Yes | No |
| Pass-through authentication and federation setup | Yes | Managed separately |

- Choose Cloud Sync for new deployments unless you need a capability in the last three rows.
- **Deadline:** Connect Sync must be at version 2.6.84.0 or later with application-based authentication by April 7, 2027, or synchronization stops. All 1.x versions no longer function.
- The sync server is a tier 0 asset. Compromise of it is compromise of the directory.

## Identity resilience and identity as a DR dependency

Every workload depends on Entra ID to issue tokens. You cannot make Entra ID more available, but you can design so that an outage hurts less.

**What Microsoft provides:**

- A 99.99% availability commitment for authentication. Monthly attainment is published on Learn.
- The **backup authentication system**, which reissues tokens for supported scenarios when the primary service is degraded.

**What the backup authentication system covers:**

| Identity or scenario | Covered |
| --- | --- |
| Users who authenticated with the same app and device in the last three days | Yes, for supported apps and protocols |
| Managed identities | Yes |
| Service principals that are not managed identities | No |
| Guest users and B2B or B2C style scenarios | No |
| New interactive sign-ins that need fresh MFA or real-time risk evaluation | No |

Protocol coverage is partial. Check the documented list for your app pattern, because some OIDC and SAML patterns are not supported.

**Conditional Access resilience defaults** are on by default. During an outage the backup system extends existing sessions even when it cannot evaluate conditions such as group membership or risk in real time. If you disable resilience defaults for a policy, affected access is denied during an outage. Disable only where that is the intended trade-off.

**What happens to applications during an Entra outage:**

- Requests that carry a still-valid access token keep working, because resource providers validate tokens locally.
- Apps that cache tokens and refresh them ahead of expiry ride through short incidents. MSAL does this.
- CAE-capable sessions hold tokens for up to 28 hours.
- Managed identity tokens are cached by the platform for around 24 hours and are covered by the backup system. Managed identities also use regional endpoints.
- Secrets-based service principals have the weakest position: no backup coverage.

**Design guidance:**

- Use managed identities. This is a reliability decision as well as a security one.
- Use MSAL or the Azure Identity library and do not request a token per call.
- Retry token acquisition with exponential backoff.
- Keep sessions for user-facing apps where security allows, so that users are not forced to reauthenticate mid-incident.

**Identity in a DR plan:**

- Entra ID is a global service. Your identity dependencies that are regional need their own plan: domain controllers, Domain Services replica sets, application proxy and Private Access connectors, sync servers and federation servers.
- Role assignments are per scope. The DR region's resources need the same assignments, created in advance. Role and group changes for managed identities take hours to apply, so do not plan to grant access during failover.
- Key Vault access is part of the identity path. See [Data protection and key management](#/data-protection).
- Emergency access accounts must work without the federation or pass-through path, and must satisfy mandatory MFA.
- Test failover with identity in scope. See [Disaster recovery strategies](#/dr-strategies).

## Identity for AI apps and agents

- **User identity passthrough.** For retrieval over data with per-user permissions, carry the user's identity to the data source with the OBO flow and let the source trim results. An app that queries with its own identity and filters afterwards will leak sooner or later. See [RAG and knowledge retrieval](#/ai-rag).
- **Application identity for the model call.** Call model endpoints with a managed identity and data plane roles. Disable key-based access where the service allows it.
- **Agent identities.** Microsoft Entra Agent ID gives each agent its own identity, created from a blueprint that holds credentials and policy. Interactive agents act for a user with OBO. Autonomous agents use client credentials with their own permissions. Microsoft Foundry Agent Service now provisions an identity per agent. Agents created earlier may still use a shared project identity, and migration changes the identity, so role assignments must be recreated.
- **Delegation limits.** Foundry can act as the OBO actor only for a limited set of Microsoft-owned tools. For custom Model Context Protocol servers or third-party tools, plan for the agent identity as actor (preview) or an in-conversation OAuth sign-in.
- **Govern agents like privileged workloads.** Give each agent a sponsor, least-privilege roles and an expiry. Conditional Access and ID Protection for agents need Agent 365.

More in [Agents and orchestration](#/ai-agents) and [AI workload architecture](#/ai-architecture).

## Common mistakes

- Client secrets in app settings or pipeline variables when a managed identity or federation would work.
- One user-assigned identity shared by every app in a landing zone.
- Contributor or Owner on a resource group for a runtime identity that only needs to read blobs.
- Deployment pipeline identity with Owner at subscription scope and no condition on role assignment.
- Assuming Contributor cannot read data while shared keys or Key Vault access policies are still enabled.
- Authorizing on group IDs in a multitenant app, or ignoring the groups overage limit.
- User accounts with stored passwords running automation, now broken by Phase 2 of mandatory MFA.
- Emergency access accounts with no phishing-resistant MFA method.
- Planning to grant managed identity permissions during a failover, forgetting the caching delay.
- Customers created as guests in the workforce tenant.
- A new design on Azure AD B2C, pod-managed identity, ADAL, ROPC or Permissions Management.
- Domain controllers on VMs deployed only to get SMB access to Azure Files.
- Federation kept as the primary sign-in method with no password hash synchronization fallback.
- An AI app that reads all documents with its own identity and filters by user in application code.

> [!REVIEW]
> Questions to ask when reviewing identity in a design:
> - For each component, what identity does it run as and what exact roles does it hold at what scope?
> - Where is there a secret or certificate, and why could a managed identity or federation not replace it?
> - Is the deployment identity separate from the runtime identity?
> - Which identity controls assume a license (P1, P2, ID Governance, Workload ID Premium, Agent 365), and do all users in scope have it?
> - How do users from outside the organization sign in, and where do their accounts live?
> - Which flows does each client use? Is anything on implicit grant, ROPC or device code?
> - Does anything need Kerberos, NTLM or LDAP? What is the plan to remove that dependency?
> - What happens to this workload if Entra ID cannot issue new tokens for an hour? Which identities are covered by the backup authentication system?
> - Are the DR region's role assignments, identities and Key Vault access already in place?
> - Who can assign roles in this subscription, and is that constrained?
> - For AI features, whose identity reaches the data: the user's or the app's?

## Sources

- [What is Microsoft Entra?](https://learn.microsoft.com/en-us/entra/fundamentals/what-is-entra)
- [Microsoft Entra licensing](https://learn.microsoft.com/en-us/entra/fundamentals/licensing)
- [What's Microsoft Entra Permissions Management? (retirement notice)](https://learn.microsoft.com/en-us/previous-versions/entra/permissions-management/overview)
- [Azure AD B2C frequently asked questions (end of sale)](https://learn.microsoft.com/en-us/azure/active-directory-b2c/faq)
- [What is Global Secure Access?](https://learn.microsoft.com/en-us/entra/global-secure-access/overview-what-is-global-secure-access)
- [Workload identities overview](https://learn.microsoft.com/en-us/entra/workload-id/workload-identities-overview)
- [Workload identities frequently asked questions](https://learn.microsoft.com/en-us/entra/workload-id/workload-identities-faqs)
- [Managed identities for Azure resources overview](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/overview)
- [Managed identity best practice recommendations](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/managed-identity-best-practice-recommendations)
- [Managed identities frequently asked questions](https://learn.microsoft.com/en-us/entra/identity/managed-identities-azure-resources/managed-identities-faq)
- [Workload identity federation](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation)
- [Workload identity federation considerations](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-considerations)
- [Configure an application to trust a managed identity](https://learn.microsoft.com/en-us/entra/workload-id/workload-identity-federation-config-app-trust-managed-identity)
- [Use Microsoft Entra Workload ID with AKS](https://learn.microsoft.com/en-us/azure/aks/workload-identity-overview)
- [Authenticate against Azure resources with Azure Arc-enabled servers](https://learn.microsoft.com/en-us/azure/azure-arc/servers/managed-identity-authentication)
- [Application and service principal objects](https://learn.microsoft.com/en-us/entra/identity-platform/app-objects-and-service-principals)
- [Security best practices for application properties](https://learn.microsoft.com/en-us/entra/identity-platform/security-best-practices-for-app-registration)
- [Authentication flows supported in MSAL](https://learn.microsoft.com/en-us/entra/identity-platform/msal-authentication-flows)
- [Authentication flows and application scenarios](https://learn.microsoft.com/en-us/entra/identity-platform/authentication-flows-app-scenarios)
- [What is Azure RBAC?](https://learn.microsoft.com/en-us/azure/role-based-access-control/overview)
- [Troubleshoot Azure RBAC limits](https://learn.microsoft.com/en-us/azure/role-based-access-control/troubleshoot-limits)
- [What is Azure ABAC?](https://learn.microsoft.com/en-us/azure/role-based-access-control/conditions-overview)
- [Delegate Azure role assignment management with conditions](https://learn.microsoft.com/en-us/azure/role-based-access-control/delegate-role-assignments-overview)
- [What is Privileged Identity Management?](https://learn.microsoft.com/en-us/entra/id-governance/privileged-identity-management/pim-configure)
- [Add app roles to your application](https://learn.microsoft.com/en-us/entra/identity-platform/howto-add-app-roles-in-apps)
- [Configure optional claims (groups overage)](https://learn.microsoft.com/en-us/entra/identity-platform/optional-claims)
- [Plan for mandatory Microsoft Entra multifactor authentication](https://learn.microsoft.com/en-us/entra/identity/authentication/concept-mandatory-multifactor-authentication)
- [Continuous access evaluation](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-continuous-access-evaluation)
- [Token protection in Conditional Access](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-token-protection)
- [Conditional Access for workload identities](https://learn.microsoft.com/en-us/entra/identity/conditional-access/workload-identity)
- [Introduction to Microsoft Entra External ID](https://learn.microsoft.com/en-us/entra/external-id/external-identities-overview)
- [Supported features in external tenants](https://learn.microsoft.com/en-us/entra/external-id/customers/concept-supported-features-customers)
- [External ID service limits](https://learn.microsoft.com/en-us/entra/external-id/customers/reference-service-limits)
- [Tenancy in Microsoft Entra ID (single and multitenant apps)](https://learn.microsoft.com/en-us/entra/identity-platform/single-and-multi-tenant-apps)
- [What is Microsoft Entra Domain Services?](https://learn.microsoft.com/en-us/entra/identity/domain-services/overview)
- [Compare self-managed AD DS, Microsoft Entra ID and Domain Services](https://learn.microsoft.com/en-us/entra/identity/domain-services/compare-identity-solutions)
- [Replica sets in Microsoft Entra Domain Services](https://learn.microsoft.com/en-us/entra/identity/domain-services/concepts-replica-sets)
- [Microsoft Entra Kerberos overview](https://learn.microsoft.com/en-us/entra/identity/authentication/kerberos)
- [Microsoft Entra application proxy overview](https://learn.microsoft.com/en-us/entra/identity/app-proxy/overview-what-is-app-proxy)
- [Choose the right authentication method for hybrid identity](https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/choose-ad-authn)
- [Connect Sync to Cloud Sync decision guide](https://learn.microsoft.com/en-us/entra/identity/hybrid/cloud-sync/connect-to-cloud-sync-decision-guide)
- [Microsoft Entra Connect version history](https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/reference-connect-version-history)
- [Microsoft Entra backup authentication system](https://learn.microsoft.com/en-us/entra/architecture/backup-authentication-system)
- [Conditional Access resilience defaults](https://learn.microsoft.com/en-us/entra/identity/conditional-access/resilience-defaults)
- [Microsoft Entra SLA performance](https://learn.microsoft.com/en-us/entra/identity/monitoring-health/reference-sla-performance)
- [Increase resilience of authentication in client applications](https://learn.microsoft.com/en-us/entra/architecture/resilience-client-app)
- [What is Microsoft Entra Agent ID?](https://learn.microsoft.com/en-us/entra/agent-id/what-is-microsoft-entra-agent-id)
- [Agent identity concepts in Microsoft Foundry](https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/agent-identity)
