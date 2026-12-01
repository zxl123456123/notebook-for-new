# L1 公开目录与预览实施记录

版本依据为 lwplan.md 的 L1、独立评审 PASS 和用户“确认实施开始吧”。本工作包负责四个实现文件。

| 位置 | 变更 |
| --- | --- |
| `src/app/(site)/components/research-catalog.ts` | 内置方向从种子 sourceKey 得到绿、蓝、紫、琥珀色标，人工创建的方向按持久数字 ID 选择 teal 或 slate。保留详情使用的方向简介。公开列表与预览的展示对象移除旧的精选数量、论文摘要；仅草稿可见的论文向组件传递待发布标志并省略 URL。 |
| `src/app/(site)/page.tsx` | 发布模式下并行取得全部公开论文和方向，使用既有请求级缓存，向 ResearchHome 传递 papers 和 directions。既有旧版入口仍走原分支。 |
| `src/app/(site)/research-preview/[id]/page.tsx` | 先校验目标 ID、编辑权限和方向存在性，再读取公开论文全集；按目标 ID 初始化预览。 |
| `src/collections/ResearchDirections.ts` | 后台隐藏历史精选数量，保留原必填、默认值及校验。更新关联顺序及编辑用简介的文案。既有数据继续保存在原字段。 |

## 本轮验证

- 使用项目已安装的 TypeScript 解析并转译四个模块，以内存 Payload 夹具执行实际公开查询、方向映射、首页、草稿预览入口和后台集合字段断言。覆盖来源键与数字 ID 不一致、方向改名及调序、人工方向、空方向、多方向复用同一论文、未归属论文、年份排序、预览鉴权及非法 ID。Node 断言脚本退出 0。
- 增补实际序列化草稿对象断言：私有预览中的草稿论文 URL 被省略，公开论文 URL 保留；公开全集仅含公开记录。退出 0。
- 本轮四个文件的 `git diff --check` 与暂存差异检查退出 0。数据包未提交或变更数据库。本工作包含夹具验证，完整 Next 构建、权限会话及页面交互由主会话在展示包集成后验收。
- 验证工具路径枚举时，若干可选工具目录不存在，合并的目录探测命令曾返回 1；宿主附带的 Node v24.22.3 已实际运行并输出版本。默认 PowerShell Node 为 v22.23.1，完整应用测试应使用符合当前 package.json 引擎要求的版本。

回退时按 L1 撤销上述四处代码及对应展示调用，数据库无迁移。建议合并提交标题为 `feat(research): filter published papers by color-coded direction`。
展示包主要入口接入后，使用 Node v24.22.3 运行项目 TypeScript CLI 的 --noEmit --incremental false 全项目类型检查，退出 0。
