# 3371 官网发布与公网验收

2026-12-03 10:42（北京时间）切换完成。发布提交 81c592c1624daf5a3f22487250090e0273710f5a，分支 codex/3371-public-release，发布时为本地提交。提交说明为 fix(site): restore paper-toned recent works and team research catalog。生产目录 /srv/notebook-for-new/releases/3371-81c592c1624d，服务 active。前一版本 v0.1.0-757c5ef-1203 保留用于回退。

从 Git 导出在 Linux x64、Node 22.23.5 构建，BUILD_ID 为 Avcq0-J2wQonwVzx0uaKp。应用源码及 Next.js 制品的 SHA-256 为 d30504b698e1d330e7624516349c65199d5834f56e35eab8ef73a1cc6eea1873。应用沿用经比对的生产依赖和 Node 运行时。首次预检遇两版依赖清单行尾不同；逐字节归一 CRLF 后两份 package.json、package-lock.json 各自一致，之后两页在服务器回环端口 38576 验证通过才切换。生产数据未执行迁移或写入夹具。

| 公网 Chrome 检查 | 1280、390、320px 实测 |
| --- | --- |
| 首页 | HTTP 200。适应度滑杆可用。页底三条近作，有效底色均为 #F8F5ED，原文 DOI 与部署前目录的前三条逐一吻合。 |
| 团队页 | 三章节锚点顺序为导师与成员、研究方向、论文目录。四种实际颜色可辨。完整目录 12 篇的 DOI 和顺序均与部署前一致。四个方向分别筛出 3 篇。再次点击和 Esc 均能复位。 |
| 移动与导航 | 手机采用 Chrome 触屏视口模拟。两页无水平溢出，团队入口、目录锚点刷新与返回正常，未观察到页面脚本异常。 |

类型检查、Linux 生产构建、独立审查通过。隔离旧模式 17/17、公开研究模式 6/6，均无跳过。测试环境提示未配置邮件适配器，权限及数据校验负例产生预期的拒绝日志。Windows 工具链初次依赖安装提示默认 Node 低于 engines；正式验证和构建采用支持的 Linux Node 22.23.5。原开发目录保留既有未提交工作；发布工作树单独保留，以便维护当前本地发布提交。

## 从 main 部署

本次发布取自提交 [81c592c](https://github.com/zxl123456123/notebook-for-new/commit/81c592c1624daf5a3f22487250090e0273710f5a)。归档时逐文件读取运行中服务的应用目录，将 src、scripts、public、package.json、package-lock.json、next.config.ts、next-env.d.ts、tsconfig.json 共 116 项与发布提交的 Git 内容计算 SHA-256，116 项全部相同。运行进程的发布模式为 RESEARCH_SHOWCASE_MODE=published。

从 main 部署时选定提交，按[单服务器发布手册](../../../operations/deploy.md)构建。现有官网沿用 published 模式和已发布内容，首页会从实际目录取最近三篇。新环境需先完成[公开研究内容的发布与切换](../../../current/group-library/home-research-showcase/README.md#管理与上线)。上文 BUILD_ID 和制品摘要用于识别这一次线上包，重新构建会产生新的 BUILD_ID。

## 验收材料

[部署前目录 DOI](acceptance/baseline.json) · [本地三档实测](acceptance/local.json) · [公网三档实测](acceptance/live.json) · [独立实施审查](impl-review-3371-production.md)

| 视口宽度 | 官网首页 | 近作局部 | 团队页 |
| --- | --- | --- | --- |
| 1280px | [首页](acceptance/live-home-1280.png) | [三篇近作](acceptance/live-recent-1280.png) | [团队与目录](acceptance/live-team-1280.png) |
| 390px | [首页](acceptance/live-home-390.png) | [三篇近作](acceptance/live-recent-390.png) | [团队与目录](acceptance/live-team-390.png) |
| 320px | [首页](acceptance/live-home-320.png) | [三篇近作](acceptance/live-recent-320.png) | [团队与目录](acceptance/live-team-320.png) |

[首页实施记录](home-3371-impl.md) · [团队页实施记录](team-3371-impl.md) · [发布模式测试记录](test-3371-impl.md)
