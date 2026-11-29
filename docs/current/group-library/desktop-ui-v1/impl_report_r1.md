# Desktop-LW-1.0 桌面验收记录

2026-11-29，按负责人对 [Desktop-LW-1.0](lwplan.md) 的授权实施。生产模式预览使用构建 `c8UgYTUQVer0gCjKjNrEw`。[首页](http://127.0.0.1:3311/) · [代表作目录](http://127.0.0.1:3311/about#work)

| 正式页面实拍 | 实测结果 |
| --- | --- |
| [首页 1440 × 900](acceptance/home-1440x900.png) | 横幅高 282 px，第三行底边在 733.17 px。与确认稿逐像素比对，RGB 像素一致。 |
| [首页 1366 × 768](acceptance/home-1366x768.png) | 横幅高 282 px，第三行底边在 731.55 px。最近三篇的题名、方向、年份及链接均完整可见。 |
| [目录展开态 1440 × 900](acceptance/papers-expanded-1440x900.png) | 初始仅首组展开。打开第二组并按确认稿取景后，六篇论文及另外两个收起组头均可见，最下方组头底边在 826.28 px。同尺寸截图与稿件的像素差异限于左侧章节导航选中项。 |

首页与章节导航的桌面样式在 `src/app/(site)/site.css`。共用论文行在 `components/team-works.tsx` 中分别渲染年份和说明，`components/team-works.css` 按桌面网格对齐，展开样式沿用原生分组状态。数据选择、发布及排序沿用现有实现。

## 本轮验证

- 构建目录 58 份源码与工作区逐一对照。Node 22.23.5 的 `npm run typecheck` 及 Next.js 16.4.6 的生产构建均退出 0。
- 在独立测试站运行 `node --test --test-concurrency=1 tests/archive-profile.integration.mjs`，退出 0；Node 统计 4 项通过。测试站使用独立数据库。
- Chrome 146 从正式页面截取上述三个视口，核对完整行、年份列、3.4∶1 栏宽、资源标题和图标。资源入口通过键盘分别到达资料、档案登录和指南。压缩横幅内的画布可见，拖动、播放、暂停和返回插画均可操作。目录鼠标开合、键盘切换、焦点及章节跳转通过。主会话复跑 `desktop-check.cjs --verify-only`，退出 0。
- 在 861、860 px 及已有窄屏宽度检查分界和字段阅读顺序。通过局部服务器渲染样本检查缺年份、缺期刊、缺链接和长文本；样本工具初次加载缺少对本地默认选集的依赖，补全后复跑退出 0。应用启动提示未配置邮件适配器。手机视觉优化和真机体验按约定后移。

实施前文件及可复跑的浏览器脚本保存于本机 `E:/Codex/work/notebook-desktop-lw1-qa/`。回退时对照 `before/src` 逐项撤回上述三个文件的本轮差异。建议提交信息为 `feat(site): refine desktop hero and publication layout`。
