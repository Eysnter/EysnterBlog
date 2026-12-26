# 海岛手账：壁纸及导航位置

## 参考代码

参考 [Aemeath（朝朝听雨）](https://github.com/Jarvis0227/Aemeath) 本地源码，MIT 代码许可；本实现保留 Eysnter 的独立 React/Astro 与共享 CMS 结构，未复制第三方角色或壁纸图片。

- `src/components/features/HomeWallpaperDecor.astro`：中心手账纸卡、书签、贴纸锚点。
- `src/styles/home-wallpaper-decor.css`：卡片与标题等错峰入场。
- `src/scripts/home-wallpaper-decor.js`：进入状态、拖动边界、页面切换清理。
- `src/scripts/wallpaper-carousel.js`：先加载下一张、切换完成后保留当前与上一张、后台标签暂停。
- `src/config/backgroundWallpaper.ts`：桌面/移动图片列表、壁纸展示模式。

## Eysnter Blog

- `web/src/components/island-journal/IslandWallpaperHero.tsx`：扉页、轮播、贴纸、纯享。
- `web/src/components/island-journal/island-wallpaper-enhanced.css`：纸卡、书签、错峰动画、纯享与减弱动画。
- `web/src/layouts/IslandJournalLayout.astro`：在壁纸与文章正文之间放置独立导航；保留原 Swup 路由。
- `island.wallpaperNavPosition`：wallpaper（悬浮壁纸上方，旧配置默认）或 content（文章上方粘性纸卡导航）。
- 后台海岛外观配置与工作台均可改导航位置；壁纸仍由既有桌面/移动列表提供，避免改变用户已有图集。
- 八枚原创动物贴纸源文件位于 `web/src/assets/island-stickers/`，可随项目分发。用户提供的三个日本素材站仅作风格参考，未分发原素材。

## 验收脚本

`web/scripts/island-wallpaper-nav-smoke.mjs`、`web/scripts/island-wallpaper-experience-smoke.mjs`，使用候选前台端口，隔离真实数据写入、外部媒体请求，轮播使用本地测试壁纸。

## 本地 Aemeath 复刻对照模式

- 后台海岛样式增加“本地朝朝听雨参考素材包”开关，开启仅在 localhost/127.0.0.1 且私有清单存在时生效；关闭恢复原有 Eysnter 壁纸和原创动物贴纸。参考包文件位于 web/public/_reference-aemeath/（Git 忽略）。不要将包含该目录的本地 dist 提交或上传到公开服务器。素材版权独立于 Aemeath 的 MIT 源码许可，公开发行前换为有授权素材。
- 本地参考首张为用户截图的 wallpaper-30.webp，玻璃扉页、人物贴纸、便签、书签、透视壁纸与分离导航独立实现。
- web/src/components/island-journal/IslandDisplaySettings.tsx 和 island-display-settings.css 为访客面板；island-display-prefs.ts 使用局部 localStorage+cookie 持久化访客设置，不写站长配置，互不覆盖其他访客。壁纸结构变化同文档 Swup 刷新。
- 独立字体包 public/fonts/island-wenkai：来自本地参考项目的 LXGW WenKai Screen 网页字体包，保留 MIT 与 OFL 许可证。
- 回归测试 scripts/island-aemeath-reference-smoke.mjs 需本地参考包存在，使用独立候选端口，禁止写入及媒体请求。

## 独立首页开屏过场

参考 Aemeath 的 `HomePortfolioIntro.astro`（CSS 原版节奏，许可证见 `aemeath-intro-upstream-LICENSE.txt`）和 `home-portfolio-intro.js`。海岛使用 `IslandPortfolioIntro.tsx` 独立 React 过场、`island-portfolio-intro.css`、`island-intro-options.ts`，首次打开首页播放一次，同标签页回访不重复；选择角色或横幅时立即预览。Esc/跳过、选项关闭、离开页面及减少动画偏好均能清理覆盖层。五角色、上下两组与移动专用横幅为本地原参考包中的静态图，不得随公开版发布。回归测试 `web/scripts/island-portfolio-intro-smoke.mjs`。

## Eysnter 原创视觉与界面语言

参考素材包仅提供本地壁纸以及开屏角色/横幅。首页玻璃卡、动物贴纸、导航、访客偏好面板统一使用 Eysnter 海岛的奶油纸色和主题强调色，开屏文字更换为海岛/手账，动画时序保留。导航按正文 1360px 版心布局，桌面中区使用对称网格，长语言文本在窄屏收紧间距。四种访客语言独立持久化，覆盖前台主要系统界面、首页、共用侧栏与页脚；文章正文、站主填入的信息和自定义菜单名称保持原文，不自动翻译内容。

回归脚本 `web/scripts/island-own-ui-language-smoke.mjs`：校验头像区和工具区之间的导航居中、原创插画路径、壁纸保留、四种语言切换及刷新持久化和移动端边界。
