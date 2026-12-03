# 单机发行与重建独立实施审查

2026-12-02，Git 基线 `2fe1440`，对照 H2.1 与 L1.1。**最终本地工作包复审 PASS（full-r3 候选）**，首轮结论为 REVISE → IMPL_DEFECT。初审及末轮指纹分别记于下表。对照恢复工具的实例身份部分作了跨包核对。

## Spec 符合度（对照需求与目标）

1. **P1，首次部署示例与恢复工具的身份约定不一致。** 部署手册和两份环境文件采用 notebook-dr，恢复入口在恢复或声明为演练实例时要求名称以 notebook-dr- 开头。照现有模板部署、再登记为演练会被拒绝。请用同一对有明确源/目标标识的名称贯穿手册和样例，说明恢复目标只安装 unit 与空数据根，恢复前保持停用并跳过建管理员、迁移。恢复前需能核对 env、current、数据库与卷身份。[部署步骤](../../../operations/deploy.md) · [恢复入口](../../../../ops/recovery/recovery.py)
2. **P2，发行清单缺少数据库和代理的软件版本。** 首轮 build.sh 核对数据库主版本和 Nginx 版本字段存在，release.json 只保存两者的标签和内容 ID。以 nginx:alpine 或通用 PostgreSQL 标签制作时，离线移交清单无法直接读出具体软件版本。请由选择的镜像记录实际 PG_VERSION 和 NGINX_VERSION，并保留内容 ID。[构建脚本](../../../../ops/release/build.sh)

发行输入按 Git 允许列表导出，候选与正式制品有区分，应用和模板逐项校验。systemd 服务执行回环 Next 进程，启动路径没有引导、seed 或 schema 回退。PG 数据映射宿主回环，代理只转发公开读方法和既定路由。应用与代理使用不同端口。私有上传、备份、真实 env 不在 Git 导出名单内。使用者仍需从受限渠道取得与数据匹配的密钥和可信摘要。

## 代码规范与结构味道（Standards & Smells）

1. **P1，复制手册命令后，迁移失败仍能覆盖 unit 并启动。** 独立 WSL 夹具提取原样 Bash 代码块，仅将系统路径转到临时目录，并用替身记录外部命令。迁移与引导均返回 15，脚本仍调用 systemctl enable --now、启动代理并返回 0，原有 unit 已被重写。请让整段故障即停，发布 unit 前核对实际归属，拒绝冲突、软链及覆盖旧服务，允许安全的同版重试。复验须验证失败和目标冲突时既有 unit 文件字节不变，服务和代理未启动。[部署手册](../../../operations/deploy.md)
2. **P1，使用共用标签导入镜像会改变共享主机的标签绑定。** 镜像归档使用输入引用 postgres:17.11-alpine、nginx:alpine。手册在 docker load 完成之后才核验 ID。不同项目的同名标签并无 Compose 级隔离；导入不同镜像的同名标签后，其他项目按原标签重建时可能取到不同内容（静态推断，未对真实守护进程运行加载）。可用发行专属内容标签归档，并在加载前核对归档内标签与目标现存映射，在加载后核验 ID。Docker 官方说明 load 同时恢复镜像和标签。[Docker 镜像加载语义](https://docs.docker.com/reference/cli/docker/image/load/)

## 核对范围与指纹

受审文件 SHA-256 前 14 位如下。Compose 配置渲染、Bash 语法及 Node 探测脚本语法均退出 0。故障注入检查器确认上述失败续跑和重写，检查器退出 0。此次未连接云主机、载入镜像或操作真实 unit。

| 文件 | SHA-256 前缀 |
| --- | --- |
| ops/release/app.env.example | 0BEBDCAE461BCB |
| ops/release/build.sh | 60C8EE212C7FA8 |
| ops/release/compose.env.example | CE9EFF5F61A3E7 |
| ops/release/compose.yaml | 94575699F84169 |
| ops/release/nginx.conf.template | 7213188A389096 |
| ops/release/notebook.service.in | 464ACC35D7D340 |
| ops/release/probe.mjs | FF2EAA374A3A39 |
| docs/operations/deploy.md | 9E4E81ECAB695A |

## full-r3 复审签署

**Spec 符合度 PASS。** 手册与模板使用 notebook-dr-source，明确恢复时另建 notebook-dr-target，应用停用，保持库和私有根为空。现场旧布局改用安装态采集，提交值为空，以采集标签、镜像 ID 和材料摘要绑定。核验本地 full-r3 的 11 项 SHA-256 和清单自身摘要，全部匹配。再次打开归档逐项核对 Node、npm、Next 构建、Payload 迁移与引导脚本，包根没有 .env、私有上传及构建缓存。候选清单对应应用提交 2fe14409467a06d36c79ec4912e3d4385794e8c7，精确登记 Node 22.23.5、PostgreSQL 17.11 和 Nginx 1.31.8，归档中的八个模板与当前工作树逐份字节一致，退出 0。以只读请求独立重查最终版回环代理，/guides 返回 200，/login 返回 403。

**工程质量 PASS。** 首轮指出的故障续跑及覆盖问题经 WSL 隔离命令夹具复验。既有异内容 unit 退出 1，字节原样，迁移失败退出 15，两种均未尝试启动应用；正常命令返回 0 并启动。镜像读取按专用内容 ID，冲突先行拒绝，按 ID 导入后在禁网只读容器启动程序查版本，通过后才建立发行标签。独立替身核对冲突路径零次加载，正常路径创建两个内容标签。实机隔离引擎的空缓存导入、冲突保留、Compose 运行、服务重启与双入口上传/撤回结果见[集成运行记录](release-result.md)。Bash、Python、Node 语法和 Compose 展开均退出 0。

| 当前受审文件 | SHA-256 前 16 位 |
| --- | --- |
| ops/release/.gitattributes | 38AD0F3D409005E8 |
| ops/release/app.env.example | 7157F2B49B689055 |
| ops/release/build.sh | B68197A386EDFF81 |
| ops/release/capture-installed.sh | 979E08811FD891E9 |
| ops/release/compose.env.example | 4DFA6FF047CEA8DF |
| ops/release/compose.yaml | 94575699F84169F4 |
| ops/release/images.py | FB014F5617E4972E |
| ops/release/nginx.conf.template | 7213188A38909626 |
| ops/release/notebook.service.in | FF826094B0D4BF0B |
| ops/release/probe.mjs | FF2EAA374A3A3981 |
| docs/operations/deploy.md | F184ACE9BC9568E4 |

本次制品为本地工作树模板配合已提交应用源码生成的候选。正式发行需要从包含运维改动的已验收提交生成，正式切换、真实公网 TLS、跨物理设备复建和真人接班均未验证。
