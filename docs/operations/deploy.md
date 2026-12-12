# 单服务器发布与重建

适用 Linux x86-64 单机。项目应用由 systemd 管理，PostgreSQL 17 和公开阅读用的 Nginx 代理由 Docker Compose 管理。下面命令供已获授权的操作员在全新演练实例上执行，示例名为 `notebook-dr-source`。现网的 unit、端口、数据库卷、私有卷和发布树均另有归属。现场共用主机时，先核对容器、监听端口、目录规范路径、实际挂载，以及回环应用端口与 SSH 编辑入口。云写入、停写和切流须由负责人确认。

## 制作发行包

在与目标 Ubuntu 兼容的 x86-64 Linux 构建机安装满足 `package.json#engines` 的 Node、npm，以及 Git、Docker、Python 3.10+、GNU tar 和 coreutils。先拉取并核准目标 PostgreSQL 17、Nginx 镜像，记录实际镜像 ID 与来源。准备一个此前不存在的输出目录名及可写的上级目录，预留安装、构建、离线镜像和副本所需空间。干净 Git 导出只包含应用所需的源码、配置、脚本、public 和锁文件。构建过程为动态页使用本地临时配置；如需要连接数据库，只给 `NOTEBOOK_BUILD_DATABASE_URL` 提供隔离的回环测试库。

```bash
set -euo pipefail
export PG_IMAGE=postgres:17.11-alpine NGINX_IMAGE=nginx:alpine
commit=$(git rev-parse HEAD)
bash ops/release/build.sh "$commit" "/mnt/release-output/$commit"
cd "/mnt/release-output/$commit"
sha256sum -c SHA256SUMS
```

第一次制作需要取得锁文件中依赖和所选镜像。输出的 `release.json` 记录源码提交、锁文件与应用包摘要、平台、实际 Node 版本、镜像版本、源引用、内容 ID 和发行专用标签。`app.tar.gz` 内含 Linux Node、npm、应用运行与 CLI 依赖、构建结果、Payload 配置、迁移和首管理员脚本。离线制品按镜像 ID 保存。在目标端先核对来自独立渠道的摘要，再执行 `python3 templates/images.py load "$PWD"`。脚本拒绝带命名标签的归档及本机同名异版的发行标签，加载后逐个对不可变 ID 运行无网络、只读的版本检查，两项均可启动才建立本站专用标签。将 release.json 的 images.db.ref、images.proxy.ref 分别填入 compose.env 的 PG_IMAGE、NGINX_IMAGE。将完整发行目录、这份手册与恢复手册一并复制到受控离机介质，从另一可信记录核对 `SHA256SUMS` 自身摘要。后续恢复使用已验证的同一份制品。

方案实施尚未提交时，可在 Git 仓库中执行 `bash /path/to/candidate/ops/release/build.sh --candidate "$commit" /new/output`。应用仍来自指定提交，模板取自该候选目录并逐文件计算摘要，清单标记 `candidate`。未提供两个镜像参数时只生成本地应用验收包。正式发布入口要求模板与提交一致、两个实存镜像均可离线归档。每版只向新的输出目录发布。

## 既有站首备与旧版发行采集

现网采用 `current/app` 与 `current/runtime` 同级布局，配置在 `/srv/notebook-for-new/shared/app.env`，附件根在 `/srv/notebook-for-new/uploads`，PostgreSQL 使用实际容器的专用持久卷。首次备份前，先核对真实 unit 的 MainPID、工作目录、可执行文件、current 规范路径、PG 容器与卷、实际上传目录。保留现场目录及已运行的应用与镜像。制作第一批备份可直接沿用现有实例。保管原密钥、运行配置及附件，通过恢复手册另行安排停写和一致快照。

获准从现有实例导出程序、准备好足够的仓库外受限介质时，在与目标兼容、具有只读源文件及 Docker 查询能力的维护会话执行以下命令。该操作会向新输出目录写离机发行材料，亦需要授权及空间。云上本轮仅获只读核对授权。下面以本地旧站演练复制实例为例，应用安装路径和容器标识由操作者从同一实例读取。

```bash
set -euo pipefail
bash ops/release/capture-installed.sh /srv/notebook-dr-source notebook-dr-source.service \
  /mnt/release-output/installed-first-copy "$source_db_container" "$source_proxy_container"
```

脚本前后检查运行进程和 current 均指向同一安装版本，按允许的应用路径采集 `app/`、`runtime/` 和原运行容器使用的镜像 ID，排除站点 env、凭据文件、上传内容和构建缓存。发布目录应已由管理员设为不可变。特殊定制配置或硬编码敏感内容需由维护者在导出前核查。清单只记录真实安装标签和采集内容摘要，Git 提交填 null。恢复时选独立的 `notebook-dr-target`、独立库和上传根，使用旧目录结构与采集到的 Node 启动入口；归档的 release.json 放入目标版本根。恢复备份中的库时直接验证迁移状态和原账号。首次建管理员及空库迁移只用于下节的全新源站。

