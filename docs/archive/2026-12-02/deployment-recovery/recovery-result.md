# L1.1 恢复工具实施与本地验证

2026-12-02。基线 2fe1440。工作包新增 [Linux 实例操作](../../../../ops/recovery/recovery.py)、[批次格式与取回校验](../../../../ops/recovery/batch.py)、[Windows 取回入口](../../../../ops/recovery/pull.ps1)、[失败路径回归](../../../../ops/recovery/test_recovery.py)及[操作手册](../../../operations/recovery.md)。本轮未修改正式服务、数据库或云上文件。

## 本地完整路径

在 Ubuntu WSL2 中运行独立 Docker 守护进程、PostgreSQL 17.11 容器及专属 systemd 单元。运行部署工作包创建的 Linux x64 候选包，Node 22.23.5。源和目标均使用独立回环端口、数据库目录、私有附件根、环境文件及服务。全新源运行五个实际迁移和 bootstrap，三种角色的指南 HTTP 套件返回 6/6，包含上传 PDF、草稿、按正文搜索、发布和撤回后的旧链接检查。

- 新布局源 notebook-dr-qa1202-src 固定批次 `20261201T162539Z-fc3d6fccb8a2`，原 unit 恢复为 active。协调者通过 OpenSSH/SFTP 将该批次取到 Windows D 盘受限目录，再原样回传 Ubuntu。实施者将**回传副本**复制到 root 专用目录，验证完整性并以单事务恢复到 notebook-dr-qa1202-dst。核对 3 个账号、1 篇指南、6 版、5 个真实迁移，恢复目标启动后 /guides 返回 200。发起者使用独立 Windows 附件介质，Windows 与 WSL 共用同一物理电脑。
- 旧版路径在合成实例 notebook-dr-old1202-src 上实测。应用从 current/app 运行，Node 位于同级 runtime，环境文件位于 shared，原件在 uploads，PG 使用命名卷。运行中的应用经 capture-installed 生成安装态发行并核对应用包和两张基础镜像。preflight、停写备份、还原至独立绑定卷的 notebook-dr-old1202-dst 均退出 0，恢复后 /guides 返回 200。安装态批次 `20261201T162959Z-6f8779ed0841` 的 commit 为 null。来源为实测安装态副本。此场景使用模拟旧目录的真实应用，正式云主机首次备份、恢复均待授权后执行。
- 第二组用固定角色和文件的详细跨入口验收由主会话登记。可用性计时应以相应恢复记录计，4 小时与 24 小时仅为演练参照。

## 失败与复验

| 实测场景 | 结果 |
| --- | --- |
| 新模板停写的退出语义 | 首次实际 systemd stop 返回 ExecMainStatus 143、ActiveState failed。备份拒绝发布，源服务恢复。发行包维护者调整模板以接受正常退出 143。重渲染的隔离单元和旧布局兼容检查分别实测成功。 |
| 停写后的失败 | 合成旧实例加入指向无效对象的测试软链，归档以 1 拒绝，源 unit 恢复 active，批次目录清单前后一致。 |
| 运行与配置不一致 | 合成旧实例只改磁盘展示模式、保持运行进程不变，备份以 1 拒绝，拒绝前后 MainPID 相同。运行配置、发行路径及可执行程序核验均在停写之前。 |
| 错误目标 | 真实旧布局目的实例非空附件目录以 1 拒绝。暂存其附件后对非空库以 1 拒绝。旧源用于恢复目标以 1 拒绝，已还原的应用保持可再启动。 |
| 短传、容量、内容受损或重复 | 受控故障夹具覆盖传输中断、剩余空间不足、归档哈希不符、发行包哈希不符、重复批次、越界或特殊归档条目。已有批次维持完整，重试仅发布校验完整的批次。 |
| 运维会话标准输入 | WSL 的 bash -s 中执行真实 preflight 后，后续 shell 指令成功运行。pg_dump/psql 关闭继承的标准输入，只对 pg_restore 接入提取的文件流。 |

在 WSL root 下运行 `python3 -B ops/recovery/test_recovery.py`，6 项通过，退出 0。真实异常路径脚本 negative.sh 全部预期拒绝，脚本最终退出 0。PowerShell 解析 pull.ps1 通过。Docker Desktop 检测曾返回 HTTP 500，本地容器证据来自另建的 WSL Docker 引擎。Payload 在合成环境提示尚未配置邮件。未对公网 HTTPS、云主机故障或异物理设备重建作实测。生产授权范围仍限只读。

回退时可移除本工作包的入口和说明，既有批次及独立密钥应保留。在实验步骤得到协调者确认前保留本地隔离实例，避免中断并行复核。建议提交标题为 `feat(ops): add verified backup and isolated restore tools`。
