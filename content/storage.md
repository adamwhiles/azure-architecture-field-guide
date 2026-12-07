# Storage

This page helps you choose between Azure's object, file and block storage services, pick an access tier and redundancy option, and spot the cost and recovery traps in a proposed storage design. It covers Blob Storage, Azure Files, Azure NetApp Files, managed disks, Elastic SAN, Container Storage and Managed Lustre.

## The decision in one minute

1. **Who reads the data, over what protocol?** REST or SDK means Blob Storage. Server Message Block (SMB) or Network File System (NFS) means a file service. A block device for one VM means a managed disk.
2. **How fast and how shared?** Latency, IOPS, throughput and whether many clients mount the same data separate the tiers inside each family.
3. **What must it survive?** A disk, a zone, a region. This sets redundancy, and redundancy is fixed or hard to change on several services.
4. **How long is it kept and how often read?** This sets the access tier and most of the bill.

Use [Choose a storage service](#/tree/storage-selection) for steps 1 and 2 and [Choose a blob access tier and redundancy](#/tree/storage-tier-redundancy) for steps 3 and 4.

> [!CHANGED]
> Since 2023:
> - **General-purpose v1 and legacy Blob Storage accounts** were retired in October 2026 and are being migrated automatically to general-purpose v2. Classic storage accounts retired August 31, 2024.
> - **Cold tier** was added between cool and archive. **Smart tier** (automatic tiering) is generally available on zone-redundant accounts. A **Turbo tier (preview)** adds SSD-backed blobs inside a general-purpose account.
> - **Azure Data Lake Storage** dropped "Gen2" from its name in the storage documentation.
> - **Azure Files** renamed its tiers to SSD and HDD media tiers and introduced the **provisioned v2** billing model, which Microsoft recommends for all new deployments. NFS shares can now be created as top-level resources without a storage account.
> - **Unmanaged disks** retired March 31, 2026. **Azure Disk Encryption** retires September 15, 2028. **Standard HDD OS disks** retire September 8, 2028.
> - **Azure HPC Cache** and **Avere vFXT** retired September 30, 2025. Use Azure Managed Lustre or Azure NetApp Files.
> - **Azure Container Storage** version 2 supports local NVMe and Elastic SAN, and dropped Azure Disks as a backing store.
> - **Azure Data Box** has next-generation 120 TB and 525 TB devices. Data Box Heavy is retired.

## At a glance

| Service | Type and protocol | Best fit | Performance model | Redundancy | Pricing model | Key limits to check |
| --- | --- | --- | --- | --- | --- | --- |
| Blob Storage (standard) | Object. REST, SDK | Application data, backups, media, archives | Scales with account limits | LRS, ZRS, GRS, GZRS, read-access variants | Capacity by tier plus transactions, retrieval, replication | Tier minimum durations. Archive is offline |
| Blob Storage (premium block blob) | Object on SSD | Small objects, high transaction rates, consistent low latency | SSD-backed | LRS, ZRS only | Higher capacity price, lower transaction price | No access tiers. No geo-redundancy |
| Azure Data Lake Storage | Object with hierarchical namespace. REST, ABFS driver, NFS 3.0, SFTP | Analytics lakes, directory semantics, POSIX access control lists | As Blob | As Blob | As Blob, with operations billed per 4 MiB on the lake endpoint | Feature gaps against flat namespace. One-way upgrade |
| Azure Files SSD | File. SMB or NFS 4.1 | Latency-sensitive shares, profile containers, application shares | Provisioned storage, IOPS and throughput | LRS, ZRS | Provisioned v2 | SMB and NFS not on the same share |
| Azure Files HDD | File. SMB | General file shares, lift-and-shift file servers | Provisioned v2, or pay-as-you-go by tier | LRS, ZRS, GRS, GZRS | Provisioned v2 or capacity plus transactions | No read access to the secondary region |
| Azure NetApp Files | File. NFSv3, NFSv4.1, SMB, dual protocol | SAP HANA, Oracle, electronic design automation, large enterprise shares | Service level per capacity pool | Built-in local HA, cross-zone and cross-region replication | Provisioned capacity pool by service level | Delegated subnet. Capacity pool minimum |
| Managed disks | Block, one VM (or shared disk for clusters) | VM OS and data disks | By disk type and size, or set independently | LRS. ZRS on Premium SSD and Standard SSD | Provisioned size, plus IOPS and throughput on some types | VM size caps. Zone pinning |
| Elastic SAN | Block. iSCSI | Many workloads sharing one pool of capacity and performance | Provisioned at SAN level, shared across volumes | LRS or ZRS | Base and capacity units | No encryption in transit on iSCSI. Volume IOPS cap |
| Azure Container Storage | Kubernetes volume orchestration | Stateful pods on local NVMe or Elastic SAN | From the backing store | From the backing store | Backing store cost | Linux node pools. No shared (ReadWriteMany) volumes |
| Azure Managed Lustre | Parallel file system | High-performance computing (HPC) and AI training | Throughput per TiB by SKU | LRS, single zone | Provisioned capacity by SKU | Not a durable system of record. DR through Blob |

LRS is locally redundant storage, ZRS zone-redundant, GRS geo-redundant and GZRS geo-zone-redundant. RA-GRS and RA-GZRS add read access to the secondary region.

{{tree:storage-selection}}

## Azure Blob Storage

Object storage for unstructured data. A standard general-purpose v2 account is the default for almost everything. Account type cannot be changed after creation.

| Account type | Supports | Redundancy | Use |
| --- | --- | --- | --- |
| Standard general-purpose v2 | Blob (including Data Lake Storage), Files, Queue, Table | All options | Default |
| Premium block blobs | Block and append blobs on SSD | LRS, ZRS | High transaction rates, small objects, low latency |
| Premium file shares | Azure Files SSD | LRS, ZRS | SSD file shares on the storage account model |
| Premium page blobs | Page blobs | LRS, ZRS | Specialized. Rare in new designs |

- **Best fit:** Application content, logs, backups, media, data lake files, static websites, anything accessed through an API.
- **Avoid when:** Applications need file locking and SMB semantics (Azure Files), or a block device (disks). Avoid mounting blob as a file system for transactional workloads.
- **Pros:** Effectively unlimited scale, the widest redundancy choice, tiering from SSD to offline archive, immutability, versioning, lifecycle rules, event integration.
- **Cons and trade-offs:** Whole-object writes. Listing and metadata queries are limited. Cooler tiers trade lower capacity cost for higher access cost and minimum durations.
- **Gotchas:** Archive is not available on ZRS, GZRS or RA-GZRS accounts. Smart tier is only available on those same zone-redundant accounts. An unplanned customer-managed failover converts the account to LRS in the new primary region. Several features exclude each other: see the data protection table.
- **Cost model:** Capacity per GB by tier, operations by type, per-GB retrieval on cool, cold and archive, early deletion, geo-replication data transfer, plus passive charges for a few features. Details in the cost section below.
- **Reliability:** Durability is at least 11 nines for LRS, 12 nines for ZRS and 16 nines for the geo options. Availability SLA is lower on cool, cold and archive than on hot. See [Service resiliency matrix](#/service-resiliency-matrix).

### Access tiers

| Tier | Online | Minimum duration before early deletion charge | Read latency | Use |
| --- | --- | --- | --- | --- |
| Hot | Yes | None | Milliseconds | Active data |
| Cool | Yes | 30 days | Milliseconds | Infrequent access, short-term backup |
| Cold | Yes | 90 days | Milliseconds | Rarely accessed but must be instantly available |
| Archive | No | 180 days | Hours. Rehydrate first | Long-term retention, compliance |
| Smart | Yes | None | Milliseconds | Unknown or changing access patterns |

Capacity cost falls and access cost rises as the tier gets cooler. Tiering applies to block blobs. The account default tier can be hot, cool, cold or smart, never archive.

**Archive rehydration.** Standard priority can take up to 15 hours for objects under 10 GB. High priority can finish in under an hour for objects under 10 GB, at a higher price and with a per-account hourly limit. Copying an archived blob to an online tier avoids the early deletion charge on the source. Your RTO for archived data is the rehydration time, so archive is for data you can wait for.

**Smart tier.** Set the account default access tier to smart. Objects start in hot, move to cool after 30 days without access, to cold after a further 60 days, and back to hot when accessed. It never uses archive. Objects under 128 KiB stay in hot. You pay the underlying tier's capacity rate and a monthly monitoring charge per object over 128 KiB, with no tier transition, early deletion or retrieval charges. It needs a standard general-purpose v2 account with ZRS, GZRS or RA-GZRS. Blobs with an explicitly set tier are not managed, and a blob moved to an explicit tier cannot return to smart tier.

**Lifecycle management.** Rules move or delete current versions, previous versions and snapshots based on creation time, last modified time or last access time (which needs access tracking enabled). A rule can also move a blob from cool back to hot on access. Policies are free, the tier change operations are billed, and a new or changed policy can take up to 24 hours to take effect. Lifecycle rules cannot rehydrate from archive.

> [!TIP]
> Use smart tier when you cannot predict access and the account is zone-redundant. Use lifecycle rules when the aging pattern is known, when you need archive, or when the account is LRS or GRS. Do not combine them on the same objects: lifecycle management does not tier smart-tier objects.

### Redundancy

| Option | Copies | Survives | Notes |
| --- | --- | --- | --- |
| LRS | Three, one datacenter | Disk and rack failure | Cheapest. Lost with the datacenter |
| ZRS | Three or more zones, synchronous | Zone failure | Default for production data in zone regions |
| GRS, RA-GRS | LRS in primary, asynchronous copy to LRS in the paired region | Regional outage | Secondary is not readable without RA |
| GZRS, RA-GZRS | ZRS in primary, asynchronous copy to LRS in the paired region | Zone failure with no failover, and regional outage | Highest durability and cost |

- Geo-replication is asynchronous. Microsoft states the RPO is typically under 15 minutes with no guarantee. Check the Last Sync Time property to know what a failover would lose.
- **Geo priority replication** adds an SLA that Last Sync Time for block blob data lags 15 minutes or less for 99.0 percent of the billing month, for a per-GB charge and subject to throughput conditions.
- **Failover types.** Customer-managed planned failover (RPO zero, account stays geo-redundant), customer-managed unplanned failover (typically completes within 60 minutes, data after Last Sync Time is lost, account becomes LRS), and Microsoft-managed failover, which Microsoft tells you not to rely on.
- Failover and geo-redundancy have exclusions: premium block blob accounts, accounts in an object replication policy, NFS 3.0 with GRS. Planned failover is not supported with change feed, object replication or point-in-time restore.

> [!WARNING]
> RA-GRS gives a readable secondary, not an automatic failover. The application must be written to read from the secondary endpoint, and writes stay down until someone starts a failover.

### Data protection

| Feature | What it protects against | Notes |
| --- | --- | --- |
| Resource lock | Account deletion | Does not protect data inside |
| Container and blob soft delete | Accidental delete and overwrite | Microsoft's baseline: enable both, at least seven days |
| Versioning | Overwrites | Not available with hierarchical namespace |
| Point-in-time restore | Bulk corruption or deletion of block blobs | Needs soft delete, change feed and versioning. Not with hierarchical namespace |
| Immutability (time-based retention, legal hold) | Tampering and deletion, including by administrators | Container-level works with hierarchical namespace. Version-level does not. Not with NFS 3.0 or SFTP |
| Azure Backup for blobs | Loss of the account or region | Operational backup is local. Vaulted backup copies to a Backup vault |
| Object replication | Loss of access to a copy. Low-latency reads elsewhere | Asynchronous, block blobs, needs versioning and change feed. Not a failover mechanism. Not with hierarchical namespace |

See [Backup and recovery](#/backup-recovery) for how these combine into a recovery design.

### Hierarchical namespace, NFS and SFTP

Enabling hierarchical namespace turns a general-purpose v2 or premium block blob account into Azure Data Lake Storage. Directory rename and delete become single atomic operations and you get POSIX-style access control lists as well as Azure role-based access control (RBAC). Analytics engines expect it.

It costs features. Versioning, snapshots, version-level immutability, point-in-time restore and object replication are not available. Upgrading an existing account is one-way. Decide per account: lake accounts get hierarchical namespace, application blob accounts usually do not.

- **NFS 3.0** needs hierarchical namespace and traffic from a virtual network. It cannot use Microsoft Entra authorization or access control lists. It suits large, sequential, read-heavy workloads, not transactional databases or in-place editing.
- **SFTP** needs hierarchical namespace and has an hourly charge while enabled. It uses local users, or Microsoft Entra identities with short-lived SSH certificates.

## Azure Files

Managed file shares in a storage account, or for NFS as a top-level file share resource.

- **Best fit:** Replacing Windows file servers, shared application configuration and content, user profile containers for virtual desktops, lift-and-shift applications that expect a file path, persistent volumes for containers that need shared access.
- **Avoid when:** You need sub-millisecond latency, NFSv3, dual-protocol access, or volumes beyond the share limits. That is Azure NetApp Files. Avoid when the consumer is an application you control that could use blob APIs for less.
- **Pros:** No infrastructure. SMB 3.1.1 with identity-based access. Snapshots, soft delete and Azure Backup including vaulted backup. HDD shares support geo-redundancy. Azure File Sync caches shares on Windows Servers on-premises.
- **Cons and trade-offs:** One protocol per share. NFS shares have no identity-based authentication, no access control lists, no Azure File Sync and no geo-redundancy. SSD shares are LRS or ZRS only.
- **Gotchas:** Only one identity source per storage account. Geo-redundant HDD shares have no read access to the secondary. On the pay-as-you-go model, transaction-heavy workloads on the cool tier cost more than expected. NFS clients must connect through a private endpoint or service endpoint.
- **Cost model:** Provisioned v2 bills separately provisioned storage, IOPS and throughput, on SSD and HDD. Provisioned v1 (SSD only) ties IOPS and throughput to provisioned size. Pay-as-you-go (HDD only) bills used capacity plus transactions in the transaction optimized, hot or cool tier. Microsoft recommends provisioned v2 for all new deployments.
- **Reliability:** ZRS for zone resilience. GRS or GZRS on HDD SMB shares for regional durability, with account failover. Azure File Sync is not a backup.

| | SSD (premium) | HDD (standard) |
| --- | --- | --- |
| Protocols | SMB, NFS 4.1 | SMB. NFS in preview |
| Billing models | Provisioned v2, provisioned v1 | Provisioned v2, pay-as-you-go |
| Maximum share size (provisioned v2) | 256 TiB | 256 TiB |
| Redundancy | LRS, ZRS | LRS, ZRS, GRS, GZRS |
| SMB Multichannel | Yes | No |
| Use | Latency-sensitive and IO-intensive | General purpose, capacity-led |

**Identity-based access for SMB.** Three sources: on-premises Active Directory Domain Services, Microsoft Entra Domain Services, or Microsoft Entra Kerberos for hybrid and cloud-only identities. Entra Kerberos removes the need for line of sight to a domain controller from the client. Check the client OS support matrix before relying on it. Avoid mounting with the storage account key: it is a shared secret with full control. See [Identity with Microsoft Entra](#/identity).

**Azure File Sync.** Syncs Windows Server file shares with an Azure file share and can tier cold files to the cloud. Use it to keep a local cache at branch sites or to migrate file servers gradually. It works with NTFS volumes on Windows Server and with storage-account file shares.

## Azure NetApp Files

A first-party file service on NetApp hardware and software, deployed into a delegated subnet in your virtual network.

- **Best fit:** SAP HANA and Oracle on NFS, electronic design automation, HPC home and scratch directories, large virtual desktop estates, any workload needing NFSv3, dual-protocol access, sub-millisecond latency or very large volumes.
- **Avoid when:** A standard SMB share meets the need. Azure Files is simpler and has no capacity pool minimum.
- **Pros:** NFSv3, NFSv4.1, SMB and dual protocol. Snapshots, backup, cross-zone and cross-region replication, which can be combined. Cool access tiers cold blocks to lower-cost storage on all service levels. Application volume groups place SAP HANA and Oracle volumes correctly in one operation.
- **Cons and trade-offs:** You provision capacity pools and pay for provisioned capacity. A delegated subnet is required. More to learn than Azure Files.
- **Gotchas:** Cross-zone and cross-region replication are asynchronous, on a schedule down to every 10 minutes: this is your RPO floor. Volumes are zonal when you use availability zone volume placement, not zone-redundant. New and modified volumes must use Standard network features. An S3-compatible object REST API can expose file data to object clients.
- **Cost model:** Provisioned capacity pool, priced by service level, plus backup, replication and cool access charges.
- **Reliability:** Built-in local high availability. Zone resilience and regional DR come from replication you configure and fail over.

| Service level | Throughput per provisioned TiB | Use |
| --- | --- | --- |
| Standard | Up to 16 MiB/s | Capacity-led shares, backups |
| Premium | Up to 64 MiB/s | Most enterprise applications |
| Ultra | Up to 128 MiB/s | Latency-critical and throughput-heavy workloads |
| Flexible | Throughput set independently of capacity, on manual quality of service pools | Workloads whose throughput and capacity do not scale together |

## Azure managed disks

Block storage attached to VMs.

| Disk type | Maximum IOPS | Maximum throughput | OS disk | Use |
| --- | --- | --- | --- | --- |
| Ultra Disk | 400,000 | 10,000 MB/s | No | Extreme IO, top-tier databases |
| Premium SSD v2 | 80,000 | 2,000 MB/s | No | Default for production data disks |
| Premium SSD | 20,000 | 900 MB/s | Yes | OS disks, workloads that need host caching or ZRS |
| Standard SSD | 6,000 | 750 MB/s | Yes | Light production, dev/test |
| Standard HDD | 2,000 (3,000 with performance plus) | 500 MB/s | Retiring as OS disk | Backup targets, infrequent access |

- **Best fit:** Any VM. Premium SSD for OS disks, Premium SSD v2 for data disks, Ultra Disk only where Premium SSD v2 limits are exceeded.
- **Avoid when:** Many VMs need to share the same data (use a file service), or many workloads would each over-provision their own disks (consider Elastic SAN).
- **Pros:** Premium SSD v2 lets you set size, IOPS and throughput independently, includes a baseline of 3,000 IOPS and 125 MB/s at no extra charge, and lets you change performance up to four times in 24 hours. Snapshots, Azure Backup and Azure Site Recovery support cover all current types.
- **Cons and trade-offs:** A disk is LRS or ZRS, never geo-redundant. Regional DR comes from Azure Site Recovery, backups or application replication.
- **Gotchas:** The VM size has its own IOPS and throughput cap: a fast disk on a small VM is throttled. Premium SSD v2 and Ultra Disk cannot be OS disks and do not support host caching. In most zone regions Premium SSD v2 attaches only to zonal VMs. ZRS disks exist only for Premium SSD and Standard SSD. Performance plus can only be enabled at disk creation. Azure Disk Encryption retires September 15, 2028: use encryption at host.
- **Cost model:** Premium SSD, Standard SSD and Standard HDD bill by provisioned size tier. Premium SSD v2 and Ultra Disk bill capacity, IOPS and throughput separately. Snapshots bill for used capacity.
- **Reliability:** The best single-VM SLA requires Premium SSD OS disks and Premium SSD, Premium SSD v2 or Ultra data disks. A ZRS disk survives a zone failure but the VM does not move by itself.

**Bursting.** Premium SSD and Standard SSD only. Credit-based bursting is automatic on smaller disks. On-demand bursting is an opt-in, billed option for Premium SSD larger than 512 GiB. Do not size a steady workload on burst credits.

**Shared disks.** Ultra Disk, Premium SSD v2, Premium SSD and Standard SSD can attach to several VMs for clustered applications such as SQL Server failover cluster instances. They need a cluster manager. They are not a general shared file system.

**Ephemeral OS disks.** OS disk on local VM storage for stateless workloads. Stop-deallocate is not supported, so they fit scale sets and node pools that are reimaged, not pets.

## Azure Elastic SAN

A storage area network as a service. You provision capacity and performance at the SAN level and carve iSCSI volumes from it, grouped into volume groups that carry network and encryption settings.

- **Best fit:** Consolidating many block workloads with different peak times, Azure VMware Solution datastores, large numbers of volumes for Azure Kubernetes Service (AKS), migrating an on-premises SAN.
- **Avoid when:** A handful of VMs each need predictable dedicated performance. Managed disks are simpler.
- **Pros:** Performance is shared across volumes, so you buy for aggregate peak and not for the sum of peaks. LRS or ZRS. Capacity-only units for cheap growth. Snapshots and Azure Backup support.
- **Cons and trade-offs:** iSCSI client configuration and multipath on every consumer. Network throughput of the VM becomes the limit.
- **Gotchas:** iSCSI traffic is not encrypted in transit: keep it on private endpoints or service endpoints inside trusted networks. Snapshots are deleted with the volume. ZRS has lower scale limits than LRS. An Elastic SAN Next Generation offering is in preview.
- **Cost model:** Base units (capacity with performance) and capacity-only units, by redundancy.
- **Reliability:** ZRS for zone resilience. No geo-redundancy: replicate at the application or use backup.

## Azure Container Storage

A storage orchestration layer for Kubernetes that provisions persistent volumes from local NVMe disks or Elastic SAN. Version 2 is current.

- **Best fit:** Stateful workloads on AKS that need very low latency on local NVMe (databases that replicate themselves, AI and analytics scratch), or fast-attaching Elastic SAN volumes at scale.
- **Avoid when:** A standard persistent disk per pod is enough (Azure Disk CSI driver), or pods need shared ReadWriteMany volumes (Azure Files or Blob CSI drivers).
- **Pros:** Backing stores the standard CSI drivers do not offer. Kubernetes-native management.
- **Cons and trade-offs:** Local NVMe is ephemeral. Data is lost when the node is deallocated or replaced, so the application must replicate.
- **Gotchas:** Version 2 does not support Azure Disks as a backing store. Linux node pools only. See [Containers: AKS, Container Apps and more](#/containers).
- **Cost model:** You pay for the backing storage and the nodes.
- **Reliability:** Inherited from the backing store and the application's own replication.

## Azure Managed Lustre

A managed Lustre parallel file system for HPC and AI training.

- **Best fit:** Many compute nodes reading and writing the same large dataset at high throughput: simulation, genomics, model training.
- **Avoid when:** The workload is general file sharing, needs SMB, or needs durable multi-zone storage.
- **Pros:** Throughput scales with provisioned capacity by SKU. Blob integration imports a namespace from a container and exports results back, including continuous auto-import and auto-export. A CSI driver for AKS.
- **Cons and trade-offs:** Provisioned and billed while it exists. Deployed into one availability zone on LRS storage.
- **Gotchas:** Treat it as a high-speed working area. Keep the durable copy in Blob Storage and rebuild the file system from it for DR. Auto-export does not sync deletes. Needs its own subnet sizing and cannot share a subnet with Azure NetApp Files.
- **Cost model:** Provisioned capacity priced by throughput SKU.
- **Reliability:** Single zone, single region. Recovery is through Blob.

## Queue and Table storage

Both live in a general-purpose v2 account. **Queue storage** is a simple queue with messages up to 64 KB and few broker features: compare it with Service Bus in [Messaging and eventing](#/messaging). **Table storage** is a low-cost key-attribute store with entities up to 1 MB: compare it with Cosmos DB in [Databases and data stores](#/data-stores).

## Data movement

| Tool | Use | Notes |
| --- | --- | --- |
| AzCopy | Scripted copy to, from and between storage accounts | Microsoft Entra ID or shared access signature. Microsoft steers larger migrations to Storage Mover |
| Azure Storage Mover | Managed migration of SMB and NFS shares and of other clouds' object storage to Blob or Azure Files | Agent-based or agentless. Some sources are in preview |
| Azure Data Box | Offline transfer when the network is too slow | Next-generation 120 TB and 525 TB devices. Data Box Disk for smaller sets |
| Azure Storage Actions | Serverless bulk operations on blobs across accounts by condition | For example tiering, tagging and deletion at scale. Not for general-purpose v1 or legacy accounts |
| Azure File Sync | Ongoing sync between Windows Servers and Azure file shares | Also a migration path for file servers |
| Object replication | Ongoing asynchronous copy of block blobs between accounts | Not available with hierarchical namespace |

Rule of thumb for online or offline: compute the transfer time from your usable bandwidth and the data size. If it is weeks, order a Data Box.

## Security basics

- **Authorize with Microsoft Entra ID and managed identities.** Microsoft's stated position is that this is more secure and easier than Shared Key. Assign data-plane roles, not just management roles.
- **Disable Shared Key access** on accounts where every client can use Entra ID. Shared Key is permitted by default. Disabling it also blocks service and account shared access signatures (SAS). User delegation SAS still works.
- **Use user delegation SAS** when a SAS is unavoidable. It is signed with Entra credentials and its key is valid for at most seven days. Keep expiry short and scope narrow.
- **Private endpoints** are per sub-resource. A Data Lake Storage account needs one for blob and one for dfs. Then disable public network access. See [Private connectivity to PaaS](#/private-connectivity).
- **Network security perimeter** is generally available for storage accounts and groups PaaS resources behind one boundary, with gaps for Azure Files, NFS and SFTP.
- **Anonymous blob access** is prohibited by default. Keep it that way and publish through a content delivery network or Front Door instead.
- **Encryption at rest** is always on with Microsoft-managed keys. Customer-managed keys in Key Vault or Managed HSM and infrastructure (double) encryption are options. Infrastructure encryption must be chosen at account creation. See [Data protection and key management](#/data-protection).
- **Minimum TLS version** should be 1.2.

## Cost model details

| Charge | Applies to | Trap |
| --- | --- | --- |
| Capacity | All tiers | Soft-deleted data, versions and snapshots all bill as capacity |
| Write, read, list and other operations | All tiers | Price rises as the tier gets cooler. Each uploaded block is a write. On the Data Lake endpoint operations are counted per 4 MiB |
| Data retrieval per GB | Cool, cold, archive | Restores and analytics scans over cool data |
| Early deletion | Cool 30 days, cold 90 days, archive 180 days | Lifecycle rules that move data again too soon. Short-lived backups in cool |
| Rehydration | Archive | High priority costs more |
| Geo-replication data transfer | GRS and GZRS variants | Rises with write churn, not with stored size |
| Passive feature charges | SFTP, encryption scopes, blob index tags, blob access points | Bill whether used or not |
| Change feed, inventory, tiering operations | When enabled | Small objects multiply per-object charges |

**Redundancy multipliers.** LRS is the baseline. ZRS costs more per GB. GRS costs more again because data is stored in two regions and replication transfer is billed. GZRS is the highest. Read-access variants add a further premium. Check the pricing page for your region: the ratios differ by tier.

**Small objects.** Per-object charges (monitoring in smart tier, transactions for tier changes, minimum durations) can exceed the storage saving for millions of small blobs. Pack small files before tiering them.

**Premium block blob** has a higher capacity price and lower transaction prices. Microsoft's guide: workloads above roughly 35 to 40 transactions per second per terabyte are candidates.

**Reserved capacity** for Blob Storage is sold in 100 TiB and 1 PiB units for one or three years. See [Cost levers by service](#/cost-by-service).

{{tree:storage-tier-redundancy}}

## Azure Files or Azure NetApp Files?

| | Azure Files | Azure NetApp Files |
| --- | --- | --- |
| Protocols | SMB or NFS 4.1, one per share | NFSv3, NFSv4.1, SMB, dual protocol |
| Latency (Microsoft comparison) | About 2 to 3 ms for small IO on SSD | Under 1 ms for random IO |
| Largest share or volume | 256 TiB | 100 TiB regular, far larger with large volumes |
| Geo-redundancy | HDD: GRS and GZRS built in | Cross-region replication you configure |
| Identity | AD DS, Entra Domain Services, Entra Kerberos for SMB | AD DS, Entra Domain Services, LDAP for NFS |
| Smallest deployment | A share | A capacity pool with a minimum size |
| Networking | Private endpoint | Delegated subnet |

Choose **Azure Files** by default for SMB shares, profile containers and general Linux NFS 4.1 shares. Choose **Azure NetApp Files** when a named requirement forces it: NFSv3, dual protocol, sub-millisecond latency, application-consistent snapshots for SAP HANA or Oracle, very large volumes, or an application certified only on it.

## Blob Storage or Azure Files?

Choose **Blob** when the consumer is code you control or an analytics engine. It is cheaper per GB, has more tiers and more redundancy options, and scales further. Choose **Azure Files** when the consumer needs a mounted path with file locking, SMB permissions or an unmodified application. Mounting Blob through NFS 3.0 or a FUSE driver gives a path, not file-system semantics: acceptable for sequential reads of large files, wrong for databases and shared editing.

## Premium SSD v2 or Ultra Disk?

Choose **Premium SSD v2** unless you exceed its per-disk limits of 80,000 IOPS and 2,000 MB/s or need the lowest and most consistent latency Azure offers. It is cheaper for the same performance at most sizes, and performance can be changed while attached. Choose **Ultra Disk** for the top tier of transaction-heavy databases. Both are data disks only, both lack host caching and ZRS, and both restrict which VM sizes and zones can attach them. Before either, check that the VM size can use the performance you are buying.

## ZRS or GZRS?

**ZRS** keeps data available through a zone failure with no action and no data loss. It does nothing for a regional outage or for accidental deletion. **GZRS** adds an asynchronous copy in the paired region, with an RPO that is typically under 15 minutes but not guaranteed, and a failover you must start.

Choose ZRS when the application's regional DR does not depend on this account: the data is reproducible, or the application replicates it itself. Choose GZRS, usually RA-GZRS, when the account holds unique data that must survive the region. Note the couplings: archive tier needs LRS or GRS, smart tier needs ZRS or GZRS, and premium accounts cannot be geo-redundant.

> [!TRADEOFF]
> Geo-redundant storage gives durability in a second region. It does not give you a working application there. If compute, identity and networking are not ready in the paired region, GZRS only shortens the restore step.

## Common mistakes

- **LRS for production data in a region with zones.** Usually an inherited default.
- **Assuming GRS means automatic failover.** Failover is a customer action, the RPO is not guaranteed, and the account comes back as LRS.
- **Archive tier with an RTO in minutes.** Rehydration takes hours.
- **Cool or cold tier for data deleted within the minimum duration.** Early deletion charges remove the saving.
- **Lifecycle rules on last modified time for data that is still read.** Use last access time tracking, or smart tier.
- **Hierarchical namespace enabled on an application account** that later needs versioning, point-in-time restore or object replication.
- **Shared Key and long-lived account SAS tokens** in application settings.
- **One private endpoint for a Data Lake Storage account.** It needs both blob and dfs.
- **Premium disk on a VM size that cannot deliver its IOPS.**
- **Sizing on burst performance.**
- **Azure NetApp Files for a small SMB share**, or Azure Files for an SAP HANA volume.
- **Managed Lustre or local NVMe treated as durable storage.**
- **Soft delete and versioning enabled with no lifecycle rule** to clean up old versions, so capacity grows without bound.
- **Azure File Sync treated as backup.** Deletions and ransomware changes sync too.

> [!REVIEW]
> Questions to ask about a storage design:
> - What protocol does each consumer use, and why is this service the cheapest one that speaks it?
> - Which redundancy option, and what failure does it not cover?
> - For geo-redundant accounts: who starts failover, what is the expected data loss, and has it been tested?
> - What is the access pattern by age, and which tier or policy matches it? Have early deletion and retrieval charges been estimated?
> - Is archive used, and does the RTO allow hours of rehydration?
> - Which data protection features are on: soft delete, versioning, immutability, backup? Do any of them conflict with hierarchical namespace or failover?
> - Is Shared Key disabled? How do applications and users authenticate?
> - Is public network access disabled, with private endpoints for every sub-resource in use?
> - For disks: do VM caps match disk performance, and what happens to the data in a zone failure?
> - For file shares: which identity source, and what is the plan when the share reaches its size or IOPS limit?
> - For HPC and container scratch storage: where is the durable copy?
> - Does the design depend on any retired or retiring feature?

## Sources

- [Choose an Azure storage service](https://learn.microsoft.com/en-us/azure/architecture/guide/technology-choices/storage-options)
- [Introduction to Azure Storage](https://learn.microsoft.com/en-us/azure/storage/common/storage-introduction)
- [Storage account overview](https://learn.microsoft.com/en-us/azure/storage/common/storage-account-overview)
- [GPv1 storage account retirement overview](https://learn.microsoft.com/en-us/azure/storage/common/general-purpose-version-1-account-migration-overview)
- [Access tiers for blob data](https://learn.microsoft.com/en-us/azure/storage/blobs/access-tiers-overview)
- [Smart tier for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/access-tiers-smart)
- [Blob rehydration from the archive tier](https://learn.microsoft.com/en-us/azure/storage/blobs/archive-rehydrate-overview)
- [Lifecycle management overview](https://learn.microsoft.com/en-us/azure/storage/blobs/lifecycle-management-overview)
- [Azure Storage redundancy](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy)
- [Azure storage disaster recovery planning and failover](https://learn.microsoft.com/en-us/azure/storage/common/storage-disaster-recovery-guidance)
- [Geo priority replication](https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy-priority-replication)
- [Reliability in Azure Blob Storage](https://learn.microsoft.com/en-us/azure/reliability/reliability-storage-blob)
- [Data protection overview](https://learn.microsoft.com/en-us/azure/storage/blobs/data-protection-overview)
- [Immutable storage for blob data](https://learn.microsoft.com/en-us/azure/storage/blobs/immutable-storage-overview)
- [Object replication for block blobs](https://learn.microsoft.com/en-us/azure/storage/blobs/object-replication-overview)
- [Introduction to Azure Data Lake Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/data-lake-storage-introduction)
- [NFS 3.0 protocol support for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/network-file-system-protocol-support)
- [SFTP support for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/secure-file-transfer-protocol-support)
- [Premium block blob storage accounts](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-blob-block-blob-premium)
- [Authorize access to data in Azure Storage](https://learn.microsoft.com/en-us/azure/storage/common/authorize-data-access)
- [Prevent Shared Key authorization](https://learn.microsoft.com/en-us/azure/storage/common/shared-key-authorization-prevent)
- [Use private endpoints for Azure Storage](https://learn.microsoft.com/en-us/azure/storage/common/storage-private-endpoints)
- [Plan and manage costs for Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/common/storage-plan-manage-costs)
- [Estimate the cost of Azure Blob Storage](https://learn.microsoft.com/en-us/azure/storage/blobs/blob-storage-estimate-costs)
- [Plan for an Azure Files deployment](https://learn.microsoft.com/en-us/azure/storage/files/storage-files-planning)
- [Understand Azure Files billing](https://learn.microsoft.com/en-us/azure/storage/files/understanding-billing)
- [Azure Files scalability and performance targets](https://learn.microsoft.com/en-us/azure/storage/files/storage-files-scale-targets)
- [Overview of Azure Files identity-based authentication](https://learn.microsoft.com/en-us/azure/storage/files/storage-files-active-directory-overview)
- [NFS file shares in Azure Files](https://learn.microsoft.com/en-us/azure/storage/files/files-nfs-protocol)
- [Azure Files and Azure NetApp Files comparison](https://learn.microsoft.com/en-us/azure/storage/files/storage-files-netapp-comparison)
- [Introduction to Azure File Sync](https://learn.microsoft.com/en-us/azure/storage/file-sync/file-sync-introduction)
- [Service levels for Azure NetApp Files](https://learn.microsoft.com/en-us/azure/azure-netapp-files/azure-netapp-files-service-levels)
- [Data protection and disaster recovery options in Azure NetApp Files](https://learn.microsoft.com/en-us/azure/azure-netapp-files/data-protection-disaster-recovery-options)
- [Reliability in Azure NetApp Files](https://learn.microsoft.com/en-us/azure/reliability/reliability-netapp-files)
- [Azure managed disk types](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-types)
- [Deploy a Premium SSD v2](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-deploy-premium-v2)
- [Redundancy options for managed disks](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-redundancy)
- [Share an Azure managed disk](https://learn.microsoft.com/en-us/azure/virtual-machines/disks-shared)
- [Managed disk bursting](https://learn.microsoft.com/en-us/azure/virtual-machines/disk-bursting)
- [Overview of managed disk encryption options](https://learn.microsoft.com/en-us/azure/virtual-machines/disk-encryption-overview)
- [What is Azure Elastic SAN?](https://learn.microsoft.com/en-us/azure/storage/elastic-san/elastic-san-introduction)
- [Plan for deploying an Elastic SAN](https://learn.microsoft.com/en-us/azure/storage/elastic-san/elastic-san-planning)
- [What is Azure Container Storage?](https://learn.microsoft.com/en-us/azure/storage/container-storage/container-storage-introduction)
- [What is Azure Managed Lustre?](https://learn.microsoft.com/en-us/azure/azure-managed-lustre/amlfs-overview)
- [What is Azure Storage Mover?](https://learn.microsoft.com/en-us/azure/storage-mover/service-overview)
- [What is Azure Data Box?](https://learn.microsoft.com/en-us/azure/databox/data-box-overview)
- [What is Azure Storage Actions?](https://learn.microsoft.com/en-us/azure/storage-actions/overview)
- [Get started with AzCopy](https://learn.microsoft.com/en-us/azure/storage/common/storage-use-azcopy-v10)
