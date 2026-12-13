# 首页双峰与演化回放 · 独立实施方案评审

2026-12-13 · `PEAKS-B1-1213` · 第 1 轮 · `review_target=lwplan` · [L1](lwplan.md) · 工作树 `codex/home-evolution-cover`，基线 `d52acb9`。

**REVISE**。L1 SHA-256 为 `EE6A5A41527738320633B4F31B6A99AC860F64E284BDE0F9A1E560BD36162F59`。需补齐独立预览库的样例发布步骤，再按 [B1](README.md) 复审。此项可在自动规划范围内修订。

## 阻断项

**D.2 与 D.3 的预览数据断开（静态推断，未运行验证）。** `lwplan.md:38` 在空预览库迁移后执行 `npm run seed:research` 并启动生产预览。`scripts/seed-research.ts:114` 和第 137 行使用 `draft: true` 新建论文和方向。`src/app/(site)/components/research-catalog.ts:74` 的公开查询限定 `_status=published`，`page.tsx:38` 后的近作列表由该查询提供，`components/recent-works.tsx:8` 仅保留关联这些论文的方向。按现有步骤，预览只覆盖空列表，缺少 B1 两个桌面视口的首篇标题、方向筛选、简介及原文入口证据。

建议在 D.2 明确由主会话在任务专用本地预览库先验空态，预填后通过 Payload 先发布示例论文，再发布关联方向。`src/collections/ResearchDirections.ts:20` 会核对关联成果已发布。按 `tests/research-published.integration.mjs:75` 的公开状态及关联关系准备样例，匿名核对首页三篇论文、可用筛选项和原文后再执行 D.3。保留 CI 的独立空库和既有数据公开规则。

## 其余核查

- **目标和范围**。A、B 对应 B1 的首页层次、单链接、一次播放和减少动态。C 独立处理全景及近景表现。D 将样稿时点、手机与桌面、交互降级及人工观感交给明确的验收人。未发现需用户重新取舍的范围问题。
- **实际路径**。`src/app/(site)/page.tsx:19` 进入发布分支，第 38 行为唯一页面挂载。`layout.tsx:10` 启用动态布局，独立页可复用模式判断与现有 `FitnessReplay`。其 `fitness-replay.tsx:73` 动态导入场景，保留原时钟、手势、等高线降级及销毁路径。场景现有 112 段和相机每 4 点采样与 C 描述相符，计划中的 192 可被 4 整除。
- **投影与可维护性**。独立以 Node 读取模型并代入 B 投影，四个子代在 760 × 340 图上的落点为 28 (521.3, 61.4)、30 (223.7, 150.8)、175 (240.0, 120.0)、227 (531.1, 46.1)。两支后续起点分别承接 30、28。底稿 SHA-256 与 L1 一致。沿用模型和单一完整回放，回退清单覆盖原挂载、样式、资源、路由、测试和场景。
- **验证情况**。`ops/ci/check.sh:97` 至第 101 行按模式运行方案列出的两个集成夹具。WSL 运行 `node --experimental-strip-types --test tests/fitness-model.test.mjs` 两项通过，退出 0。本轮仅评审方案。新路由、页面效果、生产构建、预览库和真机待实施后验证。

## 第 2 轮复审 · L1.1

2026-12-13 · `PEAKS-B1-1213` · `review_target=lwplan` · [L1.1](lwplan.md) SHA-256 `F5871A546F9D1A928E32F02A95DB3121FB3994EA84713D374D8D58AC134A4B80`。

**PASS**。上一轮 D.2 的预览数据缺口已补齐。整版方案符合 B1，进入同版实施确认，须取得用户对 L1.1 的明确授权后开工。

- D.2 第 41 至 43 行区分 CI 空库和任务专用预览库，覆盖空态、草稿隔离、按来源和 ID 核对样例、先论文后方向发布、回读与中断续接。发布顺序符合 `ResearchDirections.ts:20` 的关联检查。实际发布须保留预填的有效原文链接及方向关联，供 `ResearchWorks.ts:14` 和方向校验使用。
- 用 Node 读取 `selected-papers.ts`、`scripts/seed-research.ts` 及 `publication-year.ts` 核对 12 篇论文、4 个方向，短题缺失 0。按年份降序和预填顺序得到「重叠变量的学习型分解」「汽油调合调度」「大规模全局优化的组合分解」，与 `research-catalog.ts:100` 排序及 `recent-works-list.tsx` 的短题展示一致，覆盖两个预期筛选项。命令退出 0。
- 复核整版 A 至 D 及回退步骤。首页和独立页入口、四段真实亲子投影、独立播放、完整场景精修及原有降级路径均能对应 B1。验证责任、运行环境及证据归属明确。WSL 复跑模型测试 2 项通过、0 失败，退出 0。本轮为方案复审，数据库操作、构建、集成、实页与真机效果待实施验证。
