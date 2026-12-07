# Backup and recovery

How to choose the backup and recovery mechanism for each kind of data, and how to check that a design can recover from deletion, corruption and ransomware as well as from outages.

## Decide in this order

1. **Name the threats.** Accidental deletion, logical corruption, ransomware, zone loss, region loss, and compromise of the subscription or tenant need different controls. See the table in "What protects against what".
2. **Use the service's native backup first** for platform databases and storage. It is integrated, cheap and gives the best recovery point objective (RPO).
3. **Add a vaulted, isolated copy** when you need protection from a compromised administrator, long-term retention or a copy outside the resource's own lifecycle.
4. **Harden the backup**: soft delete, immutability and a separate authorization boundary.
5. **Decide retention** from recovery needs and compliance obligations, not defaults.
6. **Test restores** and record how long they take. Restore time is part of the recovery time objective (RTO).

## Backup, replication and high availability are different things

| Mechanism | What it gives you | What it cannot do |
| --- | --- | --- |
| High availability (zone redundancy, replicas) | Survives instance and zone failures with little or no interruption | Recover anything deleted or corrupted. The fault is applied to every replica |
| Replication (geo-replication, failover groups, geo-redundant storage) | A current copy in another region for fast failover | Go back in time. Microsoft: "Replication synchronizes all changes among multiple replicas and doesn't maintain old copies of data" |
| Backup (point-in-time restore, vaulted backups, snapshots) | Older copies you can restore, kept for a defined period | Fast recovery. Microsoft notes backups typically support an RTO and RPO measured in hours |

Replication copies corruption, bad deployments and malicious deletions to the secondary within seconds. Backup is the only defense against logical errors. A design that has geo-replication and no restorable history is exposed to the most common cause of data loss, which is people and code, not datacenter failures.

