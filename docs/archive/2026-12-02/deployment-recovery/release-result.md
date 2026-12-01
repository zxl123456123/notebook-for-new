# 单机发行与双入口验收

2026-12-02。工作包 2 在开发电脑的 WSL Ubuntu 24.04 x86-64 执行。应用取自 Git 提交 `2fe14409467a06d36c79ec4912e3d4385794e8c7`；运维脚本与模板来自 L1.1 本地工作树。最终产物标为 `candidate`，保存在 WSL 的 `/home/zxl/notebook-dr-1202-release/full-r3/`。授权范围未包含 Git 提交和云端写入。

## 发行物与运行环境

| 结果 | 实测 |
| --- | --- |
| 应用包 | 约 264 MiB，SHA-256 `550788c78a21aae0194449ca2b0a45fce006a7250483c5de374bc6806ac0090e` |
| 镜像归档 | 约 134 MiB，SHA-256 `95c0c68d58beab77b99a3d42b1ea9268412e0ba20921ba55fc85e4848365a1ac` |
| 全批清单 | 11 项 SHA-256 逐项通过，`SHA256SUMS` 自身摘要 `827c21a511cf1d585752bf7a59a98eec003993a48689e2a24c0f5e7ebecf0499` |
| Linux 构建 | 自带 Node 22.23.5、npm 11.17.0；离线 npm ci 安装 365 个包，sharp 载入、Next 16.4.6 优化构建通过。构建和清单检验退出 0 |
| 运行制品 | 解包后从包内 npm 执行 Payload 五项迁移与空库首管理员引导。systemd 实际使用包内 Node 启动。最终 full-r3 启动和双入口验收退出 0 |
| 镜像与容器 | 独立网络命名空间内的全新本地 Docker 引擎从零镜像起步，导入本地离线归档。只读、无网络的临时容器实际执行版本命令，取得 PostgreSQL 17.11 和 Nginx 1.31.8。人为制造同名异版发行标签后，载入程序拒绝，标签所指镜像保持原 ID。验收整体退出 0 |
| Compose | 真实模板及相同两个内容 ID 在专用 Docker 引擎运行。数据库健康，查询返回 PostgreSQL 17.11；反代把请求转给宿主应用。`docker compose config --quiet`、`up --wait`、数据库查询与访问 `/guides` 均退出 0 |
| 服务 | 独立 systemd QA unit 的配置验证、启动、停止和重启均已实测。Next 收到 SIGTERM 的 143 记录为正常退出。应用交互套件使用另一个专用 PostgreSQL 17.12 库 |
| 旧站适配 | 与恢复工作包共同在合成旧布局核对 `current/{app,runtime}`、unit、源进程和目录，在输出目录生成 `kind=installed-capture`、`commit=null`、按实际运行镜像 ID 保存的双镜像及 SHA256SUMS。完整恢复证据见[恢复工作包](recovery-result.md) |

## 代理与回环入口

以实际 Nginx 模板监听回环 48979，systemd 在回环 48978 运行应用。Nginx 的有效配置显示请求体限制 1 MiB，语法与两份 `proxy_pass` 校验通过。执行 `ops/release/probe.mjs` 退出 0。

| 请求及核对 | 结果 |
| --- | --- |
| 代理读取首页、指南 | 均为 200 |
| 代理访问登录、后台、草稿预览、馆藏新建/编辑及受限资源 API | 均为 403 |
| 编辑经直连上传略大于 1 MiB 的有效 PDF，保存公开指南草稿 | 两次均为 201，最终版本夹具指南 ID、附件 ID 均为 3 |
| 通过代理带管理员令牌读取草稿原件、尝试发布 | 两次均为 403。直连读回文档状态仍为 draft |
| 直连发布、成员直连下载、访客经代理下载 | 均为 200，下载文件的 SHA-256 均为 `7a727f7a8d2aa0ff3cfc8056f26d61d34919a912d4f1d67e325c44c7baddb0ce` |
| 直连撤回；再次通过两侧请求旧原件链接 | 撤回为 200，成员直连与匿名代理下载均为 403，记录状态为 draft |
| 直连上传超过 20 MiB 的有效 PDF | 413，响应包含大小限制信息 |
| 重启最终版专用 systemd 服务 | 重启前后由管理员读回同一条草稿 ID 3、同一文件名与同一 SHA-256，服务处于 active，Result 为 success |

## 核查范围与异常

初次 PDF 验收夹具在文件末尾附加空白，Payload 返回 400；改为在合法 trailer 与 startxref 之间增加空白，保留交叉引用偏移，随后大小和权限场景全部实测通过。Docker 首次空引擎试验还发现解压器错误后，镜像元数据仍可能存在且 load 退出 0。最终载入工具增加两个版本进程实测，在新的隔离网络与空缓存引擎上执行成功。Windows Docker Desktop 原引擎返回 HTTP 500，本次使用专用 Linux Docker 29 与 Compose。npm 提示两个传递依赖弃用及 esbuild 安装脚本声明警告；Payload 提示测试环境无邮件适配器。Git 对另一工作包根 README 报告行尾提示。

本轮没有公网 HTTPS、真实云主机重启和运营者真人接手记录。已验证的离线发行包为仓库候选版本；正式发行需按部署手册从含运维模板的已验收提交生成。建议提交标题为 `feat(ops): package and verify single-host releases`。
