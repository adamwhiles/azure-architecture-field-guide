# Data protection and key management

This page helps you decide how data is classified and encrypted at rest, in transit and in use, whether customer-managed keys are worth their operational cost, which key management service to use, and how to design Key Vault, secrets handling, database and storage security, and data residency.

## Classification drives controls

Classify first. The Well-Architected recommendation (SE:03) is to label all workload data and use the classification to drive design, implementation and security priority. A design that does not state its data classification cannot justify its controls in either direction.

| Classification | Typical content | Encryption at rest | Access | Network | Monitoring |
| --- | --- | --- | --- | --- | --- |
| Public | Published content | Platform-managed keys | Authenticated writes | Public endpoints acceptable | Activity log |
| General or internal | Business data with low impact if disclosed | Platform-managed keys | Microsoft Entra ID with role-based access control (RBAC) | Private endpoints preferred | Resource logs |
| Confidential | Personal data, financial records, intellectual property | Platform-managed keys, or customer-managed keys where policy requires | Entra ID only, local authentication disabled, least privilege data roles | Private endpoints, public access disabled | Data plane logs, Defender plans |
| Highly confidential or regulated | Payment card data, health records, secrets, regulated datasets | Customer-managed keys in a hardware security module (HSM), column or field encryption for the most sensitive attributes | Just-in-time access, separation of duties between data and key administrators | Private only, egress controlled | Full audit with long retention, alerts on key and data access |

