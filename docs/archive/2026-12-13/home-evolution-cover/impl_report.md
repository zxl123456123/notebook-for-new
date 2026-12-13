# 首页双峰与回放精修 · 实施记录

2026-12-13 · `codex/home-evolution-cover` · 基线 d52acb9 · [L1.1](lwplan.md) 摘要 F5871A54。用户对该版回复「授权开始吧」。本机生产构建 `IHMP53QOMWBDuAHbw8qN1`。人工观感待用户确认。

[首页](http://127.0.0.1:3487/) · [独立回放](http://127.0.0.1:3487/evolution) · [实页时间线短片](E:/Codex/work/home-evolution-cover-1213/home-motion.mp4) · [桌面](E:/Codex/work/home-evolution-cover-1213/home-light.png) · [深色手机模拟](E:/Codex/work/home-evolution-cover-1213/home-390.png) · [近景](E:/Codex/work/home-evolution-cover-1213/detail-dark.png)

## 实际差异

- `src/app/(site)/page.tsx` 与 `components/research-showcase.css` 将介绍和双峰并排，中文简介优先按标点折行。手机单列，近作沿用现有数据与筛选。新增 `evolution/page.tsx` 并在 `components/fitness-replay.css` 处理返回导航、狭窄宽度和大字号。原回放移到发布模式的独立页。
- `components/fitness-cover.tsx`、`components/fitness-cover.css` 与 `public/research/fitness-peaks.webp` 复用模型投影，在透明图加载后绘制两支真实亲子关系。底图 1520 × 680，212198 字节。单次时间线约 4.8 秒，减少动态时显示终态。整幅图与图注是同一链接。
- `components/fitness-scene.ts` 使用 160 段网格、切平面插值、侧光和主次等高线，减薄侧边并同步调整相机范围。实测软件渲染的 160 段桌面及手机模拟画布绘制中位数约 11.9 和 13.5 毫秒，192 段约 16.8 和 18.5 毫秒。按 L1.1 C 选择 160 段。像素同步测量包含读回开销。[场景记录](E:/Codex/work/home-evolution-cover-1213/C.md)
- `tests/archive-profile.integration.mjs` 与 `tests/research-published.integration.mjs` 增加路由回归。预览数据、临时脚本和运行依赖留在任务隔离目录。未对外发布，未提交或推送。

## 验证记录

WSL 运行目录为 `/home/zxl/home-evolution-cover-1213/site`，命令和原始输出在 [本地验证目录](E:/Codex/work/home-evolution-cover-1213)。以下最终检查均退出 0。

| 检查 | 观察与证据 |
| --- | --- |
| 独立安装与构建 | Node 22.23.5。npm ci 安装 373 个包。npm run build 包含 /evolution 路由，npm run typecheck 通过。[构建日志](E:/Codex/work/home-evolution-cover-1213/build.log) · [160 份运行输入逐文件 SHA-256 比对](E:/Codex/work/home-evolution-cover-1213/match.log) |
| 模型与投影 | node --experimental-strip-types --test tests/fitness-model.test.mjs 两项通过。单独复算 4 段共 260 个采样，760 × 340 坐标中最大单轴误差 0.004998。[独立复算](E:/Codex/work/home-evolution-cover-1213/D.md) |
| 数据和集成 | PostgreSQL 17.12 回环实例，bash ops/ci/check.sh 每轮独立空库。旧模式 22 项、发布模式 7 项通过，覆盖新页面入口、旧版直达 404。单独预览库先查空态，seed:research 后匿名列表仍为空，核对 ID 和来源后在本机依次发布 12 篇内置论文和 4 个方向，匿名页前三篇匹配。[集成](E:/Codex/work/home-evolution-cover-1213/ci-final.log) · [样例](E:/Codex/work/home-evolution-cover-1213/samples.log) |
| 首页 | Chromium 实页第 1.8、3.1、4.2 秒分别右、左、右领先，第 5 与第 7 秒图面逐像素一致。1440 × 850 和 1280 × 800 下首篇标题下沿约 683 和 631 CSS px。390、320 触屏模拟、慢加载、主题、筛选、简介与 DOI、键盘、前进后退、图和文字入口、开始前与播放中减少动态均已复核。[首页结果](E:/Codex/work/home-evolution-cover-1213/home-results.json) · [模拟点按](E:/Codex/work/home-evolution-cover-1213/touch.json) |
| 回放 | 测试暂停、继续、重播、跳代、查看第 1、9、12 代亲子点位、图例与连线、旋转、平移、缩放、返回及复位。Esc 后滚页 110 px。禁用 WebGL2 和近景丢失上下文均可使用等高线。两档手机模拟触控进入、旋转、捏合、双指平移和退出。[回放结果](E:/Codex/work/home-evolution-cover-1213/replay-results.json) |
| 放大与交付 | 320、390、640、768、900、1280 宽，200% 根字号，两页面复查页面宽度及内部溢出。实页动画通过浏览器时间线逐帧采样，ffprobe 检查 H.264、1440 × 850、30 fps、171 帧含静止尾段。[排版](E:/Codex/work/home-evolution-cover-1213/narrow.json) · [关键帧](E:/Codex/work/home-evolution-cover-1213/home-frames.png) |

## 返修与限制

- 第一版 320 px、200% 文字下回放被撑至 332 px，分数重叠且选择框截断。已让页头换行，收窄边距、限制选择框并按容器宽度改为单列统计，改用固定目标宽度复验。极窄屏大字号下旧近作列表会密集换行。未做真机手感验收。
- 首次启动的 WSL 预览进程随终端结束，改用独立会话后已从 Windows 复核。键盘复位首次比较包括焦点框出现差异，改为比较图面内边界后相同。一次模拟滑动后立即点按未产生 click，补录事件并在滚动停稳后复测 6 次均进入回放。切换时网络观察到 Next 导航预取取消，单独核对无 HTTP 错误。
- npm 报两个 esbuild-kit 包弃用及 esbuild 安装脚本提示，模型探针有 Node 实验性 API 提示，像素读回探针有 GPU 同步警告。WSL 进程检查有终端尺寸提示。Payload 测试未配置邮件适配器，CI 的拒绝访问和 400、409 日志对应预期负向用例。
- 已核对 Git 工作区、暂存区和新增文件。回退按 L1.1 先恢复首页调用，再撤本任务新增文件及对应断言，独立恢复回放场景差异。工作树和预览由主会话保留供验收。建议提交标题为 `feat(home): animate the evolution cover and move the full replay to its own page`。
