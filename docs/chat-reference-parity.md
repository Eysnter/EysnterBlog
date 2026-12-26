# 冷汐 matrix-client-login 聊天室功能对照（本地开发验收清单）

对照：`LengxiQwQ/lengxiqwq-site` 指定分支 `matrix-client-login` 本地只读副本，实际 `src/components/pages/chat/`、`src/pages/chat.astro`、`chat-worker/`、`public/chat-push-sw.js`、`public/site.webmanifest`、`docs/chat-gateway-migration-audit.md`、`docs/ai-assistant-admin-contract.md`。旧迁移审计文档不是在线服务可达性证据。未访问冷汐在线聊天室、真实用户资料、歌曲源、外部 Matrix 或 AI 服务；不复用凭据、商用版权素材或其私有内容仓。

| 指定分支已存在的能力/证据 | EysnterBlog 实现 | 验收状态/边界 |
|---|---|---|
| 独立沉浸聊天，桌面三栏/移动布局；`ChatApp.svelte`, `RoomPanel`, `ChatWindow`, `FocusChatShell`, `DefaultChatShell` | `web/src/pages/chat/index.astro`, `web/src/components/chat/ChatApp.tsx`, `chat.css`；双主题仅导航同一页面，侧栏可选 `chat-overview` | 原始独立入口四项浏览器导航测试已通过；此次增强候选需整体复验。布局不照搬博客侧栏。 |
| 聊天外观独立色相、壁纸/纯色/点阵/光晕、密度/字号；`chatAppearance.ts`, `chatConfig.ts` | `ChatApp.tsx` appearance prefs/`chat.css` | 自有资源、不要复制冷汐壁纸；前端类型检查通过，本轮最终候选需复验。 |
| 访客/站主与 Waline 身份；`ChatAuthModal`, `services/auth.ts` | 本站聊天身份、后台站主 JWT 安全移交 `chat-owner-handoff.ts`，`backend/app/services/chat_service.py`, `chat_public.py` | 本站与参考身份系统不同；保留用户自主登录，不连对方 Waline。 |
| 房间/在线、实时历史与分页、断线重连、提及/回复、撤回、编辑、置顶、已读/未读 | `chat_public.py`, `chat_service.py`, `chat_extensions.py`, `chat-api.ts`, `ChatApp.tsx` | Core 独立测试由负责组执行；代理对应精确路由、100条历史查询上限。最终实际双访客复验。 |
| Markdown/安全代码块、图片/灯箱、音视频/文件、贴纸；`ChatMarkdownContent`, `ChatImagePreview`, `ChatAudioAttachment`, `ChatFileAttachment`, `ChatVideoPreview`, `ChatStickerPicker` | `chat-rich.ts`, `ChatAttachmentPicker.tsx`, `ChatMessageExtras.tsx`, `chat_media.py`, `chat-proxy.ts` | 安全渲染，不自动下载远程图；本站附件内容验证与限制，13MiB总上传/12MiB音视频、私密鉴权、单 Range、PDF/TXT强制下载。没有引入对方版权表情素材。代理 mock 已通过。 |
| 投票、线程、消息活动/来源、表情反应、消息收藏/检索；`ChatPollCreateModal`, `ChatThreadView`, `ChatMessageActivityModal`, `ChatMessageSourceModal`, `ChatReactions` | `chat_extensions.py`, `ChatMessageExtras.tsx`, `ChatApp.tsx` | Core/UI负责组测试；代理精确 whitelist 已通过。 |
| 资料卡、头像、状态、在线用户详情与发言/活动统计；`ChatProfileModal`, `ChatUserDetailModal`, `ChatStatsModal`, `ChatStatsFlowChart`, `chatStatsClient` | `ChatProfilePanel.tsx`, `chat_profile.py`, `ChatProfileAdmin.tsx` | 本站独立资料与 aggregate stats、受房间鉴权和本人/站主管理权限保护。参考头像裁剪/头像素材、细粒度统计观感不代表完全像素等价，需各组确认。 |
| 电台公共/私人播放、搜索、歌词、队列、投票切歌、历史、个人库、歌单与 R/L 同步；`MusicPanel`, `musicPrivate`, `MusicRotationModal`, `MusicHistorySection`, `MusicPlaylistsSection` 等 | `ChatRadioPanel.tsx`, `ChatRadioExtras.tsx`, `chat_radio.py` | 本站授权媒体和明确授权歌词，仅本地；无 QQ/网易云付费/受保护曲库抓取。代理支持 track_id 精确查找和房间内 UUID 点播/投票；不声明实际第三方流媒体联调。 |
| 双站 Matrix 互联、Matrix client login、状态与来源；`MatrixClientLogin.svelte`, `ChatInterconnectPopover`, `matrix-bridge.ts`, audit | `ChatMatrixAccountPanel.tsx`, `chat_matrix.py`, `chat_matrix_identity.py`, 独立 admin Matrix 配置 | 默认关闭，需管理员提供自有 homeserver / room / access token 或用户授权账号。Mock 安全验收由 Matrix 组确认；真实互联未连接。禁止 URL token、任意远程媒体、非受信上游。 |
| 文章/动态/友链/朋友圈/音乐分享卡及分享选择；`ChatShareModal`, `chatShareProtocol`, `ChatArticleCard`,`ChatMusicCard`,`chat-share-thumbs` | `chat-share.ts`, `ChatPublicSharePicker.tsx`, `ChatPublicShareLink.tsx`, `chat-rich.ts`, `ChatApp.tsx`；两主题原分享操作集成；`[EYS:share]` 严格同源草稿 | 16项 JS suite包含安全分享、稳定目标链接、代理及设备通知；公开文章精确URL，动态/友链/朋友圈/曲目使用真实稳定 ID anchor，分页/歌单定位，禁止自动发送/播放/外链加载。加密动态排除；没有稳定 ID 的条目降级页面入口。未复制对方远程缩略图或跨站分享协议，依旧可由用户手动分享普通链接。实际最终浏览器待验。 |
| PWA、系统桌面通知、离线 WebPush、仅提及/全部/关闭、权限、撤销与测试；`site.webmanifest`, `chatPush.ts`, `chat-push-sw.js`, `ChatProfileModal` | `chat.webmanifest`, `chat-push-sw.js`, `ChatDeviceSettings.tsx`, `chat-device.ts`, `chat_push.py` (model/API/service), migration d9 | 单一 `/chat/` scope，无请求缓存；设备主动 opt-in，本地系统通知仅后台连接时显示泛化提醒；离线推送独立默认关闭，真实启用必须安装可选 pywebpush、配置 VAPID 并本人主动订阅。固定 provider 域名、HTTPS、禁止跟随跳转/非公共DNS；拒绝私房，发送者/在线/过期/受限/非提及不投，撤销与失效清理。3项内存SQLite + mock 已通过；无实际外部发信。 |
| AI 汐铃账号与站长专属管理、配置版本/复原/模型试答、配额与任务；`AiAssistantAdminPanel.svelte`, `aiAssistantAdminClient.ts`, `docs/ai-assistant-admin-contract.md` | `ChatAssistantPanel.tsx`, `ChatAssistantAdmin.tsx`, `chat_assistant.py`, migration dA | 站长管理与独立可选、自有明确配置的 AI 模型; 默认关闭、没有接入冷汐私有 AI 服务或使用第三方模型额度。真外部功能需要用户授权配置。 |
| 浮窗 | `chatFloating.ts` 实际为 tooltip/卡片悬浮定位与键盘/指针关闭，不是全站浮动聊天窗；`ChatModal` 等为独立聊天内弹层 | 本站 `chat-ui.tsx` / 独立模态组件 | 不虚构参考有全站浮窗功能，未给博客额外常驻 WS。 |