## 空机演练

1. 使用独立 Linux 用户和实例目录。管理员创建不对其他账号开放的 `/etc/notebook-dr-source/`、`/srv/notebook-dr-source/{releases,shared}`，以及独立空的 `shared/{private-uploads,pgdata}`。实际路径、uid/gid、空闲端口与容量须对照当前机器。数据卷内的文件归相应数据库进程和应用用户。共享主机不得复用其他站点的这些目录。
2. 核对外部可信摘要后，将已验发行包解包至新的 `releases/<id>/`，保留同级 `release.json`，使普通服务用户能读取 app 树并执行所需程序。封装时采用私有权限；安装者需要为专用服务组赋予读和目录遍历权。为该用户提供可写的 `app/.next/cache` 和 `shared/private-uploads`。应用代码、发布树与 current 由管理员维护。初装空实例的 `/srv/notebook-dr-source/current` 指向相应版本根。已有站点先检查旧版与 schema 兼容性并取得切换授权。
3. 将 `templates/` 安装到 `/etc/notebook-dr-source/templates/`，按两份 env 样例创建 `/etc/notebook-dr-source/compose.env` 与 `/etc/notebook-dr-source/app.env`。前者写入新实例的回环端口、独立数据库名、角色、数据目录和 PG 密码文件路径。把强随机 PG 密码保存至该文件，并将 URL 编码后的同一值写入 app.env 的 DATABASE_URL。生成本站独立的 PAYLOAD_SECRET 并分开保管；从备份恢复时使用原密钥。同一个 APP_PORT 值分别写入 Compose 的 APP_PORT 和应用的 PORT。秘密文件仅供授权用户和对应服务读取。
4. 空机已装 Docker、Compose、systemd，并已导入清单中的基础镜像时，按以下顺序就绪、迁移、引导、启动。执行 CLI 时使用与站点相同的环境文件、运行用户和当前制品里自带的 Node/npm。以下示例在本机 root 管理会话中运行， `site_user` 是预先建立的专用用户。每个一次性 systemd 命令必须检查退出码，失败后暂停。将 GUIDES_ADMIN_EMAIL 及至少 12 字符的 GUIDES_ADMIN_PASSWORD 写入权限为 0600 的临时 first-admin.env，成功后由操作者移除。如果账号库已有用户，直接使用既有管理流程。

```bash
set -euo pipefail
instance=notebook-dr-source
site_user=notebook-dr-source
config="/etc/$instance"
app="/srv/$instance/current/app"
dc=(docker compose -p "$instance" --env-file "$config/compose.env" -f "$config/templates/compose.yaml")
unit="/etc/systemd/system/$instance.service"
candidate=$(mktemp)
trap 'rm -f -- "$candidate"' EXIT
sed -e "s/@INSTANCE@/$instance/g" -e "s/@SITE_USER@/$site_user/g" \
  "$config/templates/notebook.service.in" > "$candidate"
# Existing unit files and unit aliases require an explicit operator review.
if [[ -e $unit || -L $unit ]]; then
  [[ ! -L $unit ]] && cmp "$candidate" "$unit" || exit 1
else
  [[ $(systemctl show "$instance.service" -p LoadState --value) == not-found ]] || exit 1
  (set -o noclobber; umask 022; cat "$candidate" > "$unit")
fi
systemd-analyze verify "$unit"
"${dc[@]}" config --quiet
"${dc[@]}" up -d --wait db
run=(systemd-run --quiet --wait --pipe --collect --uid="$site_user" --working-directory="$app"
     --property="EnvironmentFile=$config/app.env" --setenv="PATH=$app/runtime/bin:/usr/bin:/bin")
"${run[@]}" "$app/runtime/bin/npm" run payload -- migrate
"${run[@]}" --property="EnvironmentFile=$config/first-admin.env" "$app/runtime/bin/npm" run bootstrap:admin
systemctl daemon-reload
systemctl enable --now "$instance.service"
"${dc[@]}" up -d proxy
```

Compose 对两个镜像采用本地加载策略，并将数据库仅绑定在宿主回环。应用本身也仅绑定回环。代理模板默认在宿主回环监听独立端口；如有外层 HTTPS 网关，可在原有 TLS 入口后接入该代理，并由网关将 Host 设置为原始公开主机名（含非标准端口），将 X-Forwarded-Proto 覆写为 https。正式对外开放前核对证书、绑定地址、防火墙和外层转发，取得相应授权。公开页面及 `/api/media/file/` 允许 GET、HEAD。浏览器实际打开公开资料时可同源 POST 到 `/api/resource-views/<资料编号>`，该入口只累加浏览次数。未启用 JavaScript 时可同源 POST 到 `/appearance` 提交明暗偏好。公开请求只会向上游传递值为 `light` 或 `dark` 的 `reading-theme` 显示偏好；该表单响应只可设置同名偏好。其他 API、登录、后台、预览、馆藏录入和编辑入口受限。公开代理发给应用的请求不携带来访者的会话凭据。馆藏原件的 `/api/resources/file/` 亦受现行代理限制。内部编辑经受控 SSH 隧道直达回环应用端口。

