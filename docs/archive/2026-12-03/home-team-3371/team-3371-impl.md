# 团队页工作包实施记录

2026-12-03，L1 团队页工作包，代码基线 1e2d04b。发布模式的人员、方向和目录按 3371 排列。研究目录复用已发布论文、关系、题名和已有可取消筛选行为。四个内置方向的研究问题由稳定 sourceKey 对应，新增方向使用自身名称、简介和后备配色。草稿仍经过原鉴权，旧模式沿用原章节顺序。

- 源码为 about/page.tsx、about/research-team.css、components/research-showcase.tsx 与 components/research-catalog.ts。
- 本轮 npm run typecheck 和 git diff --check 退出 0。已复核实际代码差异。
- 在 3371 归档的团队页结构上用 Chrome 对比归档与本次源码 CSS 的计算样式，1280/390/320px 四种卡片底色一致，桌面二列、手机一列，目录背景均透明，比较命令退出 0。此为独立样式核查；实际路由、隔离库及公网检查使用协调者的整站记录。
- 推荐提交标题为 feat(site): restore the 3371 research homepage and team catalog。回退边界为本次页面与组件的发布版本，未更改存储结构。
