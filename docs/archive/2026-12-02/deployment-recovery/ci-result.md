# 两种展示模式的持续集成验证

工作包基线为 L1.1。GitHub Actions 在 Ubuntu 24.04 上使用 Node 22.23.5、PostgreSQL 17 服务和一次性库。单次作业先运行 npm ci、Next 路由类型生成、类型检查和生产构建，再调用 Linux 共用入口。作业限时 30 分钟，仓库令牌为只读。服务端口仅映射至回环地址。项目未触发远端工作流。工作流采用 GitHub 官方 Linux 服务容器与 Node 环境配置。[PostgreSQL 服务容器](https://docs.github.com/en/actions/tutorials/use-containerized-services/create-postgresql-service-containers) · [setup-node](https://github.com/actions/setup-node) · [checkout](https://github.com/actions/checkout)

- [工作流](../../../../.github/workflows/ci.yml)与[运行入口](../../../../ops/ci/check.sh)共用一套执行顺序。旧模式串行运行原有三套回归；结束进程后，以另一回环端口及 published 模式启动同一构建。每次运行创建独立附件目录、随机管理员及运行密钥。
- [发布模式测试](../../../../tests/research-published.integration.mjs)以管理员发布一篇论文及一个方向，以编辑创建另一篇草稿及关联方向。访客和成员从首页、完整目录和公开 API 只能看到已发布论文。两种身份的草稿预览均应返回 404。编辑可打开选中草稿的预览、看到待发布标记，原文链接在草稿预览中隐藏。编辑直发请求应被拒绝。
- [Git 属性](../../../../.gitattributes)将 ops 下 Bash 文件的检出换行固定为 LF，以便 Windows 工作树与 Linux 共用这些入口。

## 本地复跑

在 Linux 独立工作树准备受支持的 Node 版本、npm、psql、curl 和 GNU timeout。创建自己的空 PostgreSQL 17 数据库，例如 notebook_ci_local，账号须拥有该库的迁移权限。使用数字回环地址填写 DATABASE_URL，并为首次构建提供独立 PAYLOAD_SECRET 和 PRIVATE_UPLOAD_DIR。先运行下列命令。已有本版本生产构建时可直接从最后一步开始。

```bash
npm ci
npx --no-install next typegen
npm run typecheck
npm run build
bash ops/ci/check.sh
```

默认端口为 38191 和 38192，可分别通过 CI_LEGACY_PORT 和 CI_PUBLISHED_PORT 调整。入口拒绝非回环 URL、额外连接参数、非 notebook_ci_ 前缀、非 PostgreSQL 17 或非空的库。HTTP 测试只连接脚本启动的站点，并以此次随机账号认证。测试完成会关闭本次启动的两个 Next 进程并清理临时附件；数据库中的合成记录保留，下一次复跑请使用新的空库。

## 本轮记录

- Git Bash 和 WSL Bash 语法检查、Node 语法检查及 YAML 解析成功，退出 0。使用非回环数据库参数时在运行 psql 前拒绝，预期退出 1。
- 在 WSL 使用两个临时 HTTP 服务和模拟测试命令检查进程管理。成功路径退出 0，发布模式测试故障注入退出 19。均确认两个服务 PID 消失、临时目录清空，验证命令退出 0。就绪轮询限时 90 秒，单个请求限时 3 秒。两个套件有各自的超时。
- 首轮 Linux 联调副本使用过时的 PGDATABASE 传参方式，本机 psql 尝试连接默认端口。共用入口已改用显式 --dbname，并继续校验数据库身份与用户关系数。真实应用两模式及 GitHub 托管作业结果分开记录。
- 集成维护者在独立 Linux 环境使用 Node 22.23.5 与 PostgreSQL 17.12 重跑最终共用入口。五项迁移及首位管理员引导成功。旧模式 17/17、发布模式 3/3 通过，零跳过，脚本退出 0。另行执行的生产构建和类型检查退出 0。这组证据来自 Linux 本地应用，未运行 GitHub 托管的作业。
