# 首批研究页面数据与权限验收

2026-12-01，本地独立 PostgreSQL 17.12 (127.0.0.1:54389)；Payload 迁移及数据装载使用 Node 22.23.5；HTTP 检查使用主会话提供的最终构建，公开模式 3367，旧模式 3368。使用独立管理员、编辑及测试账号。

## 执行结果

| 项目 | 实际观察 | 退出码 |
| --- | --- | --- |
| 初始化、迁移 | 5 项迁移完成，Payload 报告未配置邮件适配器。 | 0 |
| 公开首页及团队目录 | 各有 13 行公开论文；重复归属仅一行并附两标签，无归属论文用空方向及缺失来源/年份占位，完整响应含 Next 内嵌数据不含测试草稿名及草稿链接。 | 0 |
| 草稿预览 | 对仅草稿方向，匿名 404，测试编辑会话返回 200；选中目标草稿方向，草稿论文带待发布提示且无原文链接。 | 0 |
| 旧模式集成 | 本地串行运行 archive-profile、guides、library，17 项通过，0 项失败或跳过。 | 0 |

在仓库根目录执行以下命令；加载脚本、账号凭据和隔离库保存在 E:/Codex/work/site-control-refinement-l1-qa，而非源代码目录。

```powershell
. E:/Codex/work/site-control-refinement-l1-qa/load.ps1
python work/site-ui-audit-20261201/l1-http-qa.py
node --test --test-concurrency=1 tests/archive-profile.integration.mjs tests/guides.integration.mjs tests/library.integration.mjs
```

日志在隔离目录中的 migration.log、http-qa.log、regressions.log。首次构造测试编辑账号时，无用户上下文的创建请求被账号钩子拒绝（403）；改用隔离管理员身份创建后成功，未改动应用权限。测试只涉及本地实例，真机与部署不在此记录范围。
已用管理员身份编辑自建方向的名称和顺序并重新保存，首页排序变动、tone 与已有精选字段值保持稳定；随后恢复测试方向，断言退出 0（rename.log）。边界检查结束后回收本轮 3 个临时方向、2 篇论文及所有测试成员/编辑账号，保留隔离管理员与公开基准，cleanup.log 退出 0。重新请求 3367 首页和团队目录均为 12 行公开论文，首页仅 4 个正式方向，未见 QA 夹具标记。