- Use the organization's taxonomy. Do not invent one per workload.
- Classify at the level of the data store and, for databases, the column. One sensitive column sets the classification of the whole store.
- Automated discovery (Microsoft Purview, Defender for Cloud data security posture) finds what you forgot. Validate its findings manually.
- The matching control tiers across network, identity and monitoring are in the [security controls tree](#/tree/security-controls).

## Encryption at rest

All Azure storage and database services encrypt at rest by default. The decision is who holds the key that protects the data encryption key.

| Model | Who controls the key encryption key | What you operate | Use when |
| --- | --- | --- | --- |
| Platform-managed keys (PMK) | Microsoft. Rotation is automatic | Nothing | Default for all data unless a requirement says otherwise |
| Customer-managed keys (CMK) | You, in Azure Key Vault or Key Vault Managed HSM | Vault, key lifecycle, access for each service identity, monitoring, disaster recovery (DR) for the key | A regulation, contract or policy requires customer control or the ability to revoke |
| CMK with an external key (external key management on Managed HSM) | You, in an HSM you operate outside Azure | All of the above plus the external HSM and its connectivity | Sovereignty mandates that the key never resides in the cloud. Microsoft describes it as a last-resort option |
| Double encryption (infrastructure encryption) | Two layers: the service layer (PMK or CMK) and an infrastructure layer with platform-managed keys | Depends on the service layer | A compliance requirement for two independent layers and algorithms |
| Client-side or application-level encryption | Your application | Key distribution and crypto code | The service itself must never see plaintext |

Platform-managed keys were previously called service-managed keys. Both terms still appear in documentation.

### How CMK works

Services use envelope encryption. A data encryption key (DEK) encrypts the data. Your key encryption key (KEK) in the vault wraps the DEK and never leaves the vault. The service calls wrap and unwrap with its managed identity. Rotating the KEK re-wraps DEKs. It does not re-encrypt the data.

```mermaid
flowchart LR
  svc["Azure service (storage, database, disk)"] --> mi["Service managed identity"]
  mi --> kv["Key Vault or Managed HSM"]
  kv --> kek["Key encryption key (your key)"]
  kek --> dek["Wrapped data encryption key"]
  dek --> data["Encrypted data"]
```

### What CMK really buys and what it costs

**What you get:**

- **Revocation.** Disabling the key or removing the service's access makes the data unreadable. This is the control auditors ask for.
- **Rotation on your schedule** and evidence of it.
- **Separation of duties.** Key administrators are different people from data administrators.
- **Audit.** Every wrap and unwrap is logged in your vault.

**What you do not get:**

- Stronger cryptography. The algorithm is the same.
- Protection from anyone who has legitimate data plane access. A compromised application identity reads plaintext with either model.
- Protection of data in use.

**What it costs:**

- **An availability dependency.** If the service cannot reach the key, the data becomes unavailable. Revocation is not instant and neither is recovery.
- **A new way to lose data permanently.** Loss of the key is loss of the data. Soft delete and purge protection are mandatory on the vault for this reason.
- **Operations.** Key rotation, expiry monitoring, access for every new service identity, DR for the vault, and incident runbooks for key access failures.
- **Feature constraints** on some services, listed below.

### Service behavior when the key is unavailable

| Service | Behavior as documented | Key placement and other constraints |
| --- | --- | --- |
| Azure SQL Database (transparent data encryption, TDE, with CMK) | Loses access: within about 10 minutes the database starts denying connections. With authorization or not-found errors it is marked inaccessible after 30 minutes. For service errors there is a 24-hour buffer. If access returns within 30 minutes it recovers automatically within the hour | Vault can be in any region. Soft delete and purge protection required. With geo-replication or failover groups, every server needs access to the keys. Use a dedicated vault |
| Azure Storage | Operations fail with a forbidden error when the key is disabled | Vault can be in a different region, subscription or tenant. A new key version is picked up once daily, so wait 24 hours before disabling the old version |
| Managed disks | VMs shut down automatically and disk I/O begins to fail about an hour after the key is disabled, deleted or expired | Vault or Managed HSM must be in the same region as the disks. Double encryption is not supported on Ultra Disks or Premium SSD v2 |
| Azure Database for PostgreSQL flexible server | Data becomes inaccessible. See the service documentation for timings | The encryption mode is chosen at server creation and cannot be changed later |
| Azure Cosmos DB | Data becomes inaccessible. See the service documentation for timings | CMK is a second layer over platform encryption. Check the vault networking constraints in the Cosmos DB documentation before locking the vault to private endpoints |

### DR implications of CMK

- The key vault is now part of the data tier's recovery path. Its recovery characteristics must be at least as good as the data store's.
- Key Vault replicates to the paired region, but failover is initiated by Microsoft, may be delayed, and leaves the vault read-only. Read-only is enough for wrap and unwrap, so services keep working, but you cannot rotate or create keys.
- Regions without a pair have no cross-region replication for Key Vault. Use a vault per region and plan key backup and restore, or keep the same key material in both.
- Managed HSM recovery is manual unless multi-region replication is enabled.
- For geo-replicated databases, give the secondary its own access to the keys before failover. A failover that succeeds for the database and fails for the key is a failed failover.
- Test it: disable key access in a non-production environment and time the outage and the recovery.

### Platform-managed or customer-managed keys?

| | Platform-managed | Customer-managed |
| --- | --- | --- |
| Confidentiality against outside attackers | Same | Same |
| Revocation by customer | No | Yes |
| Operational burden | None | Significant and permanent |
| New failure modes | None | Key unavailable, key deleted, identity loses access, expiry |
| Cost | Included | Vault or HSM cost, key operations, engineering time |
| Meets "customer controls the keys" mandates | No | Yes |

**Decision:** use platform-managed keys unless a written requirement names customer control of keys. When CMK is required, Microsoft's guidance is Key Vault Premium as the minimum and Managed HSM for key sovereignty.

**Field experience:** CMK is often requested as a default "for security". Ask which threat it mitigates in this workload. If the answer is an audit checkbox, apply it to the stores in scope of that audit and not to every storage account in the estate.

### Virtual machine disks

- **Encryption at host** is the recommended option for new VMs. It encrypts temp disks and caches and uses no VM CPU.
- **Azure Disk Encryption** (BitLocker or DM-Crypt inside the guest) retires on September 15, 2028. After that date encrypted disks will fail to unlock after a reboot. Plan migration for existing VMs and reject it in new designs.
- Confidential VMs use confidential OS disk encryption bound to the VM's virtual trusted platform module.

## Encryption in transit

Require TLS 1.2 or later everywhere and set the minimum version explicitly on each resource. Do not rely on the default.

### TLS 1.0 and 1.1 retirement state

Microsoft announced that TLS 1.2 or later is required for all connections to Azure services by August 31, 2025 unless service documentation says otherwise. Several services have their own dates.

| Service | State of TLS 1.0 and 1.1 | Notes |
| --- | --- | --- |
| Azure Resource Manager | Stopped March 1, 2025 | |
| Azure SQL Database | Retired. Minimum cannot be set below 1.2 | Setting 1.2 accepts 1.2 and 1.3 |
| Azure Cosmos DB | TLS 1.2 or higher required since August 31, 2025 | TLS 1.3 enabled |
| Application Gateway | Ended August 31, 2025 | Old predefined policies removed. TLS 1.3 needs the 2022 predefined or CustomV2 policies on v2 SKUs |
| Azure Front Door | Not supported | Supports 1.2 and 1.3. DHE cipher suites retired April 1, 2026 |
| Azure Event Hubs | Not supported as of October 20, 2025, as documented | The page is internally inconsistent. Set the namespace minimum to 1.2 |
| Azure Storage | Retirement date February 3, 2026 | The minimum TLS property is not set by default when created through APIs or templates. Set it. TLS 1.3 is supported but cannot be enforced as the minimum |
| Azure Cache for Redis | Minimum 1.2 since April 1, 2025 | Azure Managed Redis supports 1.2 and 1.3 only |
| App Service, Functions, Logic Apps Standard | **Still accepted until May 31, 2027** for inbound connections | New apps default to 1.2. Set the minimum on existing apps now. TLS 1.3 is supported |
| Key Vault, API Management | TLS 1.2 and 1.3 | API Management supports 1.3 in all tiers |

> [!WARNING]
> App Service is the notable exception. An old app with a minimum TLS setting below 1.2 still accepts weak connections until the 2027 date. Check the setting on every app, including the deployment (SCM) site.

### Mutual TLS options

Mutual TLS (mTLS) authenticates the client with a certificate. It is a localized control for specific links, not a replacement for Entra authentication.

| Where | Support | Notes |
| --- | --- | --- |
| Azure Front Door | Client mTLS is generally available on Premium | Not on Standard. No mTLS to origins. Caching cannot be enabled on mTLS routes |
| Application Gateway | Strict mode (gateway validates) and passthrough mode (backend validates) | v2 SKUs only |
| API Management | Validates client certificates in policy | Certificate authority validation is not supported in the Consumption tier |
| App Service | Client certificate modes: required, optional, optional interactive user | The app code must validate the certificate. End-to-end TLS inside the platform is a separate setting |
| Azure Container Apps | Peer-to-peer TLS inside the environment | Off by default. It encrypts and authenticates. It does not authorize between apps |
| Azure Kubernetes Service (AKS) | Service mesh, for example the Istio-based add-on | You own mesh upgrades and policy |

- Terminate TLS as few times as the design allows, and re-encrypt to the backend. Plain HTTP behind a gateway is a finding for confidential data.
- Certificates for mTLS need lifecycle management. Store them in Key Vault and automate renewal.

## Encryption in use

Use confidential computing when the threat model includes the host, the hypervisor or the cloud operator, or when a regulator asks for it. It is not needed for most workloads.

| Option | What it protects | Code changes | Watch for |
| --- | --- | --- | --- |
| Confidential VMs (AMD SEV-SNP or Intel TDX) | Whole VM memory from the host | None | Feature limitations (check Azure Site Recovery, live migration and disk size limits for confidential disk encryption). OS disk keys can be platform-managed or customer-managed in Key Vault Premium or Managed HSM |
| Confidential containers on Azure Container Instances | A container group in an attested environment with an enforced execution policy | Packaging and policy generation | Windows containers are in preview |
| Confidential VM node pools on AKS | All pods on the node | None | Node-level, not pod-level isolation |
| Confidential containers on AKS | Per-pod isolation | Packaging | Still in preview, on VM sizes and an OS version with retirement dates. Not for production plans |
| Always Encrypted with secure enclaves | Column data from database administrators, with richer queries than plain Always Encrypted | Driver configuration and key setup | Virtualization-based security (VBS) enclaves have no attestation in Azure SQL Database. Intel SGX enclaves (DC-series) reach end of support on October 31, 2027 |
| Azure confidential ledger | Tamper-proof, append-only records in a trusted execution environment | Application writes to the ledger API | Use as the digest store for SQL ledger or for audit records. Managed Confidential Consortium Framework is deprecated |

**Decision:** for "protect from the cloud operator" on an existing application, confidential VMs are the lowest-effort answer. For "protect specific columns from our own database administrators", use Always Encrypted. Combine them only if both threats are in the model.

## Key management services compared

| | Key Vault Standard | Key Vault Premium | Key Vault Managed HSM | Azure Cloud HSM | Azure Payment HSM | Azure Dedicated HSM |
| --- | --- | --- | --- | --- | --- | --- |
| Tenancy | Multitenant | Multitenant | Single-tenant pool | Single-tenant cluster of three nodes | Single-tenant bare metal device | Single-tenant device |
| Federal Information Processing Standards (FIPS) level as documented | 140-2 Level 1 (software-protected keys) | 140-3 Level 3 for HSM-protected keys on the current HSM platform. Keys created on the older platform are 140-2 Level 2 | 140-3 Level 3 | 140-3 Level 3 | 140-2 Level 3, PCI HSM v3 | 140-2 Level 3 |
| Stores | Keys, secrets, certificates | Keys, secrets, certificates | Keys only | Keys and certificates | Payment keys | Keys |
| CMK for Azure PaaS services | Yes | Yes (recommended minimum) | Yes | No | No | No |
| Interfaces | Key Vault REST API and SDKs | Key Vault REST API and SDKs | Key Vault REST API. PKCS#11 only for TLS offload with F5 and NGINX | PKCS#11, OpenSSL, JCA/JCE, CNG/KSP | Thales payShield interfaces | Vendor client |
| Who administers the HSM | Microsoft | Microsoft | You control the security domain and roles. Microsoft operates and patches | You administer. Microsoft handles availability, patching and maintenance | You, entirely | You, entirely |
| Typical use | Secrets, certificates, software keys | CMK, signing keys that need HSM protection | Key sovereignty, single-tenant mandates, high-volume key operations | Lift-and-shift of HSM-dependent applications, Active Directory Certificate Services, code signing, SQL Server or Oracle TDE on VMs, TLS offload | Card payment processing: PIN, EMV, 3-D Secure | Existing customers only |
| Cost model | Per operation | Per operation plus a monthly charge per HSM-protected key | Fixed hourly rate per pool, always on, including while soft-deleted | Fixed hourly rate per cluster from provisioning | Fixed hourly rate per device | Retiring |
| High availability | Zone-redundant automatically where zones exist | Same as Standard | Three HSM partitions in the pool | Three nodes, automatic node replacement | You deploy two devices per region from separate stamps | Your design |
| DR | Automatic replication to the paired region. Microsoft-initiated failover to read-only | Same as Standard | Manual: restore backup with the security domain, or enable multi-region replication | Manual: customer-initiated backup and restore to a cluster in another region | You deploy devices in a second region | Your design |

> [!CHANGED]
> - **Azure Dedicated HSM is being retired.** Existing customers are supported until July 31, 2028 and no new customers are accepted. Azure Cloud HSM is generally available and is the named successor.
> - **FIPS levels moved.** Key Vault Premium, Managed HSM and Cloud HSM are now documented at FIPS 140-3 Level 3. Some service pages still quote the older levels, so cite the key management pages.
> - **Azure RBAC is the default access model for new vaults** from Key Vault API version 2026-02-01. Control plane API versions older than that retire on February 27, 2027.
> - A Payment HSM v2 is in preview with a different hardware vendor and a Microsoft-managed cluster model.

### Key Vault Standard

- **Best fit:** secrets, certificates and software-protected keys for applications.
- **Avoid when:** a requirement names HSM-protected keys.
- **Pros:** cheapest, no fixed cost, full PaaS integration, automatic zone redundancy and paired-region replication.
- **Cons and trade-offs:** multitenant service, software key protection.
- **Gotchas:** throttling limits are per vault. See Key Vault design below.
- **Cost model:** per operation.
- **Reliability:** see the reliability guide for Key Vault. Failover to the paired region is Microsoft-initiated and the vault is read-only afterwards.

### Key Vault Premium

- **Best fit:** customer-managed keys for PaaS services, and application keys that must be HSM-protected. Microsoft's recommended minimum for CMK.
- **Avoid when:** the requirement is single-tenant HSM or customer custody of the HSM security domain.
- **Pros:** HSM-protected keys with the same API, integration and availability model as Standard. No fixed cost.
- **Cons and trade-offs:** multitenant. HSM key operations have lower throttling limits than software keys.
- **Gotchas:** the tier is a property of the vault, but HSM protection is a property of each key. A Premium vault can still hold software keys. Check the key type.
- **Cost model:** per operation plus a monthly charge per HSM-protected key.

### Key Vault Managed HSM

- **Best fit:** key sovereignty and single-tenant mandates for CMK, high-throughput key operations, keyless TLS offload for F5 and NGINX, external key management.
- **Avoid when:** you need to store secrets or certificates (it stores keys only), or nobody will own the security domain.
- **Pros:** single-tenant, customer-controlled security domain, same Key Vault key API so PaaS services integrate the same way, private endpoints, local RBAC separated from the Azure control plane.
- **Cons and trade-offs:** fixed hourly cost whether used or not. DR is your responsibility. You still need a Key Vault for secrets and certificates.
- **Gotchas:** the **security domain** is an encrypted blob you download at activation, protected by a quorum of your RSA keys held offline. Without it and its quorum, disaster recovery is impossible and Microsoft cannot help. Control plane access does not grant data plane access: roles are assigned in the HSM's local RBAC. Soft-deleted pools are billed until purged. Purge protection is not on by default.
- **Cost model:** per pool per hour. Multi-region replication doubles it.
- **Reliability:** multi-region replication extends the pool to one additional region with both regions active, and raises the combined service level agreement (SLA) as documented. Not every region can be an extended region. Without it, recovery means creating a new HSM, restoring the security domain and the latest backup, and the HSM gets a new name and endpoint.

### Azure Cloud HSM

- **Best fit:** applications that talk to an HSM through PKCS#11, JCE or CNG/KSP: Active Directory Certificate Services, code signing, SQL Server or Oracle TDE on VMs, TLS offload, and migration from Dedicated HSM or on-premises HSMs.
- **Avoid when:** you want CMK for Azure PaaS services. Microsoft states it is not a fit for services that need customer-managed key integration and points to Managed HSM. It is also not a secret store.
- **Pros:** full native cryptographic interfaces, single-tenant, Microsoft handles hardware availability and patching.
- **Cons and trade-offs:** infrastructure-style service. You administer users and keys with HSM credentials, not Entra ID. Access is only from your virtual network through a private endpoint.
- **Gotchas:** a per-cluster limit on key handles. Cross-region DR is a manual backup and restore to a second cluster. Keys from Dedicated HSM cannot simply be migrated in every configuration.
- **Cost model:** hourly per cluster, starting at provisioning.

### Azure Payment HSM

- **Best fit:** payment workloads that need payShield commands and PCI PIN or PCI HSM scope.
- **Avoid when:** anything else. It is not a general-purpose HSM.
- **Gotchas:** you are responsible for high availability and DR. Production without a high-availability pair limits the support you can receive.
- **Cost model:** fixed hourly rate per device.

### Key Vault Premium, Managed HSM or Cloud HSM?

| Requirement | Choose |
| --- | --- |
| CMK for PaaS with HSM-protected keys, lowest operational load | Key Vault Premium |
| CMK for PaaS with single-tenant HSM, customer-held security domain, or key sovereignty | Managed HSM |
| CMK where the key must stay in an HSM outside Azure | Managed HSM with external key management |
| An application needs PKCS#11, JCE or CNG/KSP | Cloud HSM |
| Keyless TLS offload on F5 or NGINX only | Managed HSM (or Cloud HSM if other native interfaces are also needed) |
| Secrets and certificates | Key Vault (Standard or Premium), alongside any HSM |

The first question is whether an Azure service or your own application consumes the key. Azure services integrate with Key Vault and Managed HSM only. Applications with native HSM interfaces need Cloud HSM.

{{tree:key-management}}

## Key Vault design

### Vault boundaries

Microsoft's guidance: use one Key Vault per application, per region and per environment, and one per tenant in a multitenant solution.

- A vault is the unit of access control, throttling, network rules and blast radius. Sharing a vault shares all four.
- Five applications in two regions is ten vaults. That is expected.
- Keep keys used for CMK in a vault separate from application secrets, so that key administrators and application operators have different access.

### Access model

- **Use Azure RBAC**, not access policies. It is Microsoft's recommended model and the default for new vaults from API version 2026-02-01. Access policies remain supported but are legacy.
- With access policies, anyone with Contributor on the vault can grant themselves data access. RBAC closes this.
- Assign data plane roles narrowly: Key Vault Secrets User to an application identity for reading, Key Vault Crypto Service Encryption User to a service identity for CMK. Administrator roles go through Privileged Identity Management.
- RBAC can scope to an individual secret, key or certificate. Prefer separate vaults over many per-object assignments.

### Soft delete and purge protection

- Soft delete is on by default, cannot be disabled, and keeps deleted objects for 7 to 90 days (default 90). The retention period cannot be changed after the vault is created.
- **Purge protection is not on by default.** Enable it on every production vault. Once on, nobody, including Microsoft, can purge before the retention period ends or turn it off.
- Any vault holding a CMK must have both.
- Consequence: a deleted vault name stays reserved during retention. Plan names in infrastructure as code so that a destroyed and re-created environment does not collide.

### Rotation

- Configure a rotation policy on keys. Microsoft's guidance is to rotate encryption keys at least every two years.
- Reference keys without a version from services that support it, so that new versions are picked up automatically. Pick-up is not instant: it ranges from about an hour to a day depending on the service. Keep the old version enabled for at least 24 hours.
- For secrets, prefer removing the secret (managed identity). Otherwise rotate by keeping two valid credentials and switching between them.

### Network access

- Disable public network access and use private endpoints for production vaults. The firewall with selected networks is the fallback.
- The trusted services bypass lets specific Azure services reach a locked-down vault. Check each consuming service: App Service is trusted for certificate deployment but application Key Vault references need virtual network integration.
- Vault firewall rules apply to the data plane only. Control plane operations are governed by RBAC.
- Private endpoint and DNS design is in [Private connectivity to PaaS](#/private-connectivity).

### Throttling

Key Vault limits transactions per vault per region in a rolling 10-second window, with a subscription-wide limit of five times the per-vault limit. Limits for HSM keys are lower than for software keys and fall as key size grows. Current numbers are on the service limits page.

- Cache secrets in memory. Do not read Key Vault on every request.
- Handle the throttling response with exponential backoff.
- Do not use Key Vault as a configuration database. Use Azure App Configuration with Key Vault references for settings.
- High-volume cryptographic operations belong on Managed HSM, or use envelope encryption so that the vault only wraps a locally used data key.

### Consuming secrets from compute

| Platform | Mechanism | Rotation pick-up | Notes |
| --- | --- | --- | --- |
| App Service and Functions | Key Vault references in app settings | Versionless references refresh within 24 hours. Any configuration change forces a refetch | Uses system-assigned identity by default. A user-assigned identity must be selected explicitly. For a network-restricted vault, use virtual network integration |
| Azure Container Apps | Secrets that reference a Key Vault secret URI with a managed identity | Latest version retrieved within 30 minutes, and revisions that use it as an environment variable restart | |
| AKS | Secrets Store Container Storage Interface (CSI) Driver add-on with the Azure Key Vault provider | Autorotation is off by default. When enabled it polls every two minutes by default | Authenticate with workload identity. Files update in place. Environment variables need a pod restart. Syncing to Kubernetes secrets copies the value into the cluster |
| Any | SDK call with a managed identity | Your code | Cache and refresh. Most flexible |

### Certificates

- Key Vault can request and renew certificates automatically from integrated partner certificate authorities. Other authorities work but without automatic renewal.
- A Key Vault certificate also creates a key and a secret of the same name. Access to the secret exposes the private key if it is exportable.
- Prefer platform-managed certificates where the service offers them (for example on Front Door and App Service) and keep Key Vault for certificates you must control.
- Alert on expiry. Expired certificates are still one of the most common causes of avoidable outages.

## Secrets hygiene

- **Best secret is none.** Use managed identities and workload identity federation. See [Identity with Microsoft Entra](#/identity).
- No secrets in source code, pipeline variables, container images, app settings in plain text or infrastructure as code state. Enable push protection in the repository.
- One secret per consumer, so that rotation and revocation affect one component.
- Every secret has an owner, an expiry date and a tested rotation procedure.
- Log and alert on secret reads from unexpected identities or networks. Enable Defender for Key Vault.
- After a suspected leak, rotate first and investigate second.
- Disable local authentication on services that support it (storage shared keys, Cosmos DB keys, Service Bus and Event Hubs shared access keys, SQL authentication) so that no secret exists to leak.

## Database security features

For the Azure SQL family. Each feature addresses one threat. None replaces the others.

| Feature | Protects against | Does not protect against |
| --- | --- | --- |
| TDE | Theft of data files and backups. On by default for new databases, with a service-managed key or a CMK | Anyone who can query the database. Data is decrypted in memory |
| Always Encrypted | Database administrators and cloud operators reading sensitive columns. Keys stay with the client | Misuse by the authorized application. Limits query operations on encrypted columns unless secure enclaves are used |
| Dynamic data masking | Casual exposure of values to non-privileged users in query results | Privileged users, and determined users who can run inference queries. It is not encryption |
| Row-level security | Users or tenants reading rows that are not theirs | Side-channel inference through crafted queries. A policy administrator |
| Ledger | Undetected tampering, including by administrators. Tamper evidence with digests stored in immutable storage or confidential ledger | Disclosure. It is evidence, not prevention |
| Microsoft Entra-only authentication | Password-based SQL logins, including the server administrator login | Over-privileged Entra identities |
| Auditing | Lack of evidence. Writes to Storage, Log Analytics or Event Hubs | Nothing by itself. Someone must read it |

- Database-level CMK is available for Azure SQL Database, not for SQL Managed Instance, and needs a user-assigned managed identity.
- Equivalent controls elsewhere: Azure Database for PostgreSQL flexible server supports Entra-only authentication and CMK. Azure Cosmos DB supports disabling key-based authentication so that only Entra ID and data plane RBAC work.
- Choosing a database is covered in [Databases and data stores](#/data-stores).

## Storage security

### Authorization options

| Option | Use | Risk |
| --- | --- | --- |
| Microsoft Entra ID with RBAC (and attribute-based access control conditions) | Default for everything | Lowest. Identity-based, auditable, revocable |
| User delegation shared access signature (SAS) | Time-limited delegated access for a client that cannot use Entra ID | Signed with Entra credentials, so it is bounded by the delegating identity's permissions. The delegation key is valid for at most seven days |
| Service SAS or account SAS | Legacy integrations | Signed with the account key. Cannot be audited to a person. Revocation means rotating the key |
| Shared key (account key) | Avoid | Full access to the account. A leaked key is a full breach |
| Anonymous read | Public content only | Prohibited by default. Leave it that way |

- **Disable shared key access** on the storage account where possible. This also blocks service and account SAS. Shared key is still permitted by default on new accounts, so it has to be set. Check first for dependencies that need the key: some tools, older SDK usage, and portal access to file shares without RBAC.
- User delegation SAS is now documented for Blob, Data Lake, Queue, Table and Files. Some pages still describe it as blob-only, so check the SAS overview for the service you use.
- Keep SAS lifetimes short, scope them to one object or container, and require HTTPS.

### Immutability and recoverability

- **Immutable storage** gives write once, read many protection with time-based retention policies and legal holds. Version-level policies can be set at account, container or version scope. Container-level policies apply to the container only.
- A locked time-based policy cannot be removed or shortened, and locking is what regulatory standards require. Test with an unlocked policy first.
- Enable blob versioning and soft delete for blobs and containers on any account with data you would miss.
- Immutability for backups and vaults is covered in [Backup and recovery](#/backup-recovery). Storage tiers and redundancy are in [Storage](#/storage).

## Microsoft Purview

Purview is the data security, compliance and governance family. Its shape has changed.

| Capability | What it does | Status |
| --- | --- | --- |
| Information Protection and sensitivity labels | Classify and protect data. Labels drive encryption, marking and policy across Microsoft 365, Fabric and labeled Azure data assets | Current |
| Data Loss Prevention (DLP) | Detect and block sharing of sensitive data across apps, devices, Fabric and AI interactions | Current |
| Insider Risk Management | Detect risky user activity, including risky AI usage | Current |
| Data Security Posture Management (DSPM) | Unified posture view for data in traditional apps and in AI apps and agents | New unified version in preview. The previous DSPM and DSPM for AI are now labeled classic |
| Data Map and Unified Catalog (data governance) | Scan, catalog and govern the data estate | Being retired. See the callout |

> [!CHANGED]
> Microsoft is consolidating data governance into Microsoft Fabric. New Microsoft Purview data governance accounts can no longer be created, and Unified Catalog and the classic governance capabilities (formerly Azure Purview) remain in maintenance mode through November 12, 2027. Purview data security and compliance capabilities are not affected. Do not start a new catalog project on Purview data governance. See [Analytics platforms](#/analytics).

**For AI workloads:** Purview integrates with Microsoft Foundry to audit and classify prompts and responses and to apply data security policies. This works for calls made with a user-context Entra token, which is another reason to pass user identity through AI applications. See [AI workload architecture](#/ai-architecture).

## Data residency and sovereignty

### Residency

- Every Azure region belongs to a geography, which is the data residency boundary. Regional services keep customer data at rest in the geography of the region you deploy to.
- Non-regional services are either global or tied to a geography. List them for the workload (for example Microsoft Entra ID, Front Door, Traffic Manager, Azure DNS) and check where each stores and processes data.
- Residency is about where data rests. It does not by itself limit where data is processed or who can access it.
- Replication can cross regions. For geo-redundant storage, paired-region Key Vault replication and geo-replicated backups, confirm that the secondary region is in the same geography.

### AI model deployments

For Microsoft Foundry Models, data at rest stays in the Azure geography of the resource. Where inference is processed depends on the deployment type:

| Deployment type | Processing location |
| --- | --- |
| Global | Any Azure region |
| Data Zone | Within the Microsoft-defined data zone (United States, European Union, or Asia Pacific) |
| Regional (Standard and Regional Provisioned) | Within the geography of the resource |

Choose the deployment type from the residency requirement first and capacity second. Details are in [Models, deployment types and capacity](#/ai-models).

### EU Data Boundary

Microsoft has committed to store and process customer data and personal data for its core cloud services, including Azure, within the European Union and European Free Trade Association. Read the service-specific exceptions before relying on it for a regulated workload.

### Sovereign offerings

**Microsoft Sovereign Cloud** is the current name. It replaces Microsoft Cloud for Sovereignty and has three models:

| Model | What it is | Consider when |
| --- | --- | --- |
| Sovereign Public Cloud | Azure public regions with added sovereign controls: Data Guardian (operator access to EU systems monitored by EU-resident personnel), External Key Management and tamper-evident access logs. The Sovereign Landing Zone is its landing zone variant | You need public cloud scale and services with stronger operator access and key controls |
| Sovereign Private Cloud | Azure Local and related local offerings, including disconnected operations | Data or operations must stay on infrastructure you control, or run without a connection to the public cloud |
| National Partner Clouds | Partner-operated clouds for specific countries | A national scheme requires an in-country operator |

Separate national clouds also exist: Azure Government (United States, screened personnel, isolated datacenters) and Azure operated by 21Vianet in China. Feature availability differs in each, including for Entra features.

**In a review:** separate the three questions that "sovereignty" hides. Where is the data at rest (residency)? Who can access it, including the operator (access control, confidential computing, operator access controls)? Who holds the keys (CMK, Managed HSM, external keys)? Match each to a control instead of choosing a sovereign cloud by default.

## Data lifecycle and deletion

- Define retention per data class at design time: how long it must be kept, how long it may be kept, and how deletion is proven.
- Use storage lifecycle management rules to tier and expire blobs. Use database retention and purge jobs for records.
- Soft delete, versioning, backups and geo-replicas all keep copies. A deletion requirement must cover every copy, and its timeline is the longest retention among them.
- Crypto-shredding (deleting the CMK) is a valid deletion method only if purge protection retention is accounted for and all copies use that key.
- After a subscription is canceled, Microsoft retains data for a period before permanent deletion (30 to 90 days as documented). Do not treat canceling a subscription as data deletion, and do not treat it as a backup.
- Log retention is part of data lifecycle. Logs often contain personal data.

## Backup protection

Backups need the same protection as the data: encryption, access control separate from the workload, immutability and soft delete against ransomware and insider deletion, and multi-user authorization for destructive changes. See [Backup and recovery](#/backup-recovery).

## Common mistakes

- CMK everywhere "for security" with no requirement, no key DR plan and no runbook for key access failure.
- CMK vault without purge protection, or shared with application secrets.
- One Key Vault for all applications and environments.
- Access policies on new vaults, or Contributor on the vault treated as harmless.
- Reading Key Vault on every request, then hitting throttling under load.
- Managed HSM deployed with nobody assigned to hold the security domain quorum keys.
- Cloud HSM or Payment HSM proposed for PaaS customer-managed keys. They do not integrate.
- Dedicated HSM or Azure Disk Encryption in a new design.
- Private endpoints on storage with shared key access still enabled and keys in app settings.
- Long-lived account SAS tokens embedded in client applications.
- Minimum TLS version left unset, especially on older App Service apps and storage accounts created from templates.
- Dynamic data masking presented as protection for regulated data.
- TDE presented as protection against a database administrator.
- Residency assumed for a Global AI model deployment.
- A new data catalog planned on Purview Unified Catalog.
- Deletion requirements that ignore soft delete, backups and replicas.
- Geo-replicated database with CMK where the secondary cannot reach the key.

> [!REVIEW]
> Questions to ask when reviewing data protection in a design:
> - What is the classification of each data store, and who decided it?
> - Which requirement, by name, calls for customer-managed keys? What is the revocation procedure and who can invoke it?
> - If the key vault is unavailable or the key is disabled, what happens to each service, how fast, and how do you recover?
> - Where is the key in a regional failover? Has the secondary region's access to it been tested?
> - Do all CMK vaults have purge protection? Who holds the Managed HSM security domain?
> - Is the key consumer an Azure service or an application with a native HSM interface?
> - How many vaults are there, and what is the boundary of each?
> - Which secrets still exist, why can a managed identity not replace each, and how is each rotated?
> - Is local or key-based authentication disabled on storage and databases?
> - What is the minimum TLS version on every endpoint, and where is TLS terminated and re-established?
> - Which columns are sensitive, and what protects them from administrators and from the application's other users?
> - Where is data at rest, where is it processed (including AI inference), and which non-regional services touch it?
> - How is data deleted on request, across backups, replicas and logs?

## Sources

- [Well-Architected Framework: data classification](https://learn.microsoft.com/en-us/azure/well-architected/security/data-classification)
- [Well-Architected Framework: encryption](https://learn.microsoft.com/en-us/azure/well-architected/security/encryption)
- [Azure data encryption at rest](https://learn.microsoft.com/en-us/azure/security/fundamentals/encryption-atrest)
- [Data encryption models](https://learn.microsoft.com/en-us/azure/security/fundamentals/encryption-models)
- [Key management in Azure](https://learn.microsoft.com/en-us/azure/security/fundamentals/key-management)
- [How to choose the right key management solution](https://learn.microsoft.com/en-us/azure/security/fundamentals/key-management-choose)
- [Azure SQL transparent data encryption with customer-managed key](https://learn.microsoft.com/en-us/azure/azure-sql/database/transparent-data-encryption-byok-overview)
- [Customer-managed keys for Azure Storage encryption](https://learn.microsoft.com/en-us/azure/storage/common/customer-managed-keys-overview)
- [Enable infrastructure encryption for double encryption of data](https://learn.microsoft.com/en-us/azure/storage/common/infrastructure-encryption-enable)
- [Server-side encryption of Azure Disk Storage](https://learn.microsoft.com/en-us/azure/virtual-machines/disk-encryption)
- [Overview of managed disk encryption options (Azure Disk Encryption retirement)](https://learn.microsoft.com/en-us/azure/virtual-machines/disk-encryption-overview)
- [Data encryption in Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/security/security-data-encryption)
- [Configure customer-managed keys for Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/how-to-setup-customer-managed-keys)
- [Azure Resource Manager TLS support](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/tls-support)
- [Migrate to TLS 1.2 for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/common/transport-layer-security-configure-migrate-to-tls2)
- [App Service minimum TLS version and retirement](https://learn.microsoft.com/en-us/azure/app-service/tls-minimum-version)
- [Azure SQL connectivity settings (minimum TLS version)](https://learn.microsoft.com/en-us/azure/azure-sql/database/connectivity-settings)
- [Application Gateway TLS 1.0 and 1.1 retirement](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-tls-version-retirement)
- [End-to-end TLS with Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/end-to-end-tls)
- [Mutual TLS on Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/mutual-tls)
- [Mutual authentication with Application Gateway](https://learn.microsoft.com/en-us/azure/application-gateway/mutual-authentication-overview)
- [Event Hubs minimum TLS version](https://learn.microsoft.com/en-us/azure/event-hubs/transport-layer-security-enforce-minimum-version)
- [Azure Cosmos DB minimum TLS enforcement](https://learn.microsoft.com/en-us/azure/cosmos-db/self-serve-minimum-tls-enforcement)
- [Remove TLS 1.0 and 1.1 from use with Azure Cache for Redis](https://learn.microsoft.com/en-us/azure/azure-cache-for-redis/cache-remove-tls-10-11)
- [About Azure confidential VMs](https://learn.microsoft.com/en-us/azure/confidential-computing/confidential-vm-overview)
- [Confidential containers on Azure Container Instances](https://learn.microsoft.com/en-us/azure/container-instances/container-instances-confidential-overview)
- [Always Encrypted with secure enclaves](https://learn.microsoft.com/en-us/sql/relational-databases/security/encryption/always-encrypted-enclaves)
- [Azure confidential ledger overview](https://learn.microsoft.com/en-us/azure/confidential-ledger/overview)
- [About Azure Key Vault](https://learn.microsoft.com/en-us/azure/key-vault/general/overview)
- [About keys in Key Vault](https://learn.microsoft.com/en-us/azure/key-vault/keys/about-keys)
- [Secure your Azure Key Vault](https://learn.microsoft.com/en-us/azure/key-vault/general/secure-key-vault)
- [Azure RBAC versus access policies in Key Vault](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-access-policy)
- [Key Vault soft delete overview](https://learn.microsoft.com/en-us/azure/key-vault/general/soft-delete-overview)
- [Key Vault service limits](https://learn.microsoft.com/en-us/azure/key-vault/general/service-limits)
- [Key Vault throttling guidance](https://learn.microsoft.com/en-us/azure/key-vault/general/overview-throttling)
- [Reliability in Azure Key Vault](https://learn.microsoft.com/en-us/azure/reliability/reliability-key-vault)
- [Configure key auto-rotation in Key Vault](https://learn.microsoft.com/en-us/azure/key-vault/keys/how-to-configure-key-rotation)
- [About Key Vault certificates](https://learn.microsoft.com/en-us/azure/key-vault/certificates/about-certificates)
- [What is Key Vault Managed HSM?](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/overview)
- [Managed HSM security domain](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/security-domain)
- [Managed HSM multi-region replication](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/multi-region-replication)
- [Managed HSM disaster recovery](https://learn.microsoft.com/en-us/azure/key-vault/managed-hsm/disaster-recovery-guide)
- [What is Azure Cloud HSM?](https://learn.microsoft.com/en-us/azure/cloud-hsm/overview)
- [What is Azure Dedicated HSM? (retirement notice)](https://learn.microsoft.com/en-us/azure/dedicated-hsm/overview)
- [What is Azure Payment HSM?](https://learn.microsoft.com/en-us/azure/payment-hsm/overview)
- [Use Key Vault references in App Service and Azure Functions](https://learn.microsoft.com/en-us/azure/app-service/app-service-key-vault-references)
- [Manage secrets in Azure Container Apps](https://learn.microsoft.com/en-us/azure/container-apps/manage-secrets)
- [Secrets Store CSI Driver configuration options on AKS](https://learn.microsoft.com/en-us/azure/aks/csi-secrets-store-configuration-options)
- [Transparent data encryption for Azure SQL](https://learn.microsoft.com/en-us/azure/azure-sql/database/transparent-data-encryption-tde-overview)
- [Dynamic data masking](https://learn.microsoft.com/en-us/sql/relational-databases/security/dynamic-data-masking)
- [Ledger overview](https://learn.microsoft.com/en-us/sql/relational-databases/security/ledger/ledger-overview)
- [Microsoft Entra-only authentication with Azure SQL](https://learn.microsoft.com/en-us/azure/azure-sql/database/authentication-azure-ad-only-authentication)
- [Authorize access to data in Azure Storage](https://learn.microsoft.com/en-us/azure/storage/common/authorize-data-access)
- [Grant limited access with shared access signatures](https://learn.microsoft.com/en-us/azure/storage/common/storage-sas-overview)
- [Prevent Shared Key authorization for a storage account](https://learn.microsoft.com/en-us/azure/storage/common/shared-key-authorization-prevent)
- [Immutable storage for blob data](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview)
- [Learn about Microsoft Purview Unified Catalog (retirement notice)](https://learn.microsoft.com/en-us/purview/unified-catalog)
- [Learn about Data Security Posture Management](https://learn.microsoft.com/en-us/purview/data-security-posture-management-learn-about)
- [Microsoft Purview Information Protection](https://learn.microsoft.com/en-us/purview/information-protection)
- [Azure regions overview](https://learn.microsoft.com/en-us/azure/reliability/regions-overview)
- [Foundry Models deployment types](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/deployment-types)
- [What is the EU Data Boundary?](https://learn.microsoft.com/en-us/privacy/eudb/eu-data-boundary-learn)
- [Microsoft Sovereign Cloud](https://learn.microsoft.com/en-us/azure/azure-sovereign-clouds/microsoft-sovereign-cloud)
- [Cancel and delete your Azure subscription](https://learn.microsoft.com/en-us/azure/cost-management-billing/manage/cancel-azure-subscription)
