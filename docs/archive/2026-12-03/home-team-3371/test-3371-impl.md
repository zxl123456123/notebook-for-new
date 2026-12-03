# 3371 发布模式测试工作包

本次修改 tests/research-published.integration.mjs。隔离 CI 站按空科研库、1 篇公开成果、4 篇公开成果的顺序建立样例。核对首页最近三项的身份及排序（同年按 ID）、方向与刊物、未关联论文，团队页完整四项及正式题名、访客和成员均无法读到草稿。保留编辑预览、不暴露草稿原文及禁止编辑者发布的断言。CI 的旧模式回归沿用 ops/ci/check.sh 第一个实例。

公开写接口拒绝缺链接的发布，本次以 HTTP 400 和空目录覆盖该契约。旧数据缺链接的显示分支可另用组件数据覆盖。验收用动态草稿 URL 校验编辑预览中的无链接行。

本工作包已在隔离工作树运行 node --check tests/research-published.integration.mjs、git diff --check -- tests/research-published.integration.mjs 并逐项核对实际 diff，均退出 0。执行集成测试、桌面及手机模拟、公网复核由协调者记录。

建议提交标题：test(research): verify recent works and full published catalog