The reverse also holds. Backup alone is not disaster recovery (DR) for anything with a short RTO. See [Disaster recovery strategies](#/dr-strategies).

## What protects against what

| Mechanism | Accidental delete | Logical corruption | Ransomware or malicious admin | Zone outage | Region outage | Subscription or tenant compromise |
| --- | --- | --- | --- | --- | --- | --- |
| Zone redundancy | No | No | No | Yes | No | No |
| Geo-replication, failover groups | No | No | No | Yes | Yes | No |
| Geo-redundant storage (GRS) | No | No | No | Yes, with the geo-zone-redundant option | Yes, after failover | No |
| Resource lock on the resource | Resource deletion only | No | No, an owner can remove it | No | No | No |
| Soft delete (blobs, containers, shares, key vault) | Yes, within retention | Overwrites only where supported | Partly. An attacker with rights can purge unless protected | No | No | No |
| Blob versioning and point-in-time restore | Yes | Yes | Partly. Same account, same administrators | No | No | No |
| Immutable storage (write once, read many, or WORM) on the data | Yes | Yes | Yes, if the policy is locked | No | No | Data cannot be altered, but access may be lost |
| Database point-in-time restore | Yes | Yes, to a point before the damage | Partly. Deleting the server can delete its backups | Depends on backup storage redundancy | Geo-restore, if backups are geo-redundant | No |
| Database long-term retention | Yes | Yes | Better: survives server deletion in Azure SQL, and can be made immutable | Depends on redundancy | Yes, if geo-redundant | No |
| Azure Backup snapshot or operational tier | Yes | Yes | Weak. Snapshots live in your subscription and can be deleted | No | No | No |
| Azure Backup vault tier | Yes | Yes | Yes, with soft delete, immutability and multi-user authorization | Yes, with a zone-redundant or geo-redundant vault | Yes, with a geo-redundant vault and cross-region restore | Partly. Vaulted data sits in a Microsoft-managed tenant, but the vault is controlled from yours |
| Vault with Resource Guard in another tenant, or cross-tenant restore | Yes | Yes | Yes | As above | As above | Yes, for the protected operations |
| Azure Site Recovery | No | Limited. Recovery points are kept for at most 15 days | No | Yes, zone to zone | Yes | No |
| Infrastructure as code and pipelines | Rebuilds configuration, not data | No | Rebuilds a clean environment | Not applicable | Rebuilds in another region | Rebuilds in a new subscription if code is held elsewhere |

Use the table by row and by column. A workload needs at least one "Yes" in every column that the business cares about.

## Azure Backup

Azure Backup is the platform backup service. It stores recovery points in a vault, or as snapshots in your subscription, according to a policy.

### Two vault types

The vault type is decided by the data source, not by preference.

| Vault | Data sources |
| --- | --- |
| Recovery Services vault | Azure virtual machines (VMs), SQL Server in Azure VMs, SAP HANA in Azure VMs, SAP ASE in Azure VMs, Azure Files, on-premises files and system state through the Microsoft Azure Recovery Services (MARS) agent, and workloads through Microsoft Azure Backup Server or Data Protection Manager |
| Backup vault | Managed disks, Azure Blobs, Azure Data Lake Storage, Azure Kubernetes Service (AKS), Azure Database for PostgreSQL, Azure Cosmos DB, Elastic SAN volumes |

Most estates need both. Limits to know: up to 500 vaults of each type per subscription, and a vault and its data source must be in the same region.

### What it protects today

| Data source | Tiers | Notes a reviewer should know |
| --- | --- | --- |
| Azure virtual machines | Snapshot (instant restore), vault-standard, archive | Standard policy: daily. Enhanced policy: every 4, 6, 8, 12 or 24 hours, required for Ultra Disk and Premium SSD v2. Only the last backup of the day goes to the vault with hourly schedules. Cross-region restore from the vault tier only |
| Managed disks | Operational (snapshots) only | No vault copy and no cross-region restore. Good for frequent, cheap, crash-consistent disk snapshots. Not a ransomware control alone |
| SQL Server in Azure VMs | Vault (streaming), snapshot, archive | Log backups give a 15-minute RPO. Database-aware, with point-in-time restore |
| SAP HANA and SAP ASE in Azure VMs | Vault (streaming), HANA instance snapshot | Log backups every 15 minutes |
| Azure Files | Snapshot, vault-standard | Snapshot backups stay in the storage account. Vaulted backup copies data out, with size and file-count limits, and restores the full share |
| Azure Blobs | Operational (continuous, in-account), vaulted | Operational is point-in-time restore managed by policy, restoring to the source account only. Vaulted is daily or weekly, kept up to 10 years, restoring to a different account |
| Azure Data Lake Storage | Vaulted only | Selected regions. Restore to another account in the same region |
| AKS | Operational, vault | Backs up cluster resources and persistent volumes on Azure Disk and Azure Files (SMB) Container Storage Interface (CSI) drivers. Other volume types are skipped. Minimum RPO four hours in the operational tier, one recovery point a day to the vault. Vault tier supports cross-region restore to the paired region |
| Azure Database for PostgreSQL flexible server | Vault | Long-term retention up to 10 years. The generally available version is logical-dump based with weekly backups and a size limit. A snapshot-based version is in preview |
| Azure Cosmos DB | Vault | Account-level, weekly full plus daily incremental, up to 10 years. Requires continuous backup mode on the account |
| Elastic SAN volumes | Operational only | Snapshots, no vaulted copy |
| Azure Database for MySQL flexible server | Vault (preview) | Paused. Microsoft says not to configure new backups. Use native backup and your own exports |

> [!WARNING]
> "Operational" and "snapshot" tiers keep the recovery points in your own subscription, next to the data. They are fast and cheap, and they share the fate of the subscription: soft delete and immutability on the vault do not cover operational backups of blobs, files and disks. For ransomware and administrator-compromise scenarios, only the vault tier counts.

### Vault redundancy and cross-region restore

| Option | Protects backups against | Constraint |
| --- | --- | --- |
| Locally redundant (LRS) | Hardware failure | Lost with the datacenter or region |
| Zone-redundant (ZRS) | Zone failure | Microsoft recommends this as the minimum. Archive tier is not supported on ZRS vaults |
| Geo-redundant (GRS) | Region failure | Default. Replicates to the paired region only, so not available in nonpaired regions |
| GRS with cross-region restore | Region failure, with restore at any time | Paired region only. Cannot be turned off once enabled. Billed at read-access geo-redundant rates |

Facts to check in a design:

- **Redundancy is locked early.** A Recovery Services vault's redundancy cannot be changed after the first item is protected. A Backup vault's is fixed at creation.
- **Without cross-region restore, the secondary copy is unusable** until Microsoft declares an outage in the primary region. With it, you can restore in the paired region whenever you choose, which also makes DR drills possible.
- **Published RPO for the secondary region:** for Azure VM backups, "the secondary region RPO can be up to 36 hours in the worst case", because replication can take up to 12 hours on top of a 24-hour primary RPO.
- **Cross-region restore covers** Azure VMs, SQL Server and SAP HANA in VMs, Azure Files (vaulted), PostgreSQL and AKS (vault tier). Not managed disk backup. Snapshots are never replicated.
- **Cross-zonal restore** for virtual machines works from zone-redundant or cross-region-restore-enabled vaults, from vault-tier recovery points.
- **No backups run while the primary region is down**, so the RPO grows with the outage.

### Security features

| Feature | What it does | Reviewer notes |
| --- | --- | --- |
| Soft delete | Deleted backup data and vaults are retained and recoverable for 14 to 180 days | Now secure by default: it cannot be disabled on either vault type in public regions. 14 days are free, longer retention is charged |
| Immutable vault | Blocks operations that would shorten retention or delete recovery points | States are disabled, enabled, and enabled and locked. Locking is irreversible. Until locked, an administrator can turn it off. Does not apply to operational backups |
| WORM storage for immutable vaults | Stores recovery points on write-once storage | Generally available for Backup vaults in public regions for a subset of workloads, and for Recovery Services vaults in a list of regions. Elsewhere the lock is enforced by the service |
| Multi-user authorization (MUA) | Critical operations on a vault need access to a separate Resource Guard resource | The Resource Guard can live in a different subscription or a different tenant, which Microsoft calls maximum isolation. The backup administrator must not hold Contributor on it. Use just-in-time elevation |
| Private endpoints | Backup traffic from workloads in VMs and agents stays on private addresses | Not needed for Azure VM backup, which does not use the VM's network |
| Customer-managed keys | Vault encryption with your key | For a Recovery Services vault it must be set before any item is protected and cannot be reversed. Losing the key loses the backups |
| Cross-subscription backup and restore | Protect a VM into a vault in another subscription of the same tenant, or restore into a separate recovery subscription | Useful for separating the backup estate from workload owners |
| Cross-tenant restore (preview) | Restore vaulted recovery points into a different tenant | The vault mapping must exist before the incident |
| Threat detection (preview) | Flags suspicious recovery points for Azure VM backups using Microsoft Defender for Cloud signals | Alert-driven. It does not scan the vault contents for malware |

Microsoft describes vaulted data as stored in a Microsoft-managed subscription and tenant, logically isolated from yours. That isolation protects the data. It does not protect the vault's settings from someone with rights in your tenant, which is what immutability and MUA are for.

### Virtual machine backup specifics

- **Consistency:** application-consistent on Windows through the Volume Shadow Copy Service. File-system-consistent on Linux unless you supply pre and post scripts. An agentless crash-consistent option exists.
- **Instant restore:** snapshots are kept locally for 1 to 5 days (Standard policy) or 1 to 30 days (Enhanced), and restores from them are fast. Transfer to the vault can take hours at peak times, so the vault copy lags.
- **Enhanced policy** is needed for multiple backups a day, Ultra Disk and Premium SSD v2, and is the default choice for Trusted Launch VMs. A VM cannot be moved back from Enhanced to Standard.
- **Not covered:** shared disks. Uniform scale sets are not supported. Databases inside a VM need the workload-aware backup (SQL Server, SAP HANA) or the database's own tooling to get log-level RPO and consistent restores.
- **Limits:** up to 1,000 VMs per vault and 100 VMs per policy.
- **Archive tier:** for monthly and yearly recovery points that meet age and remaining-retention conditions. It has an early-deletion period.

### Cost drivers

- A protected-instance fee per backed-up item for most vaulted workloads, sized on the data actually protected. Disk backup, Elastic SAN backup and operational blob backup have no protected-instance fee.
- Backup storage consumed, priced by vault redundancy. Cross-region restore costs more than plain geo-redundancy.
- Snapshot storage in your own subscription for instant restore and operational tiers, on top of vault storage.
- Retention length and daily churn. These dominate at scale.
- Soft-delete retention beyond 14 days, archive early deletion, and for some workloads restore or transaction fees.
- Azure Backup does not charge for data transfer in or out.

See [Cost levers by service](#/cost-by-service) for optimization options.

## Azure Site Recovery

Azure Site Recovery replicates whole virtual machines to another location and orchestrates failover. It is a DR tool, not a backup tool: it keeps short-lived recovery points and has no long retention.

### Scenarios

| Scenario | Notes |
| --- | --- |
| Azure to Azure, region to region | Any two regions worldwide, not only pairs. Cross-subscription within the same tenant |
| Azure to Azure, zone to zone | Within one region, in a supported list of regions. Can reuse the same virtual network |
| On-premises VMware and physical servers to Azure | Modernized architecture with the replication appliance. The classic experience retired in March 2026 |
| On-premises Hyper-V to Azure | Replication as often as every 30 seconds |
| Azure Local to Azure | Hyper-V workloads on Azure Local clusters |

### How it works and what Microsoft publishes

- A mobility extension on each VM sends disk writes to a cache storage account in the source location, then to replica managed disks in the target. Target VMs are created only at failover.
- **Recovery points:** crash-consistent every five minutes, not configurable. Application-consistent snapshots are off by default and can be set as often as hourly. Retention is at most 15 days.
- **RTO:** Microsoft states an RTO service-level agreement (SLA) of one hour, measured from when failover is triggered to when the VM is running, excluding your scripts and manual actions. It adds that failover normally takes minutes. Credits apply only if the target region has capacity.
- **RPO:** no SLA. It depends on churn and network.
- **Failover is never automatic.** A person or your automation starts it.
- **Multi-VM consistency groups** replicate up to 16 VMs together, at a CPU cost.

### Recovery plans and test failover

- A recovery plan orders failover into up to seven groups, holds up to 100 protected instances, and can run Azure Automation runbooks and pause for manual steps. Use it to bring up domain controllers and databases before application tiers.
- Test failover creates the VMs in an isolated network without affecting replication or production. Use a test network that mirrors production addressing.
- Microsoft recommends running a test failover for each application every quarter.
- After a real failover, VMs are unprotected until you commit and reprotect, which usually takes hours. Failback is another failover.

### Limits and what it does not cover

- **Virtual machines and physical servers only.** It does not replicate platform services such as App Service, Azure SQL, storage accounts or AKS. A mixed estate needs Site Recovery for the VMs and each platform service's own feature for the rest, coordinated by your runbook.
- **Churn limits.** Normal churn supports up to 54 MB/s per VM. High Churn raises that for eligible configurations and is required for Premium SSD v2 and Ultra Disk.
- **Not supported:** ephemeral operating system disks, confidential VMs, dedicated hosts, Arm64 VMs. Temporary disks are not replicated. Trusted Launch and shared disks are supported with restrictions. Scale sets in Flexible orchestration are supported for availability, not for scaling.
- **Not replicated:** VM extensions and role assignments on the VM.
- **Capacity** in the target is best effort unless you attach a capacity reservation group.
- **Vault placement:** put the Recovery Services vault in the target region. If the vault's region is down, you cannot fail over.
- **Zone to zone** is easier to network but, as Microsoft notes, may not meet resilience requirements for a region-wide disaster.

**Cost model:** a per-instance charge (the first 31 days are free), plus replica disk storage, cache storage transactions, data transfer, optional capacity reservation, and compute only when failed over or testing.

> [!TIP]
> Site Recovery and Azure Backup are complementary for VMs. Site Recovery gives a low RPO and fast failover but only days of history. Backup gives long history and isolation but a slow restore. Business-critical VMs normally need both.

## Built-in database backup

Platform databases back themselves up. Check what is on by default, what must be configured and what happens to backups when the server is deleted.

### Azure SQL Database and SQL Managed Instance

| Capability | Facts |
| --- | --- |
| Automated backups | Full weekly, differential every 12 or 24 hours, transaction log about every 10 minutes |
| Point-in-time restore (PITR) | 7 days by default, configurable from 1 to 35 days (Basic tier 1 to 7). Restores to a new database |
| Long-term retention (LTR) | Full backups kept up to 10 years by policy |
| Backup storage redundancy | Locally, zone, geo or geo-zone redundant. Geo-redundant is the default. Hyperscale can set it only at creation |
| Geo-restore | Restore to any region from geo-redundant backups. Not available if backup storage is local or zone redundant |
| Deleted database | Restorable on the same server within the retention period |
| Deleted server | PITR backups are lost. LTR backups survive |
| Immutability | LTR time-based immutability is generally available on SQL Database. Legal hold is preview. On Managed Instance LTR immutability is preview |

Published recovery figures for geo-restore: SQL Managed Instance documents an RTO of 12 hours and RPO of 1 hour. SQL Database describes it as minutes to hours depending on database size.

Reviewer checks: is PITR retention long enough to notice corruption? Is LTR configured for compliance and for protection against server deletion? Does changing backup redundancy to save cost silently remove geo-restore? Hyperscale geo-restore is a size-of-data operation and cannot meet a short RTO.

### Azure Cosmos DB

| Mode | How it works | Restore |
| --- | --- | --- |
| Periodic (default) | Full backup every 4 hours by default, with the latest two kept by default. Geo-redundant backup storage by default | By support request, into a new account. Microsoft says to contact support within 8 hours |
| Continuous | Point-in-time restore within 7, 30 or 35 days depending on tier. The 7-day tier has no backup storage charge | Self-service, to a new or existing account, in the same region |
| Vaulted (Azure Backup) | Weekly full and daily incremental to a Backup vault, up to 10 years, with immutability | Through Azure Backup. Requires continuous mode |

Choose continuous mode for anything that matters. Periodic mode's support-ticket restore and two retained copies do not meet most RTO or RPO targets. Switching to continuous cannot be reversed. Continuous backups are stored locally or zone-redundantly in each region, so region protection comes from multi-region replication, not from the backup.

### Azure Database for PostgreSQL and MySQL flexible server

| | PostgreSQL | MySQL |
| --- | --- | --- |
| Automated backup | Daily snapshots plus write-ahead logs | Snapshots (every 24, 12 or 6 hours) plus transaction logs every five minutes |
| PITR retention | 7 days default, up to 35 | 7 days default, 1 to 35 |
| Geo-redundant backup | Paired region, set only at server creation | Paired region. For zone-redundant high-availability servers, only at creation |
| Geo-restore | RPO up to one hour. No point-in-time selection | RPO in most cases under one hour |
| Long-term retention | Azure Backup, up to 10 years | Azure Backup preview is paused. Use dumps |
| Deleted server | Recoverable for a limited time | Recoverable within five days |

Both restore to a new server, so the application must be repointed. Neither allows geo-redundant backup to be added later to a server created without it, so this is a creation-time decision to check in the template.

### Databases in virtual machines

A VM-level backup of a database server is crash-consistent or application-consistent at the snapshot time only. For log-level recovery use the workload backup in Azure Backup (SQL Server, SAP HANA, SAP ASE) or the database's native tooling writing to protected storage. Check that the two do not conflict over the log chain.

## Storage data protection

Storage accounts have their own layered protection. Microsoft's baseline recommendation is a resource lock on the account, container soft delete and blob soft delete, with Azure Backup added when you need protection from account deletion or ransomware.

| Feature | Protects against | Key facts |
| --- | --- | --- |
| Resource lock | Deleting the storage account | Does not protect containers or blobs |
| Container soft delete | Deleting a container | 1 to 365 days |
| Blob soft delete | Deleting or overwriting a blob | 1 to 365 days. Microsoft recommends at least seven. Does not cover metadata changes |
| Versioning | Overwrite and delete, by keeping prior versions | Not available with hierarchical namespace. Manage version count with lifecycle rules |
| Point-in-time restore | Deletion and corruption of block blobs across a container or account | Standard general-purpose v2 accounts, hot and cool tiers. Not with hierarchical namespace. Does not restore deleted containers. Its restore window must be at least one day shorter than blob soft delete retention |
| Immutable storage, version-level | Any modification or deletion, including by administrators | Time-based retention or legal hold. Needs versioning. A locked policy cannot be shortened or removed. Microsoft's protection table also lists it against account and container deletion, with conditions |
| Immutable storage, container-level | Same, at container scope | Works with hierarchical namespace |
| Object replication | Loss of the source account or region | Asynchronous copy to another account. It replicates new versions, so it is a copy and not a history. Not with hierarchical namespace |
| Vaulted backup | Account deletion, container deletion, ransomware | An isolated copy in a Backup vault |
| Deleted account recovery | Deleting the account | Possible within 14 days under conditions |

Points to check:

- **Redundancy is not protection.** Microsoft: "Redundancy protects against hardware failure, not against data-modifying operations."
- **Data Lake Storage is weaker.** Accounts with hierarchical namespace have no versioning or point-in-time restore. Soft delete covers deletes but not overwrites. Use vaulted backup, snapshots or a copy pipeline.
- **Retention alignment.** Point-in-time restore retention must be shorter than soft delete retention. A container soft-delete window longer than the blob window can restore a container with blobs missing.
- **Unlocked immutability policies are for testing.** Only a locked policy is a compliance or ransomware control. Maximum retention is 400 years, so set it with care: it cannot be reduced.
- **Azure Files** has share snapshots, share soft delete and Azure Backup. Premium shares have no geo-redundancy, so backup or replication to another region must be designed.
- **Managed disks** rely on snapshots, Azure Backup and Site Recovery.

See [Storage](#/storage) and [Data protection and key management](#/data-protection) for the wider design.

## Ransomware resilience

Assume the attacker has administrator rights in the environment. The design question is what they still cannot do.

### Design principles

- **Isolation.** Keep at least one copy outside the blast radius of the workload's identities: a vault tier, not just snapshots, and where the risk justifies it a Resource Guard or recovery target in another subscription or tenant. Microsoft's guidance cites the 3-2-1 rule: three copies, two storage types, one offsite or cold copy.
- **Immutability.** Lock the immutable vault for critical workloads, and use locked WORM policies on storage that holds records. Unlocked means reversible by an attacker.
- **A separate identity boundary.** Backup administrators should not be workload administrators. Protect destructive vault operations with MUA, use privileged identity management for just-in-time access, and require strong authentication. No standing access to the Resource Guard.
- **Protect the keys.** If backups use customer-managed keys, the key vault needs purge protection and its own recovery plan. A deleted key is a deleted backup.
- **Retention longer than dwell time.** Attackers often wait. If the oldest recovery point is seven days old and the compromise began three weeks ago, every copy is suspect.
- **Recover identity first.** Microsoft's ransomware guidance prioritizes identity systems. Domain controllers, Microsoft Entra configuration and the pipeline credentials come before applications.
- **Restore into a clean, isolated environment** and scan before reconnecting. An infected recovery point does not alter earlier ones, so step back until you find a clean one.
- **Recovery testing.** Practice a recover-from-zero exercise: a new subscription, no existing infrastructure, backups and code only.

### Microsoft's security levels for vaults

Azure Backup rates vault security. The top level needs irreversible immutability or soft delete plus MUA. Use that as the target for Tier 0 and Tier 1 data and report the level per vault.

### Azure Business Continuity Center, now Resiliency

> [!CHANGED]
> Azure Business Continuity Center has become "Resiliency" in Azure. Microsoft describes Resiliency as extending the capabilities previously in Azure Business Continuity Center, with three areas: infrastructure resiliency, data resiliency (Azure Backup and Azure Site Recovery) and cyber recovery. Portal and documentation now use the Resiliency name.

Use it as the single view across subscriptions and regions for protection coverage, security posture of vaults, and backup and replication jobs. In a review, ask for its report of unprotected resources and vault security levels instead of trusting a diagram.

Microsoft Entra ID has its own backup: Microsoft Entra Backup and Recovery takes daily backups of directory objects such as users, groups, applications and Conditional Access policies. It does not recover hard-deleted objects. See [Identity with Microsoft Entra](#/identity).

## Retention and compliance

- **Separate operational retention from compliance retention.** Operational retention answers "how far back might we need to restore to fix a mistake", usually days to weeks. Compliance retention answers "what must we keep, for how long, unaltered", usually years. They use different features and different budgets.
- **Long-term options:** SQL long-term retention (10 years), Azure Backup vaulted backups for blobs, PostgreSQL and Cosmos DB (10 years), VM archive tier, immutable blob storage for records.
- **Immutability for records** needs locked policies. Legal hold covers open-ended cases.
- **Residency.** Geo-redundant backups leave the region for its pair. Check that the pair is in an allowed geography, and note that a few pairs cross geographies.
- **Deletion obligations.** Long retention conflicts with erasure requests. Decide how personal data in backups is handled, and avoid immutability periods longer than you are permitted to hold the data.
- **Backups of secrets and configuration.** Key Vault backups restore only within the same subscription and geography. Keep infrastructure code, pipeline definitions and DNS zones somewhere that survives the loss of the subscription.

## Restore testing

A backup that has not been restored is unproven. Test on a schedule tied to criticality (see [workload criticality](#/tree/workload-criticality)) and after any significant change.

| Test | What to measure |
| --- | --- |
| Item-level restore (file, table, blob) | Can operators find and restore the right point? How long does it take? |
| Full restore to an isolated environment | Total time against RTO, data currency against RPO, application start-up and integrity checks |
| Cross-region restore | Time, capacity in the target region, and dependencies such as keys and networks |
| Restore with the primary's identities unavailable | Whether the recovery team can act with break-glass accounts |
| Database point-in-time restore plus application repoint | End-to-end time, including connection changes |
| Recover from zero | Whether code, backups and documentation are enough to rebuild |

Record the measured restore time per data set and compare it with the RTO. Large restores are bound by throughput, so the time grows with data size. A restore that took two hours at launch can take a day three years later.

## Common mistakes

- Treating geo-redundant storage or a failover group as the backup.
- Relying on snapshot or operational tiers alone for ransomware protection.
- Immutability enabled but not locked, or soft delete relied on while administrators can purge.
- Backup administrators who are also subscription owners, with no MUA.
- Default seven-day PITR on a system where corruption is found monthly.
- Choosing local or zone-redundant backup storage to save cost and losing geo-restore without noticing.
- Geo-redundant backup not selected at creation on PostgreSQL, MySQL or Hyperscale.
- Cosmos DB left on periodic backup.
- VM-level backup used for a database that needs log-level recovery.
- No backup for data in AKS persistent volumes, or assuming GitOps restores data.
- Vault redundancy chosen without checking whether the region has a pair.
- Restores never timed.

> [!REVIEW]
> Questions to ask about backup and recovery in a design:
>
> - For each data store, what protects against deletion, corruption and ransomware, as distinct from outages?
> - What is the backup interval and the retention, and do they meet the RPO and the time it takes to detect a problem?
> - Where do the backups live: same subscription as the data, a vault, another region, another tenant?
> - Which copies can a workload administrator or a compromised pipeline identity delete?
> - Is soft delete on, is immutability locked, and is MUA configured with the Resource Guard outside the administrators' control?
> - What happens to the backups if the server, the storage account, the resource group or the key is deleted?
> - Which settings were fixed at creation (vault redundancy, geo-redundant backup, backup mode) and are they right?
> - Is the region paired? If not, how do backups survive a region loss?
> - How long does a full restore take at current data size, and when was it last tested?
> - In what order is the estate restored after a ransomware event, and where is the clean environment?
> - What are the compliance retention and deletion obligations, and which feature meets each?

## Decision tree

{{tree:backup-strategy}}

Related: [DR strategy tree](#/tree/dr-strategy), [storage tier and redundancy tree](#/tree/storage-tier-redundancy).

## Sources

- [What is the Azure Backup service?](https://learn.microsoft.com/en-us/azure/backup/backup-overview)
- [Support matrix for Azure Backup](https://learn.microsoft.com/en-us/azure/backup/backup-support-matrix)
- [Backup vaults overview](https://learn.microsoft.com/en-us/azure/backup/backup-vault-overview)
- [Create and configure Recovery Services vaults](https://learn.microsoft.com/en-us/azure/backup/backup-create-recovery-services-vault)
- [Reliability in Azure Backup](https://learn.microsoft.com/en-us/azure/reliability/reliability-backup)
- [Secure by default with soft delete for Azure Backup](https://learn.microsoft.com/en-us/azure/backup/secure-by-default)
- [Immutable vault for Azure Backup](https://learn.microsoft.com/en-us/azure/backup/backup-azure-immutable-vault-concept)
- [Multi-user authorization using Resource Guard](https://learn.microsoft.com/en-us/azure/backup/multi-user-authorization-concept)
- [Overview of security and cyber recovery in Azure Backup](https://learn.microsoft.com/en-us/azure/backup/security-overview)
- [An overview of Azure VM backup](https://learn.microsoft.com/en-us/azure/backup/backup-azure-vms-introduction)
- [Back up an Azure VM using Enhanced policy](https://learn.microsoft.com/en-us/azure/backup/backup-azure-vms-enhanced-policy)
- [What is Azure Kubernetes Service (AKS) backup?](https://learn.microsoft.com/en-us/azure/backup/azure-kubernetes-service-backup-overview)
- [Overview of Azure Blob backup](https://learn.microsoft.com/en-us/azure/backup/blob-backup-overview)
- [About Azure Files backup](https://learn.microsoft.com/en-us/azure/backup/azure-file-share-backup-overview)
- [Overview of Azure Disk Backup](https://learn.microsoft.com/en-us/azure/backup/disk-backup-overview)
- [Back up SQL Server databases to Azure](https://learn.microsoft.com/en-us/azure/backup/backup-azure-sql-database)
- [About Azure Database for PostgreSQL flexible server backup](https://learn.microsoft.com/en-us/azure/backup/backup-azure-database-postgresql-flex-overview)
- [About Azure Cosmos DB backup](https://learn.microsoft.com/en-us/azure/backup/backup-azure-cosmos-db-overview)
- [Cross-tenant restore overview](https://learn.microsoft.com/en-us/azure/backup/cross-tenant-restore-overview)
- [Protect backups from ransomware: FAQ](https://learn.microsoft.com/en-us/azure/backup/protect-backups-from-ransomware-faq)
- [Backup and restore plan to protect against ransomware](https://learn.microsoft.com/en-us/azure/security/fundamentals/backup-plan-to-protect-against-ransomware)
- [What is Resiliency?](https://learn.microsoft.com/en-us/azure/resiliency/resiliency-overview)
- [About Site Recovery](https://learn.microsoft.com/en-us/azure/site-recovery/site-recovery-overview)
- [Azure-to-Azure disaster recovery architecture](https://learn.microsoft.com/en-us/azure/site-recovery/azure-to-azure-architecture)
- [Support matrix for Azure VM disaster recovery between Azure regions](https://learn.microsoft.com/en-us/azure/site-recovery/azure-to-azure-support-matrix)
- [Common questions: Azure-to-Azure disaster recovery](https://learn.microsoft.com/en-us/azure/site-recovery/azure-to-azure-common-questions)
- [About recovery plans](https://learn.microsoft.com/en-us/azure/site-recovery/recovery-plan-overview)
- [Reliability in Azure Site Recovery](https://learn.microsoft.com/en-us/azure/reliability/reliability-site-recovery)
- [Automatic, geo-redundant backups: Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/automated-backups-overview)
- [Long-term retention: Azure SQL Database and Azure SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/database/long-term-retention-overview)
- [Restore a database from a backup in Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/recovery-using-backups)
- [Cloud business continuity and disaster recovery: Azure SQL Managed Instance](https://learn.microsoft.com/en-us/azure/azure-sql/managed-instance/business-continuity-high-availability-disaster-recover-hadr-overview)
- [Continuous backup with point-in-time restore in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/continuous-backup-restore-introduction)
- [Periodic backup and restore in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/periodic-backup-restore-introduction)
- [Backup and restore in Azure Database for PostgreSQL](https://learn.microsoft.com/en-us/azure/postgresql/backup-restore/concepts-backup-restore)
- [Backup and restore in Azure Database for MySQL](https://learn.microsoft.com/en-us/azure/mysql/flexible-server/concepts-backup-restore)
- [Data protection overview: Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/data-protection-overview)
- [Point-in-time restore for block blobs](https://learn.microsoft.com/en-us/azure/storage/blobs/point-in-time-restore-overview)
- [Store business-critical blob data with immutable storage](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview)
- [Object replication for block blobs](https://learn.microsoft.com/en-us/azure/storage/blobs/object-replication-overview)
- [Redundancy, replication, and backup](https://learn.microsoft.com/en-us/azure/reliability/concept-redundancy-replication-backup)
- [Microsoft Entra Backup and Recovery overview](https://learn.microsoft.com/en-us/entra/backup/overview)
