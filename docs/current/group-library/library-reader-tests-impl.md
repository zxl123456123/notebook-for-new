# 科研资料阅读与收录 · HTTP 集成测试实施记录

实施方案 LR-1.2 的工作包 C。馆藏和档案集成测试均要求专用的回环站点与管理员测试账号。

## 覆盖范围

- [馆藏测试](../../../tests/library.integration.mjs)验证已登录成员可跨账号查看中文笔记，双栏只展示当前关键词、主题与身份允许的资料，作者可修改本人条目。管理员可切换公开范围以及新增和改名主题。测试验证主题删除、客户端写旧代码、访客与普通账号修改主题均被拒绝。
- 馆藏测试同时验证空主题、旧代码请求、数字主题编号、双字段一致性、部分更新和清空主题。附件仍可通过旧 multipart 请求由编辑上传，管理员可上传 WebP，普通成员只能使用现有的详情与下载权限。测试核对原始字节、下载响应及列表排除附件的规则。
- [档案测试](../../../tests/archive-profile.integration.mjs)将图片上传夹具改为编辑账号，验证成员、编辑与管理员从旧上传书签进入各自页面。组会附件详情仍保留原件下载地址及包含页码、场次和锚点的返回地址。相册引用、并发公开、删除约束与团队资料测试继续作为回归覆盖。

## 实际核查

| 命令 | 结果 |
| --- | --- |
| `node --version` | 退出 0，使用 Codex 内置 Node `v24.22.3` |
| `node --check tests/library.integration.mjs` | 退出 0 |
| `node --check tests/archive-profile.integration.mjs` | 退出 0 |
| `git diff --check -- tests/library.integration.mjs tests/archive-profile.integration.mjs` | 退出 0，Git 提示 Windows 工作区换行符转换 |

本工作包未启动长期服务或写入既有演示数据。实际 HTTP 及数据库结果由协调者在新版隔离站用 `node --test --test-concurrency=1 tests/library.integration.mjs tests/archive-profile.integration.mjs tests/guides.integration.mjs` 统一运行和登记。浏览器与手机交互验收由实施方案对应环节记录。

测试增量仅在两份测试文件内。回退新实现时，配套回退针对主题接口、双栏路由及附件上传权限新增的断言，沿用原档案与团队资料回归。
