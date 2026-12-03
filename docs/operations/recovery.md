# 单机备份、电脑取回与隔离恢复

维护者用服务器保存短期完整批次，用一台已有的 Windows 电脑保存离机副本。DB 和附件必须来自同一停写窗口。服务器与电脑各保留至少一个已恢复验证的批次。电脑关机期间服务器仍可备份。恢复窗口按电脑上的最近成功批次计算，24 小时数据窗口、4 小时恢复时间用作演练参照。

## 准备实例

使用部署模板中的 systemd 单元、主机回环端口、Docker 中的 PostgreSQL 17 及其专用绑定目录。Linux 需 Python 3.10+、systemctl 和 Docker CLI，Windows 需 Python 3.10+ 与 OpenSSH scp。以下路径中的实例名、容器名和新版本目录须与实机核对。操作前核对 release.json、app.tar.gz、对应基础镜像归档及其 SHA-256。将发行包和镜像单独带离服务器，具体制作过程见[部署手册](deploy.md)。备份批次保存所用 release.json 的摘要和源码提交。

将以下配置保存到专用的 /etc/notebook-dr-source/recovery.json，由 root 管理、权限 0600。脚本从同目录 app.env 核对回环数据库地址、库名、角色、展示模式、私有目录及已配置的 Payload 密钥。数据库口令留在 app.env。key_id 为独立密钥库中的版本编号。恢复前需实际取回对应密钥。

```json
{
  "instance": "notebook-dr-source",
  "purpose": "drill",
  "release_dir": "/var/lib/notebook/releases/v1-bundle",
  "key_id": "site-secret-v1",
  "pg_container": "notebook-dr-source-db-1",
  "pg_data_dir": "/srv/notebook-dr-source/shared/pgdata"
}
```

- 生产备份使用 `purpose: source` 和现场实例名。先核对 unit、WorkingDirectory、环境文件、current、容器、绑定目录和端口。现场使用其他布局时须按实际托管方式评估。演练使用 `purpose: drill` 和互异的 `notebook-dr-*` 名称。脚本只接受根目录 /srv/<实例>，演练数据直接存放在该目录所在文件系统，避免嵌套挂载指向其他业务。每个演练实例各自准备一份 root 所有的 .recovery-instance 文件，内容为该实例名。
- 每个实例的 current 软链指向本实例 releases/<版本>。该版本目录内的 app/ 是已核对的应用包，release.json 由 root 管理。确保恢复时 shared/private-uploads 的所有者是目标应用的运行账号，恢复文件沿用此所有者。Docker 容器内的本地连接应允许指定应用库角色运行 pg_dump、pg_restore 和 psql。
- 在独立密钥库保管 PAYLOAD_SECRET 的对应版本和磁盘解密资料。保存真实资料时，服务器的备份位置和电脑备份卷均应位于受控加密存储。电脑启用磁盘加密并检查解锁/恢复凭据可取回。SSH 保护传输，文件摘要用于检查完整性。

## 现役旧布局的首次备份

现役站缺少当前模板生成的 release.json。按[部署手册](deploy.md)从固定的版本目录采集安装态发行。离机归档保留 app/ 及同级 runtime/，通过 installed_label、kind=installed-capture 和 SHA-256 标识，commit 为空。维护窗口内冻结版本切换，复核采集标签、运行进程的工作目录和可执行路径。独立保存该包、release.json、基础镜像及复建旧版 unit 的说明，保留现网 unit、路径和命名卷。

```json
{
  "instance": "notebook-for-new",
  "purpose": "legacy-source",
  "release_dir": "/var/lib/notebook/releases/installed-capture",
  "key_id": "site-secret-v1",
  "pg_container": "notebook-for-new-db",
  "pg_volume": "notebook-for-new-postgres"
}
```

首次备份前填入实际发行目录和密钥版本，将配置放在 root 管理的绝对路径。先运行只读的 `sudo python3 -B ops/recovery/recovery.py preflight /etc/notebook-for-new/recovery.json`。核对源 unit、shared/app.env、uploads、Docker 命名卷、数据库绑定端口和发行摘要。预检通过后仍需取得停写授权。在授权窗口使用下节命令，把配置和 --confirm-writers 改为对应正式实例。现役 unit 如将 Next.js 正常停写报告为 exited 143，工具核对 MainPID 已清零，再检查剩余数据库连接。

恢复安装态批次时，新目标仍以 notebook-dr- 开头，使用独立绑定目录的数据库。配置使用 `purpose: drill` 并加 `layout: installed`，按捕获标签创建 releases/<原标签> 并放入同批 release.json。旧应用从 current/app 启动，使用 current/runtime/node_modules/node-linux-x64/bin/node、shared/app.env 和实例根下的 uploads。目标 unit 使用该实例的身份、路径和回环端口。以独立的库和上传根填写环境文件，从密钥库取回原密钥。之后走同一 restore 与权限验收流程。

## 固定停写点并备份

维护者确认允许的停写窗口，锁定本次发行、配置和容器，盘点并暂停独立导入、维护脚本、定时任务及其他写入者。脚本负责暂停和恢复指定应用单元。应用原本停止时维持其状态。现役应用停写期间，网站请求可能暂时不可用。确认数据库连接和源实例后再执行。

