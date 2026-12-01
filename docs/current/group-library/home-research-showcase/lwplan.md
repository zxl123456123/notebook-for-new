# 实施方案 L1 · 2026-11-30

目标、页面状态、授权与验收采用 R2 和 H1。用户要求连续推进到实施完成。旧页面读取模式为默认；显式 RESEARCH_SHOWCASE_MODE=published 两页一起切换。

- 后台包维护 src/collections/ResearchWorks.ts、ResearchDirections.ts 与共享约束、src/payload.config.ts、src/globals/TeamProfile.ts、迁移、生成类型与 import map。slug research-works 与 research-directions。论文字段 title、shortTitle、summary、year、venue、url、sourceKey，方向字段 title、summary、sortOrder、featuredCount、entries（work、summaryOverride）、sourceKey。Payload 版本化集合、仅编辑者拟稿管理员发布，公众无法请求草稿。事务内序列化涉及引用变动与撤回/删除的写请求，发布与恢复复核引用，保护公开和当前草稿，历史引用不妨碍清理。新模式下旧全局成果字段服务端拒绝变更，简介、成员仍可编辑。迁移只增加结构。
- 展示包维护 src/app/(site)/ 首页、about、研究展示组件、CSS 和读取函数，及授权的方向预览路由 /research-preview/[id]。可配置后台 admin.preview 指向该路由。getPublicResearchDirections()/getPublicWorks() 分别映射有序关系及唯一公开论文目录，取全分页；预览只叠加指定方向待发布版本并提示草稿论文。原模板方向和插画在旧模式保留；新模式移除重复入口且保留定位、成员与资料入口。参考本机 directions-preview.html。
- 导入包维护 scripts/seed-research.ts、npm 入口和独立的数据映射。优先处理旧已发布成果与待发布草稿，稳定 sourceKey，规范化 DOI、URL 复用已有记录，旧全局数组为空时对账静态回退的 12 篇；人工冲突保留并输出记录。已有手改不覆盖、重跑不重复、不自动发布。切换前输出与旧稿/公开差异，对账未清则不宣布可切换，回退保持新数据。
- 协调者在独立 PostgreSQL 验证迁移、预填、发布、权限、切换与防误删，npm 类型检查、构建和浏览器宽窄屏；审查者独立复查，修复后回归。新增仅局部测试；不触碰正式库、不提交。部署说明覆盖备份、旧写入冻结、回退与再次对账。工作包限制为上述路径；不新增通用页面搭建器。
