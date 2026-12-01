# 项目目录与多人维护交付

2026-12-02。工作包 1，L1.1；工作树基线 `2fe1440`。已将 Git 跟踪的三个原型迁至 `prototypes/`，逐文件保留内容和层级。原型使用的私有资料仍由启动参数指定，原有忽略规则继续生效。根 README 已整理为功能概览、启动、目录导航及验证入口，文件上传与笔记收录的角色说明按当前实现区分。

- [原型新旧路径与历史预览](../../../archive/previews.md)保留八版预览地址及原有验收记录。
- [数据模型](../../../data-model.md#目录映射与后续持久导入)中的当前启动命令指向新位置。
- [团队协作与交接](../../../operations/team.md)描述个人开发环境、隔离测试、权限交接、离组撤权和接班登记。

## 本轮验证

| 检查 | 观察与退出码 |
| --- | --- |
| 文件与 Git 身份 | `git ls-tree -r --name-only HEAD -- work` 基线 37 项，逐项将 `HEAD:<旧路径>` 与 `git hash-object --path <旧路径> <新路径>` 比较，37/37 相同，旧位置均已移出。移动前后 Windows 原文件 SHA-256 也逐一相同。退出 0。 |
| 原型回归 | 在新路径运行 `node --test prototypes/du-group-studio/archive.test.cjs prototypes/du-group-studio/assistant-query.test.cjs`，8 项通过、0 项失败或跳过，退出 0。运行 Node 22.23.1，仅验证独立原型。 |
| 原型 HTTP | 新路径模块起回环临时端口，材料参数为公开示例目录。GET /、/index.html、/archive.html、/archive.css、/studio.webp 均返回 200，与对应的本地文件逐字节一致。GET /api/archive 返回 200 及目录数组。退出 0。 |
| 文档 | 根 README、预览索引与团队手册的 33 个本地链接及相关章节均存在，退出 0。历史回环地址按归档原样记录，本轮未逐一启动旧 UI。 |
| 工作区 | `git check-ignore work/private-archive/placeholder` 命中，`git diff --check` 退出 0。主工作区的 `docs/archive/2026-12-02/`、`docs/current/site-control-refinement/home-team-r2/` 及两处 `work/` UI 材料保持独立。本包尚未提交。 |

首次 HTTP 检查把归档服务的根路径误当书桌页，收到 200 后页面内容断言失败。按服务实现将根路径和 /index.html 分别与归档页、书桌页比较，复测通过。首次链接检查遇到并行建设中的 ops 目录，本包以文字标出脚本根并链接已有维护文档后复测通过。Git 提示 README 后续写入可能发生 LF/CRLF 转换。

如需回退目录包，在确认旧位置可写且不会覆盖其他文件后，按照相同的 37 项映射原样迁回并同步还原文档入口。正式站及数据库无需参与。建议提交说明为 `refactor(layout): organize historical prototypes and maintainer guides`。