```bash
# Provision a private spool once. Give the SSH reader only this dedicated group.
sudo install -d -o root -g notebook-backup -m 2750 /var/backups/notebook-site
sudo python3 -B ops/recovery/recovery.py backup /etc/notebook-dr-source/recovery.json \
  /var/backups/notebook-site --confirm-writers notebook-dr-source
```

备份账户使用只读文件权限、专用 SSH 密钥及 SFTP 只读访问。通过 SFTP 公开专用备份路径，发行物料可另行分发。源库以逻辑格式导出。归档只接受普通文件、目录，遇到软链、硬链接复用或特殊设备会中止。停写阶段备齐数据后立即恢复原应用，再计算摘要、授予备份组读取权限并在同一文件系统内发布。失败或中断时检查命令返回码、unit 实际状态与可用空间，保留上一批合格副本。主机掉电或进程被强制终止时，维护者须单独检查 systemd 和未完成的 .building-* 目录。

成功时打印批次路径，目录名由 UTC 时间及随机后缀组成。每批含 manifest.json、manifest.sha256、database.dump、uploads.tar、migrations.txt。清单列出实际停写时间、源实例、发行摘要、密钥版本、展示模式、各文件大小与哈希。检验命令只读。指定 --release-dir 会核对整份 SHA256SUMS、应用包与模板，正式和安装态发行还须包含两项基础镜像所在的 images.tar。未携带镜像的 candidate 只用于候选应用验证。

```bash
python3 -B ops/recovery/recovery.py verify /var/backups/notebook-site/<批次ID> \
  --release-dir /var/lib/notebook/releases/v1-bundle
```

## Windows 离机取回

单独创建仓库以外的目录，例如 D:\NotebookBackups。打开目录「安全」页，限制为当前操作者、Administrators 及 SYSTEM，确认子目录和新文件会继承这些权限。备用负责人通过受控交接获得访问。确认卷容量、加密状态与 SSH 主机指纹。使用已核验的 SSH 别名，先从受信渠道核验服务器主机密钥并登记 known_hosts。脚本适用于非交互公钥登录，任务计划程序可在电脑开机且密钥可用时执行。

```powershell
.\ops\recovery\pull.ps1 -HostAlias notebook-backup -RemoteRoot /var/backups/notebook-site `
  -BatchId 20261202T001500Z-0123456789ab -Destination D:\NotebookBackups
```

批次 ID 取自服务器成功输出。使用专门的 OpenSSH 配置时，可加 `-SshConfig D:\NotebookOps\ssh-config`。SFTP 用户位于受限目录时，RemoteRoot 填用户在 SFTP 中可见的绝对路径。先传输小清单，检查空间，逐文件传输到专属临时目录并校验后才发布。相同批次会拒绝覆盖。用 `python -B ops/recovery/batch.py verify D:\NotebookBackups\<批次ID>` 单独核查已有副本。空间不足或网络中断时，释放空间/恢复连接后重试原批次。恢复时将已核验的电脑目录完整上传到目标主机专用空中转目录，回传账号只需该中转目录的写入权。

## 从回传副本恢复

为目标创建新的独立 systemd 单元、回环端口、数据库、配置、私有目录和 .recovery-instance。目标 unit 保持 inactive，配置使用匹配的发行包、密钥版本与展示模式。目的数据库须是全新业务库，附件目录须为空。准备中转路径及对应离线发行和基础镜像。在目标主机重新执行 verify 并核对发行物料。回传账户上传完成后，将整批复制到新的 root 专用目录，由 root 拥有批次和其中的普通文件，去除组与其他用户的写权限。目标使用这份固定副本，并再次校验。传输账户应无权在恢复时替换它。整批与发行归档必须来自受信备份账户及介质。

```bash
sudo python3 -B ops/recovery/recovery.py restore /etc/notebook-dr-target/recovery.json \
  /var/lib/notebook-dr-incoming/<批次ID> --release-dir /var/lib/notebook/releases/v1-bundle
```

脚本核验目标身份、数据库名和角色、挂载和持久标记，验证归档条目，再恢复附件。数据库使用单事务还原且遇错即停。恢复后比对真实迁移历史，单元保持停止。若中途失败，保留目标与日志以供检查，使用新的独立目标重试。恢复已有数据时，跳过初始建库迁移、bootstrap 和 seed。

由维护者启动恢复实例的专用 unit，核对源和目标记录数、迁移、展示开关、附件哈希，以及原链接在访客、成员、编辑和管理员身份下的结果。实际登录验证原件、草稿、搜索和撤回，重启后读取同一记录，并在隔离实例验证写入。补做备份之后发生的账号停用、资料撤回等权限变更。若变更无法重建，受影响内容继续保持关闭。正式接管须另定窗口，隔离旧站写入后再开放新站。新站接收正式写入后，回切前冻结并对账。

## 巡检与保留

负责人记录最近一次成功停写、离机取回、回传校验、可登录恢复的时间，以及应用、密钥版本标识、数据窗口和恢复用时。每天检查最近可用批次、电脑离机时间和两端余量。错过拉取时从最新合格批次补取并复核。至少在成功恢复更新批次后，再按团队约定的保留天数人工清理过期批次。对仍在使用的批次，同步保留精确发行包、镜像与可取回的密钥版本。用实际异机重建与公网检查记录整机恢复耗时。单机隔离结果单独登记。
