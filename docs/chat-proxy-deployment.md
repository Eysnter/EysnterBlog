# 独立聊天室 HTTP / WebSocket 部署边界

- 页面 /chat/ 使用一套独立视图，不随清新风或海岛手账切换。现有导航把聊天室加入友链下拉菜单，手机抽屉有入口。全页跳转，不让 Swup 替换不匹配的博客容器。
- 浏览器 REST 仅使用同源 /api/chat/...。Astro 对路径、方法、查询参数、Origin、Bearer 和内容类型做白名单校验，转发至服务端 BLOG_API_ORIGIN（开发默认 http://127.0.0.1:18001，容器为 http://api:8000）；不转发 Cookie、客户端提供的 XFF、任意跳转/地址。请求 JSON 64KiB、multipart 总 13MiB（图片/附件文件 5MiB，音视频 12MiB），响应不缓存；图片/音视频经过 MIME 白名单，文本与 PDF 强制下载，文件 Range 只允许单段。
- 本机页面默认 ws://127.0.0.1:18001/public/chat/ws；测试候选可给 Web 服务设置 BLOG_CHAT_WS_URL=ws://127.0.0.1:18009/public/chat/ws。仅 HTTP loopback 页面可使用 loopback 覆盖，生产默认相对 /api/chat/ws，HTTPS 自动选择 wss。凭据只通过首帧认证，不写 URL 或日志。
- 生产以 deploy/compose.yaml 新增 API 容器绑定 127.0.0.1:CHAT_WS_LOOPBACK_PORT:8000（默认18001，仅本机，若端口冲突需同步修改 .env 和 Nginx example 中的 upstream）。deploy/nginx.conf.example 的 exact /api/chat/ws 处理 Upgrade，转发 Host 与原始 Origin，其他 REST 继续交由 Astro。
- API 只允许部署配置中的 BLOG_CHAT_ALLOWED_ORIGINS；生产应为实际博客 HTTPS 域名。WebSocket 必须校验 Origin，不允许未经授权的跨站连接。
- 图片由后端验证/重编码后存入独立 chat-uploads 卷，BLOG_CHAT_UPLOAD_DIR=/srv/chat-uploads。禁止把该目录直接配置为静态 Nginx location；所有访问经过后端房间鉴权。备份/恢复时单独保留此卷。
- 不在 access log 留 token/聊天请求正文，Chat REST 和 WS 的 location 均关闭访问日志；绝不把 API 容器映射到 0.0.0.0。当前仅更新模板，不改变现用 Nginx、容器或线上配置。

- 站主跨窗口移交仅使用可信 BLOG_CHAT_ADMIN_ORIGIN（Compose .env 中 CHAT_ADMIN_ORIGIN，默认 https://admin.eysnter.cn）与原生 postMessage 精确来源、opener 和随机 nonce 校验。不要把站主 JWT 放入 URL。若站点安全策略设置了会切断 opener 的 COOP，保留现有安全策略并使用普通访客入口，直到采用受控的同源移交流程。

## 应用安装与通知

- `/chat.webmanifest` 和 `/chat-push-sw.js` scope `/chat/` 支持独立应用窗口。Worker 不注册 `fetch` handler，不缓存任何聊天 REST、消息、媒体或 token，不控制博客其他页面。
- 设备设置提供关闭／仅提及我／全部消息。已连接的标签页隐藏时才显示本地系统通知；通知内容仅泛化提醒，不显示昵称/正文/头像。
- 真正离线 WebPush 独立开关默认禁用。安装 `backend/requirements.chat-push.txt` 的可选依赖到 API 环境/镜像后，operator 生成自有 VAPID 密钥并配置 `BLOG_CHAT_PUSH_ENABLED=1`、`BLOG_CHAT_PUSH_PUBLIC_KEY`（无填充 Base64URL P-256 公钥）、`BLOG_CHAT_PUSH_PRIVATE_KEY`（pywebpush 支持的 VAPID 私钥）、`BLOG_CHAT_PUSH_SUBJECT=mailto:...`；Compose 模板对应 `CHAT_PUSH_*`。禁用或依赖缺失时公开 API 如实显示不可用。密钥不得提交仓库或出现在浏览器。
- 访客需自己在安全上下文的浏览器授权，并对当前公开房间主动订阅。私房间、本站未授权/已过期/被禁言阅读的身份不会向离线设备投递；显式撤销和 provider 404/410 清除订阅。后台只存设备能力地址与 WebPush 公钥/认证密钥，接口不回传地址/私密密钥。
- 仅固定浏览器推送服务 HTTPS 域名（Google FCM、Mozilla、Apple、Windows 固定域名）；禁止任意 URL、非公开 DNS 地址、代理环境重定向、HTTP 跳转和私有媒体。最多 12 个订阅/身份，最多 50 个候选设备/次，最多 8 个并发投递任务，测试通知限一次/30s；真实外部发送未执行，内存 SQLite + mock 发送器测试。生产首次使用需管理员配置与用户明确订阅后再独立验收真实 HTTPS、iOS 主屏幕模式和 provider 环境。
