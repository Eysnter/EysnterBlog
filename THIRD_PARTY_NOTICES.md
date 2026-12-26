# 第三方依赖与素材

根目录 [LICENSE](./LICENSE) 适用于项目原创代码与文档。第三方内容保留原作者权利，**不因仓库公开而改用项目许可**。本清单用于说明边界，不代表已经取得每项素材的再分发或商业授权。

| 内容 | 位置 | 说明 |
| --- | --- | --- |
| Live2D Sherry 模型、贴图与物理配置 | `web/public/live2d/sherry/` | 保留 [模型作者说明](./web/public/live2d/sherry/Live2DModelreadme.txt)，使用前阅读限制与署名要求。 |
| Live2D Cubism Core | `web/public/scripts/live2dcubismcore.min.js` | 保留文件中的版权与许可声明，受 Live2D 自身许可约束。 |
| 音乐与封面 | `web/public/assets/music/` | 版权归各自权利人；展示使用不等于获得再分发授权。 |
| 插画、头像、背景与示例图片 | `web/public/assets/`、`web/public/images/`、`web/src/assets/` 等静态资源目录 | 保留现有素材；没有明确许可的资源不授予额外使用权。 |
| JavaScript / Python 依赖 | 各子项目依赖清单与锁文件 | 遵循上游包许可；安装或再分发时保留要求的声明。 |
| 纯真 IP 数据库 | `backend/data/qqwry.dat`（不随仓库分发） | 自行获取并遵循数据来源许可。 |

再次分发或部署前，请核对所使用素材的授权；不具备权限的资源应换成自有或已获授权的素材。请勿删除第三方文件中的作者与许可声明。

## 本地新增看板娘与光标

| 内容 | 位置 | 说明 |
| --- | --- | --- |
| 语核酱 LangCore 角色、rig.json 和 PNG 拆件 | `web/public/pio/langcore/model/` | Misakago，CC BY-NC-ND 4.0，只限非商业；原作者署名、来源及许可见 `NOTICE.txt`。 |
| 独立 Banana WebGL 播放器与适配器 | `web/public/pio/langcore/` | AGPL-3.0-only，原版 0.18.0，独立 iframe；精确版本对应源码、许可及构建说明位于 `source/`，适配器源码为 `player.mjs`、`frame.html`。 |
| 小椿芸动态光标 | `web/public/cursors/chunyun/` 与 `admin/public/cursors/chunyun.png` | 项目维护者提供并确认允许随本项目公开分发；其他用途以原权利人许可为准。见前后台资源目录的 NOTICE.txt。 |

## 背景壁纸布局参考

横幅、全屏 classic/hero 与覆盖透明的布局及默认参数参考 Firefly-hyde (https://github.com/Seasir-Hyde/Firefly-hyde)，基于项目现有 Shirone 壁纸组件独立适配。上游 MIT License，Copyright (c) 2024 saicaca；Copyright (c) 2025 CuteLeaf。保留许可全文见 [Firefly-hyde MIT license](./docs/licenses/Firefly-hyde-MIT.txt)。未引入上游壁纸、视频或其他素材。 文章视频外观亦参考其 `src/styles/markdown-extend.styl` 的居中、0.75rem 圆角、1.25rem 上下间距及最大宽度 100% 的 iframe 规则；四种视频语法和播放器行为仍为本项目已有实现。

## 设计预览品牌图标

部分社交品牌图标在设计预览中以 SVG 内联渲染，来源为 [Font Awesome Brands](https://github.com/FortAwesome/Font-Awesome)（Dave Gandy / Fonticons，图标数据由 `@iconify-json/fa7-brands` 提供），许可为 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。图标路径几何未修改；仅适配 SVG 的展示尺寸及当前颜色。品牌商标权不因该图标许可转移。

## 原生访问统计

浏览器路由监听与明确事件标记的部分实现适配自 [Umami v3.5.1](https://github.com/umami-software/umami/tree/4ec811d74d063710dc8f1785b629e8f02fe2c92b)，MIT，Copyright (c) 2022 Umami Software, Inc.；保留 [完整许可证](./docs/licenses/Umami-MIT.txt) 和 [确切源码及改动说明](./docs/licenses/Umami-tracker-notice.md)。不使用上游服务器或仪表盘代码，不向 Umami 服务传输访客数据。

独立可选性能指标使用官方 [web-vitals 5.1.0 标准模块](./web/src/vendor/web-vitals/README.md)，Apache-2.0，保留 [完整许可证](./web/src/vendor/web-vitals/LICENSE)；仅初次真实文档加载时按开关采集有限数值，不启用 attribution 版本或第三方服务。

## 前台上游代码与许可

前台清新风在 [Shirone](https://github.com/LyraVoid/Shirone) 及其上游 [Fuwari](https://github.com/saicaca/fuwari) 的开源代码基础上持续开发。相关 MIT 版权和许可全文保留于 [web/LICENSE](./web/LICENSE)；早期架构与视觉参考还包括 WitchBlog、FlatPaper 和 Firefly。更名不改变第三方代码的归属或许可证。

原始示例教程的逐篇来源、作品名称及版权说明见 [示例来源清单](./docs/licenses/upstream-example-provenance.md)。

## 海岛手账手绘图标

海岛手账交互图标使用现有的 [Naive Icons 1.18.0](https://github.com/guokaigdg/naive-icons) npm 依赖的命名组件，MIT，Copyright (c) 2026 Naive Icons。仅按页面语义导入所需图标，保留 [完整许可](./docs/licenses/Naive-Icons-MIT.txt)。

## 独立聊天室参考

聊天室界面、WebSocket 消息契约、房间和同步电台逻辑参考 [LengxiQwQ/lengxiqwq-site (matrix-client-login)](https://github.com/LengxiQwQ/lengxiqwq-site/tree/matrix-client-login) 的公开代码，包括 `chat-worker/` 和 `src/components/pages/chat/`。上游 MIT 许可全文见 [LengxiQwQ site MIT license](./docs/licenses/LengxiQwQ-site-MIT.txt)，保留 Copyright (c) 2024 saicaca 与 Copyright (c) 2025 CuteLeaf。本网关、存储与后台管理为本项目适配与实现，不依赖原作者私有 VPS 网关。未因此引入原站的私人聊天记录、未授权头像贴纸壁纸、音乐或访问凭据；相关资产仍须按各自权利和授权范围处理。