## 可复现的本组验证

- `node --experimental-strip-types --test web/scripts/chat-proxy.test.mjs web/scripts/chat-share.test.mjs web/scripts/chat-device.test.mjs`：16/16 通过（包括 CSRF、HTTPS loopback/host、Bearer-only、URL 隔离、下载 Range、附件/MIME、新路由、实际 UUID、稳定公开 ID、明确授权和泛化提示）。
- `backend/tests/test_chat_push.py`：3/3 内存 SQLite/mock 通过，不写站点真实数据库、不向 provider 发信。
- `web/node_modules/astro/bin/astro.mjs check`：484 files，0 errors，0 warnings，21 hints。
- `deploy/chat-proxy-deployment.md` 对应说明位于 `docs/chat-proxy-deployment.md`；真实部署不在本轮授权内，模板同步 13MiB 和可选 push env。
- 最终集成浏览器、全套 MySQL 迁移、Matrix/AI/推送实际启用条件由 root 统一验收和报告。不要把 mock、参考文档或功能入口误称已上线或所有外部 provider 已通过。

## 2026-12-27 本地统一验收
- Python 聊天全套 73 项通过（Matrix 专项 25，电台 14，核心/管理 22；含资料、AI、通知、隐私与路由断言，计数含各自子集）。
- 同源代理、分享与设备 16 项，后台 69 项通过；Astro 484 个文件检查零错误并构建。
- 真实隔离 MySQL 从旧 12 张聊天表升级到 28 张；旧模拟数据、utf8mb4、索引、重复迁移/启动正常。已清理精确命名测试库。
- 最终候选真实 Chrome 双访客与 390px 手机：Markdown、实时编辑、讨论串、投票、已读、@、收藏、原创贴纸、图片预览、TXT下载、多附件、虚拟麦克风实际录音、资料与统计均通过；浏览器无运行错误。音乐与分享测试不自动播放。
- 站主后台真实 Chrome（网络完全隔离模拟）测试资料徽章、AI 提问配置及试答等界面通过。模拟 AI、Matrix 和 WebPush 结果不代表已接通真实外部服务。
- 本机前台 http://127.0.0.1:13471/chat/ 、后台 http://127.0.0.1:15173/chat-admin 已切换，API 18001 和首页/朋友圈/友链/音乐馆/仪表盘均 200。原 37 文章、6 友链、48 缓存、1 聊天身份、0 聊天消息与 1 站点配置均原样保留；71 表包含 28 张独立聊天表。切换前最新完整备份保留，旧前台构建可回退。
- 用户自有真实 Matrix 账户/邀请大厅、AI 服务凭据、VAPID 推送与授权电台源均为后续自主配置；默认关闭，不连接其他站点的私有服务器。未推送 GitHub、未部署生产。

 - 实际本地两主题友链、朋友圈、动态六组逐条分享草稿与稳定锚点定位也已通过，均未发送消息或播放音乐；浏览器测试拦截所有写请求，零聊天写入及零页面运行错误。