### 区分公开阅读与组内直达

应用只监听回环。所有公网流量必须经过此版本的阅读代理。模板在 server 层固定写入 `X-Notebook-Public: 1`，不转送来访者自报的同名值。普通页面、RSC 和预取须继承同一组转发头。若在 location 单独设置请求头，务必核实整组继承仍符合要求。不要让两个入口共享缓存的页面或 RSC 响应。

Next.js 分段预取的缓存键同时依赖 `Next-Router-Prefetch`、`Next-Router-Segment-Prefetch`、`Next-Router-State-Tree` 和 `Next-Url`。保留这些路由头，检查浏览器在资料页停留时没有重复的 `_rsc` 重定向。不要为修复预取而开启请求头全量透传。

应用收到标记时收起受限链接，缺少标记时沿用组内导航，未登录的组员仍可通过受控隧道登录。直达者主动带标记只会减少展示入口。代理限制、用户认证和内容读取权限独立生效。旧代理配新应用会误显组内链接。

## 从备份准备独立目标

新建 `notebook-dr-target` 的专用 unit、env、发布与 current、空的私有目录、数据库及所属卷。端口、数据库名、运行单元及目录要与源实例区分。按备份清单选用对应发行布局。此时只启动目标数据库，应用 unit 保持停用，跳过空机演练的迁移和首管理员步骤；以恢复工具核对目标身份、库与文件均为空后，从同批备份恢复，再启动验证。具体命令和停写处置见[备份与恢复手册](recovery.md)。

## 验收和回切

先记录现有应用和代理的版本、配置摘要及回退位置。经授权切换时，先验证代理配置，按原托管方式重新生成并加载模板，核对运行中的配置与上游回环地址，再切换应用。只替换磁盘上的模板不会更新正在运行的代理。代理校验失败时保持旧版本。切换后任一入口异常，先回切应用，再按需还原代理，复查两条路径。本次入口标记无需迁移数据。

在下述一次性隔离环境中，使用同一组测试变量分别执行 `node --test tests/site-entry.integration.mjs` 和 `node ops/release/probe.mjs`。前者会创建测试资料。先在无公开条目的库中检查资料与指南均可浏览论文或返回首页。再核对同一构建下，公开代理的首页、团队、毕业去向、资料、指南和 404 都没有登录、档案及后台入口，直达仍有。浏览器从首页切到两份目录，检查客户端导航、移动菜单、深浅主题和返回来源。公开馆藏原件详情只提示当前入口无法下载，公开指南 PDF 仍可下载。上线后仅做获准的只读复查，不对正式站运行上述写入测试。

在仓库运行 `node ops/release/probe.mjs` 可执行以下双入口验收。先设置 NOTEBOOK_TEST_INSTANCE=disposable、GUIDES_TEST_BASE_URL 为隔离回环应用地址、NOTEBOOK_PROXY_URL 为独立回环代理地址，以及隔离的 GUIDES_ADMIN_EMAIL（以 @example.invalid 结尾）和 GUIDES_ADMIN_PASSWORD。测试创建临时角色账号、指南和 PDF，保留记录供复查。

在隔离库里分别检查两个入口，记录应用提交、包摘要、实例、源/目标端口、状态、内容标识和附件 SHA-256。公开代理应能读取首页、指南和已发布公开指南的 PDF，拒绝登录、后台、草稿预览和内容写入请求。携带浅色或深色偏好读取首页和资料页，核对 HTML 的 `data-reading-theme`；用普通表单提交另一主题后，跟随跳转核对首屏。经代理同源 POST 打开公开资料，读回资料核对浏览次数恰好增加一次、修改时间和内容保持原值；组内资料应返回 404，跨域来源应返回 403。用内部入口登录后，由编辑上传略大于 1 MiB 的有效 PDF 并保存草稿，管理员发布，成员下载核对哈希，再撤回并复查旧地址。代理配置的请求体上限为 1 MiB，应用对超出 20 MiB 的受支持文件应给出错误。重启专用演练应用后再次核对状态及原件。真实公网 TLS、真实机器重启、离机恢复和独立维护者接手分别记录。

日常升级前保存可恢复的数据与附件批次，复核发行文件、版本和镜像，确认是否继续使用同一 schema。通过独立迁移步骤后才让新应用使用新版本。保留原发布根和原数据。当旧应用兼容当前库时，可在授权窗口停写、核对增量后回指旧版本；不兼容时先在独立新库和空的私有目录恢复同批次，并由负责人核对备份之后的新增、撤回与权限变化。程序重启、健康探测和容器重建均不自动运行 seed、引导首管理员或降库。
