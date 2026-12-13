# 堵威课题组网站

课题组成员在这里查指南、写科研笔记、收藏网址、阅读组会材料。公开页面展示团队与研究方向。应用使用 Next.js、Payload 和 PostgreSQL，附件保存在私有目录，下载时按当前账号权限检查。

| 页面 | 可进行的操作 |
| --- | --- |
| `/` | 发布模式首页展示课题组介绍、双峰演化动效和最近三篇已发布论文。两条分支交替领先，约 4.8 秒后定格。启用减少动态时直接显示定格画面。点击地形或「观看完整回放」进入演化实验。 |
| `/evolution` | 发布模式下可回看第 0 至 22 代，拖动曲线选代，旋转、缩放地形，点「近看新解」查看亲代和新解的关系。点击「返回首页」回到课题组介绍。 |
| `/about` | 团队页展示导师与成员。发布模式下可浏览研究方向，按方向筛选完整论文目录。 |
| `/library` | 按主题、类型或正文查找馆藏。成员可收录笔记、收藏网址，也可编辑自己的组内条目。文件由编辑或管理员从后台上传，单件上限 20 MiB。 |
| `/archive` | 成员可浏览组会记录、原件与相册。编辑在后台关联已有馆藏。 |
| `/guides`、`/admin` | 读者按权限检索指南与附件，编辑保存草稿、管理员审核发布。 |
| `/alumni` | 地球默认自转，可拖动旋转，点球面标记或城市列表可查看去向。启用减少动态时默认静止。六座城市共十条示例记录，单位与岗位均为虚构。 |

新环境默认使用原有成果目录。启用论文发布模式前，先迁移、预填并审核发布内容。见[研究方向维护与切换](docs/current/group-library/home-research-showcase/README.md#管理与上线)。

双峰首页与独立回放的本机验收见[双峰动效归档](docs/archive/2026-12-13/home-evolution-cover/README.md)。3371 正式站的发布提交、制品摘要和公网验收截图见[官网发布归档](docs/archive/2026-12-03/home-team-3371/README.md)。早期首页地形与城市地球的截图和浏览器验收结果见[三维界面归档](docs/archive/2026-12-02/three-ui/README.md)。

## 本地快速启动

准备 Node.js 22.23.5 或 [engines](package.json) 支持的其他版本、npm、独立 PostgreSQL 17 数据库和可写的私有附件目录。数据库账号需有本库的迁移权限。

1. 将 [.env.example](.env.example) 复制为根目录的 `.env`，填写 `DATABASE_URL`、`PRIVATE_UPLOAD_DIR` 和 `PAYLOAD_SECRET`。可用 `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` 在本机生成密钥，单独保管。
2. 在项目根目录执行 `npm ci` 和 `npm run payload -- migrate`。
3. 首次建站时，在本地终端设置 `GUIDES_ADMIN_EMAIL` 与 `GUIDES_ADMIN_PASSWORD`（至少 12 个字符），执行 `npm run bootstrap:admin` 后移除这两项。账号库为空时才会建立首位管理员，后续账号由管理员在后台创建。当前没有邮件投递服务。
4. 执行 `npm run dev -- --hostname 127.0.0.1`，打开 [本地首页](http://127.0.0.1:3000/)。检查本地生产构建时，改为先执行 `npm run build`，再执行 `npm run start -- --hostname 127.0.0.1`。

## 目录与维护入口

| 路径 | 归属 |
| --- | --- |
| [src/](src/) · [public/](public/) | 页面、后台集合与权限、数据库迁移，以及随站公开的静态资源。 |
| [scripts/](scripts/) · [tests/](tests/) · [examples/](examples/) | 初始化脚本、写入型 HTTP 集成测试、可公开分发的指南与 PDF 样例。 |
| [prototypes/](prototypes/) · [历史预览索引](docs/archive/previews.md) | 可单独运行的早期原型与历次 UI 验收入口。本机私有原型材料位于已忽略的 `work/private-archive/`。 |
| [架构与数据边界](docs/architecture.md) · [数据模型](docs/data-model.md) | 设计依据与阶段目标，落地情况按相应任务验收记录核对。 |
| [当前任务](docs/current/) · [历史归档](docs/archive/) | 开发任务与已有验收证据。 |
| [ops/](ops/) · [单机部署](docs/operations/deploy.md) · [备份与恢复](docs/operations/recovery.md) | 制作发行包、从现有站点留存第一份备份、取回到维护者电脑，以及在独立目标恢复。 |
| [团队协作与交接](docs/operations/team.md) · [持续集成](.github/workflows/ci.yml) | 开发环境、账号交接、发布职责和隔离回归。 |

## 验证入口

- 运行 `npm run typecheck` 检查类型。
- 在准备好生产构建和回环 PostgreSQL 17 空测试库的 Linux 环境，运行 [ops/ci/check.sh](ops/ci/check.sh) 可依次检查旧模式和发布模式。[环境参数](docs/operations/team.md#双模式回归)
- 在自己的临时测试站设置 `GUIDES_TEST_BASE_URL`、`GUIDES_ADMIN_EMAIL` 和 `GUIDES_ADMIN_PASSWORD`，再运行 `node --test --test-concurrency=1 tests/archive-profile.integration.mjs tests/guides.integration.mjs tests/library.integration.mjs`。三套测试会创建账号、修改内容和文件。其中的团队资料测试使用默认的 legacy 展示模式。
- 运行 `node --test prototypes/du-group-studio/archive.test.cjs prototypes/du-group-studio/assistant-query.test.cjs` 验证独立原型的目录浏览和组会查询。原型启动与材料目录见[目录映射](docs/data-model.md#目录映射与后续持久导入)。

指南发布和撤回可用[第一次组会指南](examples/first-meeting/guide.md)与[附件](examples/first-meeting/meeting-notes.pdf)演练，步骤见[维护者手册](docs/operations/team.md#内容验收)。
