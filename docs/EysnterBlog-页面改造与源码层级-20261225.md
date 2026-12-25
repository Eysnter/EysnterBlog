# Eysnter Blog · 近期页面改造与源码层级说明

> 编制时间：2026-12-25（北京时间）  
> 对象：正式本地项目 `D:\博客\EysnterBlog-phase1`  
> 时间范围：2026-12-22 至 2026-12-25，以 12 月 21 日的提交 `c25a2f2` 为对照；同时覆盖 12 月 23、24 日已提交代码及当前未提交源码。  
> 用途：开发交接、后续重构、发布版本整理、定位页面与组件代码。不是未经筛选的源码或数据库导出。

## 1. 阅读指引与版本边界

- **前台**：Astro + Svelte，公开页面由 `web/src/pages/` 提供；统一布局、组件和 Markdown 扩展位于 `web/src/`。
- **管理后台**：React + TypeScript + Vite，路由集中于 `admin/src/App.tsx`，页面在 `admin/src/pages/`，可复用工作台与编辑器部件在 `admin/src/components/`。
- **后端**：FastAPI + SQLAlchemy + MySQL，`backend/app/api/v1/` 为接口，`services/` 为业务，`models/` 与 `schemas/` 为存储及接口模型；媒体走兼容 S3 对象存储。
- **本地入口**：前台 `http://127.0.0.1:13471/`；后台 `http://127.0.0.1:15173/`；API 18001；本地数据库 15316、对象存储 19001（内部服务）。
- **线上入口**：`https://blog.eysnter.cn/`、`https://admin.eysnter.cn/`。12 月 25 日凌晨上线的是高级统计后台；当天上午完成的公开仪表盘 V2 与 7 种新组件是最新本地改动，本文不宣称已上线。
- **Git**：12 月 23 日 `4e73fcf`（组件、看板娘、光标、友圈）；12 月 24 日 `93ad476`（可视化工作台与文章编辑器）。远端已确认的历史同步分支为 `phase1`；当前工作区分支和 HEAD 以附录实时读取结果为准。未经提交的改动不能当作已推送。
- **开源发行候选**：另有 `D:\博客\EysnterBlog-release-v0.1.0-beta.1`，不是本文件统计的工作树，不能假定已同步今天的全部功能。

## 2. 当前网站页面层级

### 2.1 访客侧（前台）信息架构

标识：★ = 此轮改造的主要页面或受共享组件/统计影响的页面；○ = 已存在的相邻路由，列出以便定位，不代表全部重新开发。

~~~text
Eysnter Blog
├── ★ 首页 /（分页由 [...page].astro 处理）
│   ├── 顶部导航、分类条、横幅、全站背景
│   ├── 左/右侧栏（页面组件工作台定义）
│   └── 文章列表
│       ├── 文章卡片：标题、摘要、分类、封面、日期、阅读量
│       └── ★ /posts/:slug/ 文章详情
│           ├── 文章元信息 / Markdown 正文 / 图片或视频
│           ├── 目录（树状结构 / 阅读进度）
│           ├── 上一篇、下一篇及关联内容
│           └── 页面专属组件与全站组件
├── ★ 文章分类 /categories/、标签 /tags/
├── ○ 归档 /archive/、系列 /series/、系列详情 /series/:slug/
├── ★ 友人账 /friends/
│   ├── 本站友链名片、申请须知、申请进度、友链分类/标签
│   └── ★ 朋友圈 /circle/：好友 RSS 订阅、筛选、最新文章
├── ★ 音乐馆 /music/
│   ├── 音乐概览、播放器、歌单与分类、最近歌曲
│   └── 共享播放状态（其他页面可使用独立唱片组件）
├── ★ 技能展示 /skills/
│   ├── 分类、熟练度、学习概览、项目关联
│   └── ○ /skills/:id/ 技能详情
├── ★ 站点仪表盘 /dashboard/
│   ├── 顶部站点身份、状态与日期范围
│   ├── 访问指标与趋势、周期汇总
│   ├── 热门内容、来源、热力图、设备、浏览器、地域
│   └── /analytics/ 为跳转别名
├── ○ 项目 /projects/、动态 /moments/、时间线 /timeline/
├── ○ 追番 /anime/、游戏 /games/、相册 /albums/ → /albums/:id/
├── ○ 关于 /about/、设备 /devices/、导航 /compass/、赞助 /sponsors/
├── ○ RSS /rss/、Atom /atom/ 及对应 XML
└── ○ 404、旧链接兼容与语言/永久链接路由
~~~

前台源码与路由对应关系（文件均相对正式项目根目录）：

| 路由 | 入口文件 | 主要改造 |
|---|---|---|
| 首页 / 分页 | `web/src/pages/[...page].astro` | 动态 DB 文章、页面级组件、可选卡片与阅读量 |
| 文章详情 | `web/src/pages/posts/[slug].astro` | 同步侧栏、目录、增强正文、元信息及上一篇/下一篇、公开阅读量 |
| 静态文章/兼容 | `web/src/pages/posts/[...slug].astro`、`web/src/pages/[...permalink].astro`、`web/src/pages/zh/posts/[slug].astro` | 相邻路由，按实际入口区分静态内容、DB 文章与兼容链接 |
| 分类与标签 | `web/src/pages/categories.astro`、`web/src/pages/tags.astro` | `TaxonomyIndexPanel.svelte` 及分类标签公共结构 |
| 友人账 | `web/src/pages/friends.astro` | 申请、站点名片、RSS 来源组件、头像漫游、跨页卡 |
| 朋友圈 | `web/src/pages/circle.astro` | 好友 RSS 内容流、来源筛选、活跃博主、收录说明 |
| 音乐馆 | `web/src/pages/music.astro` | 共享播放、专属卡片可跨页复用 |
| 技能展示 | `web/src/pages/skills.astro` | 技能导览与统计卡、资料卡统一样式 |
| 站点仪表盘 | `web/src/pages/dashboard.astro` | 自建匿名统计、7/30/90 天、适配主题、可复用统计组件 |
| 统计别名 | `web/src/pages/analytics.astro` | 302 跳转至 /dashboard/ 并保留合法 range 参数 |
| 关于 | `web/src/pages/about.astro` | 曾调整看板娘来源及对应源码信息；保留许可证要求 |

### 2.2 后台导航与页面结构

以下根据当前 `Sidebar.tsx` 与 `App.tsx`；可见导航共 5 组 28 个入口。部分路由仅超级管理员可访问，子页不重复出现在主菜单。

~~~text
后台 /login → /dashboard
├── 总览
│   ├── 仪表板 /dashboard                     Dashboard.tsx
│   ├── 访客分析 /visitors                    VisitPageAnalytics.tsx
│   │   ├── 概览
│   │   ├── 内容
│   │   ├── 行为路径
│   │   ├── 事件与漏斗
│   │   ├── 地域
│   │   ├── 性能
│   │   ├── 站点管理
│   │   └── 请求日志 /visitors/requests       VisitorAnalytics.tsx
│   ├── 实时日志 /live-logs                    LiveLogs.tsx
│   └── 个人资料 /profile                     Profile.tsx
├── 内容管理
│   ├── 博客文章 /md-files                    MDFiles.tsx
│   │   ├── 新建 /md-files/new                MDFileEdit.tsx
│   │   └── 编辑 /md-files/:id/edit           MDFileEdit.tsx
│   │       ├── 写作工作台：工具栏、源文编辑、实时预览、目录
│   │       ├── 双向滚动定位、分屏、全屏、仅编辑、仅预览
│   │       ├── 模板、表格、历史版本、草稿
│   │       └── 文章设置：基本信息 / 封面与排版 / 发布设置 / 高级设置
│   ├── 归档管理 /archives                    Archives.tsx → ArchiveDetail.tsx
│   ├── 日记 /moments                         Moments.tsx（另有 /diaries 路由）
│   ├── 友人账 /links                         Links.tsx → LinkEdit.tsx
│   ├── 资源链接 /resource-links              ResourceLinks.tsx → ResourceLinkEdit.tsx
│   ├── 时间线 /timelines                     Timelines.tsx → TimelineEdit.tsx
│   ├── 技能管理 /skills                      Skills.tsx → SkillEdit.tsx
│   └── 项目管理 /projects                    Projects.tsx → ProjectEdit.tsx
├── 兴趣收藏
│   ├── 追番追剧 /anime-watchlist             AnimeWatchlist.tsx → AnimeWatchlistEdit.tsx
│   ├── 相册 /albums                          Albums.tsx → AlbumEdit.tsx → AlbumPhotos.tsx
│   ├── 音乐馆 /music                         Music.tsx
│   ├── 游戏 /games                           Games.tsx → GamesEdit.tsx
│   └── 赞助鸣谢 /sponsors                    Sponsors.tsx → SponsorEdit.tsx
├── 博客个性化 /appearance                    Appearance.tsx
│   ├── ?tab=theme 主题与背景
│   ├── ?tab=layout 布局与卡片
│   ├── ?tab=widgets 页面组件
│   │   ├── 页面切换：全站默认/主页/文章/友人账/朋友圈/音乐馆/技能/仪表盘
│   │   ├── 组件库（来源分类 / 全部）
│   │   ├── 真实博客画布（自动适配 / 跟随分辨率 / 全屏 / 移动端）
│   │   ├── 已添加组件：拖拽、上下顺序、左/右栏、停靠、单卡设置
│   │   └── 属性编辑：单项默认 / 单组件默认 / 恢复本页 / 全局设置
│   ├── ?tab=article 字体与文章
│   └── ?tab=manage 高级与配置
└── 系统
    ├── 用户管理 /users                       Users.tsx → UserEdit.tsx
    ├── 定时任务 /scheduled-tasks             ScheduledTasks.tsx
    ├── 关于文件 /about-files                 AboutFiles.tsx
    ├── 后台样式 /admin-style                 AdminStyle.tsx
    ├── 网站配置 /site-config                 SiteConfig.tsx
    └── 系统管理 /admin                       Admin.tsx
~~~

未列为重点改造的相邻后台页面保留原有功能。本期主改造集中在仪表板、访客分析、文章、友链/友圈、后台外观、可视化页面组件、后台导航及样式。

## 3. 公共布局与前台视觉改造

### 3.1 统一布局、主页和文章进入动画

~~~text
web/src/
├── layouts/
│   ├── Layout.astro                  全站运行时、主题、全局资源
│   └── MainGridLayout.astro          页类型、主内容、双侧栏与导航
├── components/organisms/
│   ├── TopAppBar.astro               顶部导航
│   ├── BannerStage.astro             横幅、背景、首页/文章状态
│   ├── SideBar.astro                 左右两列、停靠位及组件映射
│   ├── PostPage.astro                文章列表布局/网格
│   ├── PostCard.astro                文章卡片样式及悬停
│   ├── Profile.astro                 共享个人资料卡
│   ├── DisplaySettings.svelte        访客可调显示设置
│   ├── ContextMenu.svelte            自定义右键菜单
│   └── FloatingControls.astro        悬浮控件
├── components/atoms/blog/
│   ├── PostCard.astro
│   ├── PostMeta.astro
│   ├── TocList.astro
│   ├── TocTreeList.astro
│   └── TocTreeNodes.astro
├── utils/
│   ├── appearance.ts                 统一外观配置及页面组件解析
│   ├── article-entrance.ts            文章进入定位
│   ├── banner-state.ts               横幅状态
│   ├── page-widgets.ts               组件作用域、布局归一化
│   └── toc-tree.ts                   六级目录结构
└── styles/
    ├── transition.css
    └── toc.css
~~~

- 首页→文章页：切换侧栏和内容时使用新页的布局状态，减少旧组件滞留；定位到标题不再依赖缓慢的整页滚动。可选择无动画或参考 witchBlog 的浮幕入场。
- 页面宽、文章宽、侧栏宽、网格/列表、卡片间距、标题和正文排版作为全局或对应组件设置，不该把无关选项塞入每张卡。
- 壁纸设置模型有四种：`banner` 横幅、`fullscreen` 全屏、`overlay` 覆盖透明、`none` 无壁纸。全屏与覆盖透明是不同的配置方案，注意依据实际前台渲染判断效果。
- 日历：有文章日期改为小圆点标记，不再使用大片浅色圆角块；真实前台与设计稿共用 `CalendarView.svelte`。
- 个人资料卡：4 款（标准大图、统计大图、圆头像、极简横向），专属页面也使用同样配置；友链名片不是个人资料卡。

### 3.2 看板娘、鼠标光标、默认站点

- `web/src/components/organisms/MascotStage.astro`：统一挂载语核酱模型，旧流萤、白猫、雪初音模型不再作为当前默认选择。模型资产独立于页面渲染文件；发布时须保留适用声明和许可证。
- `admin/src/pages/Appearance.tsx`、`admin/src/utils/adminCursor.ts`、`web/src/pages/api/cursor-settings.ts`：椿芸动态光标和萌娃等选择；后台即时试用、大小同步，前台按保存配置生效。
- `web/src/config/siteConfig.ts`、`web/src/config/profileConfig.ts`、`backend/app/core/site_defaults.py`：新站默认 Eysnter Blog / 默认头像，已存在自定义配置不覆盖。
- `web/src/config/musicConfig.ts`、`web/src/data/music.ts`、`web/src/utils/music/default-local-assets.ts`：本地默认音乐配置和缺失文件回退；发布仓库应排除未经许可的个人音乐及封面。本文不包含任何音乐文件、密钥或私人媒体内容。

## 4. 后台可视化页面组件工作台

入口：`/appearance?tab=widgets`。这是本轮最大改造之一，而非单纯更换后台皮肤。

~~~text
admin/src/pages/Appearance.tsx
├── pages/appearance/settings.ts        全局设置类型与默认
├── pages/appearance/ThemeSection.tsx    主题选项
├── components/PageWidgetsManager.tsx    组件管理
├── components/WidgetStudio.tsx          工作台、视口与全屏
│   ├── StudioLibrary.tsx               组件库和来源分类
│   ├── StudioWidgetLayer.tsx           选中与定位覆盖层
│   ├── WidgetStudioContent.tsx         工作台内容/面板
│   ├── StudioContextControls.tsx       上下文设置
│   ├── StudioSettingsGroups.tsx        属性分组
│   ├── InspectorDefaults.tsx           单项/组件默认值
│   ├── StyleChoices.tsx                样式选项
│   ├── StyleThumbnail.tsx              样式缩略图
│   ├── AppearanceHistoryTools.tsx       历史/回退
│   └── AppearanceLivePreview.tsx        真实页面预览
└── utils/
    ├── pageWidgetsCatalog.ts           组件注册、合法作用域、默认布局
    ├── appearanceLiveDocument.ts       预览文档
    ├── widgetStudioPublicPreview.ts    真实公开页面模板
    ├── widgetStudioDeployedPreview.ts  部署端预览适配
    ├── widgetStudioDesignMarkers.ts    组件标记和定位
    ├── opaqueFrameViewport.ts          隔离画布视口
    ├── previewMemoryCache.ts           短时缓存及请求去重
    ├── previewOriginPolicy.ts          预览来源验证
    └── useAppearanceHistory.ts         草稿设置历史
~~~

对应前台渲染：

~~~text
web/src/
├── middleware.ts
├── pages/_workbench-frame.ts
├── utils/appearance-preview-context.ts
├── utils/appearance-preview-fonts.ts
├── utils/design-preview-fixtures.ts
├── utils/design-preview-tutorial.md
├── utils/workbench-ingress.ts
├── utils/appearance.ts
├── utils/page-widgets.ts
├── components/widgets/
│   ├── UniversalWidgetRenderer.astro
│   ├── DedicatedWidgetRenderer.astro
│   ├── FriendWidgets.astro
│   ├── CircleWidgets.astro
│   ├── MusicWidgets.astro
│   ├── PortableVinyl.svelte
│   ├── SkillWidgets.astro
│   ├── DashboardWidgets.astro
│   └── AnalyticsSideWidget.astro
└── components/organisms/SideBar.astro
~~~

### 4.1 工作台的重要行为

1. 8 个页面作用域独立编排，通用布局可继承；拖动、左/右栏、上方/吸附与排序保留。
2. 组件来源标记仅用于分类，除需要文章标题上下文的 TOC 外，可跨页添加。相同组件同一页不能重复。
3. 右侧属性按所选页面/组件显示；全站共享项集中，不在每张卡重复堆叠。单项和单卡可恢复默认，重置本页不应清空全站设置。
4. 真实 Astro 渲染的隔离预览，而非只用画布手绘假卡；设计态友链、示例文章和统计采用合成示例数据，不把用户真实私密数据传进预览。
5. 自动适配与跟随分辨率分开，横向缩放不应随意切换真实博客响应式布局。全屏切换页面保持；窄屏改用适配操作区域。
6. 线上模板体积经先前性能优化由约 3.3 MB 降至约 67.7 KB（进度测试的特定模板），重复字体去重、公共模板缓存、动态私密内容隔离，不代表整个博客所有请求都缩减相同比例。

### 4.2 组件库（当前注册表实时提取）

下表由当前 `admin/src/utils/pageWidgetsCatalog.ts` 的真实组件定义生成，来源页不代表使用限制。仅文章目录限制为文章详情。

| 来源 | 组件 ID | 名称 | 使用范围 |
|---|---|---|---|
| 全站通用 | `profile` | 个人资料卡 | 跨页调用 |
| 全站通用 | `announcement` | 站点公告 | 跨页调用 |
| 全站通用 | `music` | 迷你音乐播放器 | 跨页调用 |
| 全站通用 | `categories` | 文章分类 | 跨页调用 |
| 全站通用 | `series` | 文章系列 | 跨页调用 |
| 全站通用 | `tags` | 标签云 | 跨页调用 |
| 全站通用 | `stats` | 站点统计 | 跨页调用 |
| 全站通用 | `visit-stats` | 访问统计 | 跨页调用 |
| 全站通用 | `calendar` | 月度文章日历 | 跨页调用 |
| 全站通用 | `latest-moments` | 最新动态 | 跨页调用 |
| 全站通用 | `weather` | 天气预报 | 跨页调用 |
| 全站通用 | `quote` | 今日一言 | 跨页调用 |
| 源自文章页 | `toc` | 文章目录 (TOC) | 文章页专用 |
| 源自友人账 | `friend-site-card` | 本站友链名片 | 跨页调用 |
| 源自友人账 | `friend-rules` | 友链申请须知 | 跨页调用 |
| 源自友人账 | `friend-stats` | 友人账概览与漫游 | 跨页调用 |
| 源自友人账 | `friend-rss-mini` | 友圈最新动态速览 | 跨页调用 |
| 源自友人账 | `friend-status` | 申请进度查询 | 跨页调用 |
| 源自友人账 | `friend-tags` | 友链标签云 | 跨页调用 |
| 源自朋友圈 | `circle-stats` | 友圈数据概览 | 跨页调用 |
| 源自朋友圈 | `circle-sources` | 按好友筛选 | 跨页调用 |
| 源自朋友圈 | `circle-rank` | 近期活跃博主榜 | 跨页调用 |
| 源自朋友圈 | `circle-unsub` | RSS 收录说明与入口 | 跨页调用 |
| 源自音乐馆 | `music-overview` | 音乐概览统计 | 跨页调用 |
| 源自音乐馆 | `music-player` | 黑胶唱片机 | 跨页调用 |
| 源自音乐馆 | `music-categories` | 音乐分类分布 | 跨页调用 |
| 源自音乐馆 | `music-playlists` | 歌单速览切换 | 跨页调用 |
| 源自音乐馆 | `music-recent` | 最近歌曲速播 | 跨页调用 |
| 源自技能页 | `skill-summary` | 技能统计双卡 | 跨页调用 |
| 源自技能页 | `skill-levels` | 熟练度等级分布 | 跨页调用 |
| 源自技能页 | `skill-learning` | 学习概览卡 | 跨页调用 |
| 源自技能页 | `skill-categories` | 技能分类快捷导航 | 跨页调用 |
| 源自技能页 | `skill-projects` | 项目关联环形图 | 跨页调用 |
| 源自仪表盘 | `dash-status` | 站点运行状态 | 跨页调用 |
| 源自仪表盘 | `dash-content` | 内容数量概览 | 跨页调用 |
| 源自仪表盘 | `dash-today` | 今日流量速览 | 跨页调用 |
| 源自仪表盘 | `dash-traffic` | 访客趋势 | 跨页调用 |
| 源自仪表盘 | `dash-activity` | 访客活跃时间 | 跨页调用 |
| 源自仪表盘 | `dash-popular` | 热门内容 | 跨页调用 |
| 源自仪表盘 | `dash-sources` | 访问来源 | 跨页调用 |
| 源自仪表盘 | `dash-devices` | 设备分布 | 跨页调用 |
| 源自仪表盘 | `dash-browsers` | 浏览器分布 | 跨页调用 |
| 源自仪表盘 | `dash-regions` | 访客地域 | 跨页调用 |

注册表共 **43 种**；其中 42 种跨页、1 种文章页专用。

说明：新增加的 `dash-traffic`、`dash-activity`、`dash-popular`、`dash-sources`、`dash-devices`、`dash-browsers`、`dash-regions` 可在各页左右侧栏调用，其中五种排行可设置显示项数（默认 4）。趋势为近 7 天，其余侧栏统计为近 30 天的公开报告；不要误认为每张卡都已支持独立自定义日期范围。仪表盘中央区域是固定的响应式组合，尚不是把中央全部区块作为自由拖拽组件。

## 5. 文章管理与写作工作台

### 5.1 文章列表

`/md-files`：紧凑列表 / 卡片视图、关键词、状态、分类、置顶等筛选、批量操作与失败反馈。按实际日期与创建时序显示，避免新草稿落到末尾造成“新建失败”错觉。删除弹窗通过 portal 避免玻璃容器导致定位错误，列表采用轻微半透明独立卡片，不用整页白雾遮罩。

| 位置 | 文件 |
|---|---|
| 页面 | `admin/src/pages/MDFiles.tsx`、`admin/src/pages/MDFiles.css` |
| 列表接口和动作 | `admin/src/services/articleListApi.ts`、`admin/src/utils/articleListActions.ts` |
| 弹窗通用 | `admin/src/components/Modal.tsx` |
| 后端列表/更新 | `backend/app/api/v1/md_files.py`、`backend/app/services/article_admin_list.py`、`backend/app/services/md_file.py` |
| 数据模型 | `backend/app/schemas/md_file.py` |

### 5.2 新建/编辑文章

~~~text
admin/src/pages/
├── MDFileEdit.tsx                  新建和编辑共用入口
├── MDFileEdit.css
├── ArticleWorkbench.css            工作台布局
└── ArticleDraft.css                草稿相关样式

admin/src/components/
├── ArticleEditorToolbar.tsx        Obsidian 风格增强工具栏
├── ArticleMarkdownSourceEditor.tsx  CodeMirror 6 编辑区
├── ArticleStudioPreview.tsx         与前台风格一致的预览
├── ArticleMarkdownPreview.tsx       Markdown 预览内容
├── ArticleSourceOutline.tsx         源文大纲部件
├── ArticleTableEditorDialog.tsx     表格可视化编辑
├── ArticleTemplateDialog.tsx        文章模板
├── ArticleRevisionDialog.tsx        历史版本查看/选择恢复
├── articleSourceSmartInput.ts       智能输入
├── articleSourceViewEnhancements.ts 折叠、语法和行增强
├── articleStudioScrollSync.ts       源行 → 渲染块定位
├── articleStudioToc.ts              目录层级与同步
├── articleStudioImageReceiver.ts    图片预览安全接收
├── articleStudioAdvancedReceiver.ts 增强组件接收
└── articleStudioMermaidReceiver.ts  Mermaid 图接收

admin/src/utils/
├── articleEditorCommands.ts         格式命令
├── articleEditorFormatter.ts        安全格式化
├── articleEditorLineMap.ts          行号 / 区块映射
├── articleEditorTemplates.ts        插入语法模板
├── articleEditorHistory.ts          编辑撤销/重做
├── articleLocalDraft.ts             本地草稿
├── articleServerVersion.ts          并发版本校验
├── articleTemplates.ts              文档模板
├── articleTableEditor.ts            表格编辑/序列化
├── articleRevisionDiff.ts           版本差异
├── articleMarkdownBlocks.ts         Markdown 内容区块
├── articleMarkdownRenderer.ts       后台渲染
├── articleMarkdownPreview.worker.ts 隔离处理
├── articleCodeHighlight.ts          代码高亮
├── articleMarkdownTrees.ts           文件树/代码树
├── articleDslTokens.ts              扩展语法解析
├── articleMermaidPolicy.ts          Mermaid 安全规则
└── articleMermaidSandbox.ts         Mermaid 隔离渲染
~~~

- 电脑写作模式不显示博客左右小组件，给左侧编辑和右侧正文预览让出空间。可调分屏比例，全屏，移动端切到单视图；预览宽度滑块只在仅预览模式提供。
- 右目录展开时挤压预览，不浮盖内容；工具栏目录按钮复用同一个右目录。文章标题 H1–H6 六层导航。
- 源文为滚动同步主导，预览区其次。以 Markdown 源行与实际渲染区块映射，而非简单百分比。
- 右边设置按 4 个分类：基本信息（摘要、时间、分类、标签）、封面与排版（封面、显示选项）、发布设置（公开/私密/草稿/置顶/归档等受支持字段）、高级设置（SEO、链接、系列、版权等实际支持项）。
- 模板、版本回退、Undo/Redo、表格（增删行列、对齐、CSV/TSV）、智能输入；受保护的文章不保存明文历史。后端修复对象访问签名更新导致的误报版本冲突，不取消真正并发写入保护。
- 前端编辑器工具栏参考 Obsidian Editing Toolbar 交互，原生使用 CodeMirror，而非硬搬 Obsidian API。上游许可证各自保留。

### 5.3 增强 Markdown 与文章前台

| 范围 | 支持内容/入口 |
|---|---|
| 基础 | GFM 表格、任务、引用、跳转链接、脚注、数学 KaTeX |
| 富文本 | 粗斜体、删除线、颜色/标记、嵌套、缩写、注解、剧透 |
| 容器 | note/tip/info/warning/caution/important/details、折叠、步骤、字段、Tabs 同步 |
| 代码 | 代码高亮、文件树、代码树、代码标题、行号、部分行高亮、增删行、折叠、标签与换行 |
| 图像 | 图片和网格：列数、裁剪、比例、说明及灯箱；合法媒体加载 |
| 图表 | Mermaid 本地隔离 SVG |
| 视频 | Bilibili、YouTube、AcFun、ArtPlayer 统一语法与响应式容器；auto 预初始化（非自动播放），none 点击初始化；后台静态预览占位 |
| 正文阅读 | 发布/更新时间、预估阅读时长、目录、上一篇/下一篇、可选公开阅读量 |

源文件集中于：
- `web/src/utils/markdown-processor.mjs`、`web/src/utils/preview-markdown.ts`、`web/src/utils/database-code-meta.mjs`；
- `web/src/plugins/markdown/manifest.json`、`web/src/plugins/markdown/code/remark-code-tree.mjs`、`web/src/plugins/rehype-component-artplayer.mjs`；
- `web/src/styles/markdown/video-embeds.css`（原四种分散样式被统一）；`web/src/pages/posts/[slug].astro`、`web/src/components/atoms/blog/ArticleVisitLabel.astro`。
- 后台编辑器使用本地安全渲染与对应扩展，避免执行未经信任的任意 MDX、文件包含、外部媒体自动播放。静态可信 MDX 与数据库文章的运行机制并不完全相同。
- 已经整理了中文示例文章与教程；这些是数据库内容，不等同于新增文件路由，也不导出私人文章正文。

### 5.4 文章后端及数据库

~~~text
backend/app/
├── api/v1/md_files.py
├── services/
│   ├── md_file.py
│   ├── article_admin_list.py
│   ├── md_metadata_parser.py
│   └── md_file_revision.py
├── schemas/md_file.py
├── schemas/md_file_revision.py
└── models/md_file_revision.py
backend/alembic/versions/
└── a810d2e4f621_add_md_file_revisions.py
~~~

接口前缀 `/api/v1/md-files`。包含管理列表/公开列表、创建、读取内容/历史版本、修改、删除、公开切换、归档、排序、置顶。历史接口仅对有权编辑的用户开放；私密内容与版本数据不公开。

## 6. 友人账 / 朋友圈 / 跨页内容组件

- `web/src/pages/friends.astro`：本站名片、申请规则、进度查询、友链标签、漫游、RSS 速览。
- `web/src/pages/circle.astro`：订阅数据流、来源筛选、活跃博主排行、数据概览、RSS 收录提示；替换错误的 RSS-off 图标。
- `web/src/components/friends/FriendAvatarMarquee.astro`、`web/src/components/widgets/FriendWidgets.astro`、`CircleWidgets.astro`、`web/src/utils/sections.ts`。
- `admin/src/pages/Links.tsx`、`LinkEdit.tsx`、`admin/src/services/friendAdminApi.ts`：友人账后台、申请审核、订阅数据相关操作。
- `backend/app/api/v1/links.py`、`backend/app/services/friend_circle.py`、`backend/app/services/link.py`、`backend/app/services/rss.py`、`backend/app/models/link.py`、`backend/app/schemas/link.py`、`backend/app/tasks/scheduled_tasks.py`。
- RSS 收录仍依靠合法订阅地址及服务端缓存。页面设计示例使用合成友人数据；本文件不包含实际好友头像、RSS 清单或私人身份信息。

## 7. 后台外观、导航和管理体验

| 文件 | 职责 / 变化 |
|---|---|
| `admin/src/components/Sidebar.tsx` 与 `Sidebar.css` | 恢复原五组导航视觉，默认展开、手动折叠记忆；缩栏按钮整合进侧栏 |
| `admin/src/components/Layout.tsx` 与 `Layout.css` | 后台统一布局、可用空间与移动适配 |
| `admin/src/components/TopIsland.tsx` 与 `TopIsland.css` | 顶部操作和 UI |
| `admin/src/components/CommandPalette.tsx` | 快捷导航 |
| `admin/src/pages/AdminStyle.tsx`、`AdminStyle.css` | 后台样式独立入口 |
| `admin/src/components/AdminFontSettings.tsx`、`AdminFontSettings.css` | 清晰黑体、系统界面、阅读宋体字体选择 |
| `admin/src/utils/adminTypography.ts`、`admin/src/utils/adminUiStyle.ts` | 独立后台字体及样式偏好，不影响前台和编辑器专用字体 |
| `admin/src/index.css`、`admin/src/styles/design-tokens.css`、`witchcat-admin.css` | 共用色彩、字号、背景、卡片风格 |
| `admin/src/config/api.ts`、`admin/src/pages/Login.tsx` | 登录和 API 状态、鉴权、预览缓存失效 |
| `admin/src/pages/SiteConfig.tsx` | 与站点默认设置联动 |

近期登录问题检查：当前本地管理员账号处于启用状态；实际密码验证及个人资料接口曾返回 HTTP 200，未重置账号或密码。本文刻意不记录用户名口令组合、访问令牌、数据库连接串等凭证。

## 8. 访问统计系统与公开仪表盘（本期最新）

### 8.1 数据架构及功能

复用 Umami 的 MIT tracker 思路与代码，在现有 MySQL/FastAPI 上实现统计，不安装独立 PostgreSQL/Umami 服务。页面访问指标与旧服务端请求日志分离：后台总览保留站点内容/运维信息，PV/UV 使用新的统计；原请求日志仍可在管理员页面查看。

~~~text
访客公开页面
  → web/src/utils/visit-analytics-tracker.ts
  → web/src/pages/api/v1/visit-analytics/collect.ts
  → backend/app/api/v1/visit_analytics.py
  → services/visit_analytics.py + visit_analytics_advanced.py
  → MySQL 统计表（匿名访问/会话/事件/性能/站点等）
       ├── 管理员 summary / online / events / funnels / performance
       │   → admin/src/pages/VisitPageAnalytics.tsx
       └── 聚合 public / public/dashboard / public/articles
           → web/src/utils/public-analytics-dashboard.ts
           → 前台仪表盘及独立组件
~~~

采集与统计：PV、按日匿名去重 UV 估计、30 分钟会话、可见停留、在线人数（最近 120 秒）、来源/浏览器/系统/设备、热门页面、公开文章访问、结束会话跳出、进入/退出页面、汇总路径、允许的事件与漏斗、多站点、Web Vitals (LCP/CLS/INP/FCP/TTFB)。地域需合法离线库，缺失时显示未知，不伪造位置。日 UV 跨天累加不等于全时段独立访客数。

### 8.2 管理统计源文件

~~~text
admin/src/pages/
├── Dashboard.tsx / Dashboard.css      管理总览，统一访问口径
├── VisitPageAnalytics.tsx / .css       7 个统计标签页
├── VisitAnalyticsAdvanced.tsx          高级事件、漏斗、性能、站点功能
├── VisitorAnalytics.tsx                旧请求日志（运维）
└── LiveLogs.tsx                        实时日志
admin/src/services/visitAnalyticsApi.ts
admin/src/utils/visitAnalyticsData.ts

backend/app/
├── api/v1/
│   ├── api.py
│   ├── visit_analytics.py
│   ├── visit_analytics_advanced.py
│   └── site_stats.py
├── models/
│   ├── visit_analytics.py
│   └── visit_analytics_advanced.py
├── schemas/
│   ├── visit_analytics.py
│   └── visit_analytics_advanced.py
└── services/
    ├── visit_analytics.py
    ├── visit_analytics_advanced.py
    ├── visit_analytics_migration.py
    ├── public_visit_dashboard.py
    └── public_dashboard.py
backend/alembic/versions/
├── b820c3f5d732_add_visit_analytics.py
├── c910e4a6b821_multisite_visit_analytics.py
├── d910e4a6b822_add_visit_analytics_advanced.py
└── e020f5b7c923_public_visit_dashboard.py
~~~

### 8.3 公开仪表盘及新增独立组件

~~~text
web/src/pages/dashboard.astro
├── components/molecules/PublicAnalyticsDashboard.astro
│   ├── AnalyticsMetricGrid.astro
│   ├── AnalyticsTrend.astro
│   ├── AnalyticsActivity.astro
│   └── AnalyticsRanking.astro
├── components/widgets/DashboardWidgets.astro
├── components/widgets/AnalyticsSideWidget.astro
├── components/widgets/UniversalWidgetRenderer.astro
└── utils/
    ├── public-analytics-dashboard.ts
    ├── public-visit-stats.ts
    ├── public-article-visits.ts
    └── article-visit-metrics.ts
~~~

V2 视觉层：主题渐变、站点头像、精简数据卡、真实趋势/迷你折线、周期选择、热力图、条形排行及环形图；移动端自适应，沿用博客原有布局和色彩，而不是嵌入一个陌生的第三方控制台。7 种新侧栏组件详见 §4.2。

### 8.4 公开接口、安全边界、部署

全部路由在 `/api/v1/visit-analytics` 下：
- `POST /collect`（轻量采集）；`GET /public/config`、`GET /public`、`GET /public/dashboard`、`GET /public/articles`（按开关返回公开聚合）。
- 管理员 `GET/PATCH /settings`、`GET /summary`、`GET /online`、`GET/POST/PATCH /sites` 及站点下 events、event-keys、funnels、performance。
- `dashboardEnabled` 新默认关闭，依赖采集和公开基础统计开关；文章排行还受 articlePublicEnabled 控制。小样本隐去、无原始 IP/个人轨迹、DNT/GPC 尊重、预览/私密文章不采集，90 日留存。公开仪表盘示例使用合成数据，不能冒充正式统计。
- 当前正式本地 V2 已接入；线上现有高级后台版本与本地 V2 源码有差异，尚待独立推送/迁移和验证。部署需按顺序执行 Alembic 迁移，不重置正式数据库。

## 9. 发布、验证与维护参考

### 9.1 现有文档及测试入口

| 文档 | 内容 |
|---|---|
| `docs/widget-portability.md` | 跨页复用设计（其中旧 35 组件数量是历史口径，现为 43） |
| `docs/article-editor-toolbar.md` | 编辑工具栏、增强写作 |
| `docs/visit-analytics.md` | 统计架构 |
| `docs/public-analytics-dashboard.md` | 公开仪表盘、权限、数据来源 |
| `THIRD_PARTY_NOTICES.md` | 第三方代码和素材声明 |
| `deploy/compose.yaml`、`deploy/nginx.conf.example`、`deploy/.env.example` | 部署模板（不是真实线上配置或凭证） |

历史验收记录：最新 V2 曾通过 116 项后台测试、Astro 检查 389 文件 0 error/0 warning、构建；43 组件 × 8 作用域设计预览标记、真实本地页面和 390px 移动端曾验证。本报告仅整理源码，不重新运行全部测试，不能把历史测试结果理解为当前新提交的独立质量保证。

建议 release 验收顺序：前后台构建 → API 与数据库迁移 → 文章新建/保存/删除/版本保护 → 页面组件各作用域/单卡配置 → 手机适配和公开/关闭统计状态 → 上线 HTTPS、现有数据、图床及回滚验证。

### 9.2 文件变更附录说明

下面根据 Git 当前工作树与 12 月 21 日检查点自动生成实际路径树：新增 A、修改 M、删除 D、未跟踪新源码 U。以目录为层级；删除文件是历史路径，不表示当前仍存在；未跟踪文件还没有进入提交。范围覆盖代码、测试、脚本、文档、部署模板及有关配置；有大量素材和构建产物，为便于开发不展开二进制媒体、数据库、缓存目录和私人文件。额外按目录汇总未展开的变更数量。清单只表示变化，不逐文件声称为本轮 AI 原创，也不擅自改写项目许可证。

当前 Git 分支：`main`；HEAD：`93ad47613374`。

代码/测试/文档路径共 **457 项**，其余资产、依赖或不在清单范围内的路径 **311 项**。

| 状态 | 文件数 |
|---|---:|
| A | 205 |
| D | 4 |
| M | 149 |
| U | 99 |

~~~text
EysnterBlog-phase1/
  ├── [M] .gitignore
  ├── admin/
    ├── [M] package-lock.json
    ├── [M] package.json
    ├── src/
      ├── [M] App.tsx
      ├── assets/
        ├── vendor/
          ├── [U] mermaid-12.4.1.LICENSE.txt
          ├── [U] mermaid-12.4.1.NOTICES.txt
          ├── [U] README.md
      ├── components/
        ├── [A] AdminFontSettings.css
        ├── [A] AdminFontSettings.tsx
        ├── [A] AppearanceHistoryTools.tsx
        ├── [A] AppearanceLivePreview.css
        ├── [A] AppearanceLivePreview.tsx
        ├── [A] AppearanceSafeguard.css
        ├── [A] AppearanceSafeguard.tsx
        ├── [A] ArticleEditorToolbar.css
        ├── [A] ArticleEditorToolbar.tsx
        ├── [A] ArticleMarkdownPreview.css
        ├── [A] ArticleMarkdownPreview.tsx
        ├── [A] ArticleMarkdownSourceEditor.css
        ├── [A] ArticleMarkdownSourceEditor.tsx
        ├── [A] ArticleRevisionDialog.css
        ├── [A] ArticleRevisionDialog.tsx
        ├── [A] ArticleSourceOutline.css
        ├── [A] ArticleSourceOutline.tsx
        ├── [A] articleSourceSmartInput.ts
        ├── [A] articleSourceViewEnhancements.ts
        ├── [A] articleStudioAdvancedReceiver.ts
        ├── [A] articleStudioImageReceiver.ts
        ├── [U] articleStudioMermaidReceiver.ts
        ├── [A] articleStudioNativeMarkdown.css
        ├── [A] ArticleStudioPreview.css
        ├── [A] ArticleStudioPreview.tsx
        ├── [A] articleStudioScrollSync.ts
        ├── [A] articleStudioToc.ts
        ├── [A] ArticleTableEditorDialog.css
        ├── [A] ArticleTableEditorDialog.tsx
        ├── [A] ArticleTemplateDialog.css
        ├── [A] ArticleTemplateDialog.tsx
        ├── [M] BackendLogStream.tsx
        ├── [M] CommandPalette.tsx
        ├── [A] InspectorDefaults.css
        ├── [A] InspectorDefaults.tsx
        ├── [A] InspectorFields.css
        ├── [M] Layout.css
        ├── [M] Layout.tsx
        ├── [M] Modal.tsx
        ├── [A] PageWidgetsManager.css
        ├── [A] PageWidgetsManager.tsx
        ├── [M] Sidebar.css
        ├── [M] Sidebar.tsx
        ├── [A] StudioContextControls.tsx
        ├── [A] StudioLibrary.tsx
        ├── [A] StudioSettingsGroups.tsx
        ├── [A] StudioWidgetLayer.tsx
        ├── [A] StyleChoices.css
        ├── [A] StyleChoices.tsx
        ├── [A] StyleThumbnail.css
        ├── [A] StyleThumbnail.tsx
        ├── [M] TopIsland.css
        ├── [M] TopIsland.tsx
        ├── [A] WidgetStudio.css
        ├── [A] WidgetStudio.tsx
        ├── [A] WidgetStudioContent.css
        ├── [A] WidgetStudioContent.tsx
      ├── config/
        ├── [M] api.ts
      ├── [M] index.css
      ├── [M] main.tsx
      ├── pages/
        ├── [A] AdminStyle.css
        ├── [A] AdminStyle.tsx
        ├── [M] Appearance.css
        ├── [M] Appearance.tsx
        ├── appearance/
          ├── [M] settings.ts
          ├── [M] ThemeSection.tsx
        ├── [A] ArticleDraft.css
        ├── [A] ArticleWorkbench.css
        ├── [M] Dashboard.css
        ├── [M] Dashboard.tsx
        ├── [M] LinkEdit.tsx
        ├── [M] Links.css
        ├── [M] Links.tsx
        ├── [M] Login.tsx
        ├── [M] MDFileEdit.css
        ├── [M] MDFileEdit.tsx
        ├── [M] MDFiles.css
        ├── [M] MDFiles.tsx
        ├── [M] Moments.tsx
        ├── [M] SiteConfig.tsx
        ├── [U] VisitAnalyticsAdvanced.tsx
        ├── [M] VisitorAnalytics.tsx
        ├── [U] VisitPageAnalytics.css
        ├── [U] VisitPageAnalytics.tsx
      ├── services/
        ├── [U] articleListApi.ts
        ├── [A] articleRevisionsApi.ts
        ├── [A] friendAdminApi.ts
        ├── models/
          ├── [M] Link.ts
          ├── [M] LinkCreate.ts
          ├── [M] LinkUpdate.ts
        ├── [U] visitAnalyticsApi.ts
      ├── styles/
        ├── [M] design-tokens.css
        ├── [M] witchcat-admin.css
      ├── utils/
        ├── [A] adminCursor.ts
        ├── [A] adminTypography.ts
        ├── [A] adminUiStyle.ts
        ├── [A] appearanceLiveDocument.ts
        ├── [A] articleCodeHighlight.ts
        ├── [U] articleDslTokens.ts
        ├── [A] articleEditorCommands.ts
        ├── [A] articleEditorFormatter.ts
        ├── [A] articleEditorHistory.ts
        ├── [A] articleEditorLineMap.ts
        ├── [A] articleEditorTemplates.ts
        ├── [A] articleImagePolicy.ts
        ├── [U] articleListActions.ts
        ├── [A] articleLocalDraft.ts
        ├── [A] articleMarkdownBlocks.ts
        ├── [A] articleMarkdownPreview.worker.ts
        ├── [A] articleMarkdownPreviewProtocol.ts
        ├── [A] articleMarkdownRenderer.ts
        ├── [A] articleMarkdownTrees.ts
        ├── [U] articleMermaidPolicy.ts
        ├── [U] articleMermaidSandbox.ts
        ├── [A] articleRevisionDiff.ts
        ├── [U] articleServerVersion.ts
        ├── [A] articleTableEditor.ts
        ├── [A] articleTemplates.ts
        ├── [M] branding.ts
        ├── [M] frontmatter.ts
        ├── [A] opaqueFrameViewport.ts
        ├── [A] pageWidgetsCatalog.ts
        ├── [U] previewMemoryCache.ts
        ├── [U] previewOriginPolicy.ts
        ├── [A] useAppearanceHistory.ts
        ├── [A] useArticleMarkdownMarkup.ts
        ├── [A] usePublicMiniAvatar.ts
        ├── [U] visitAnalyticsData.ts
        ├── [A] widgetStudioDeployedPreview.ts
        ├── [A] widgetStudioDesignMarkers.ts
        ├── [A] widgetStudioPublicPreview.ts
      ├── vendor/
        ├── prism/
          ├── [A] LICENSE
          ├── [A] prism-local.d.mts
          ├── [A] prism-local.mjs
          ├── [A] README.md
    ├── tests/
      ├── [U] admin-branding.test.cjs
      ├── [A] appearance-history.test.cjs
      ├── [A] article-code-highlight-smoke.mjs
      ├── [U] article-dsl-tokens.test.mjs
      ├── [A] article-editor-commands.test.mjs
      ├── [A] article-editor-formatter.test.mjs
      ├── [A] article-editor-history.test.mjs
      ├── [A] article-editor-templates.test.mjs
      ├── [U] article-expressive-code.test.mjs
      ├── [U] article-list-actions.test.mjs
      ├── [U] article-markdown-parity.test.mjs
      ├── [A] article-markdown-preview.test.mjs
      ├── [U] article-mermaid-policy.test.mjs
      ├── [A] article-revision-diff.test.mjs
      ├── [U] article-rich-insertion.test.mjs
      ├── [A] article-scroll-sync.test.mjs
      ├── [U] article-server-metadata.test.mjs
      ├── [U] article-server-version.test.mjs
      ├── [A] article-source-smart-input.test.mjs
      ├── [A] article-table-editor.test.mjs
      ├── [A] article-template-history.test.mjs
      ├── [A] article-templates.test.mjs
      ├── [U] article-video-placeholder.test.mjs
      ├── [M] editor-and-lists.test.cjs
      ├── [A] inspector-defaults.test.cjs
      ├── [U] modal-portal.test.cjs
      ├── [A] opaque-frame-viewport.test.cjs
      ├── [A] page-widget-portability.test.cjs
      ├── [U] preview-memory-cache.test.mjs
      ├── [U] preview-origin-policy.test.mjs
      ├── [U] visit-analytics-data.test.mjs
      ├── [A] widget-studio-design-markers.test.mjs
  ├── backend/
    ├── alembic/
      ├── versions/
        ├── [A] a810d2e4f621_add_md_file_revisions.py
        ├── [U] b820c3f5d732_add_visit_analytics.py
        ├── [U] c910e4a6b821_multisite_visit_analytics.py
        ├── [U] d910e4a6b822_add_visit_analytics_advanced.py
        ├── [U] e020f5b7c923_public_visit_dashboard.py
    ├── app/
      ├── api/
        ├── v1/
          ├── [M] api.py
          ├── [M] links.py
          ├── [M] md_files.py
          ├── [M] site_config.py
          ├── [M] site_stats.py
          ├── [U] visit_analytics_advanced.py
          ├── [U] visit_analytics.py
      ├── core/
        ├── [M] database.py
        ├── [M] log_buffer.py
        ├── [U] site_defaults.py
      ├── middleware/
        ├── [M] logging.py
        ├── [M] request_context.py
        ├── [M] request_stats.py
      ├── models/
        ├── [M] __init__.py
        ├── [M] link.py
        ├── [A] md_file_revision.py
        ├── [M] site_config.py
        ├── [U] visit_analytics_advanced.py
        ├── [U] visit_analytics.py
      ├── schemas/
        ├── [M] link.py
        ├── [A] md_file_revision.py
        ├── [M] md_file.py
        ├── [M] site_config.py
        ├── [U] visit_analytics_advanced.py
        ├── [U] visit_analytics.py
      ├── services/
        ├── [U] article_admin_list.py
        ├── [A] friend_circle.py
        ├── [M] link.py
        ├── [A] md_file_revision.py
        ├── [M] md_file.py
        ├── [M] md_metadata_parser.py
        ├── [M] public_dashboard.py
        ├── [U] public_visit_dashboard.py
        ├── [M] rss.py
        ├── [M] site_config.py
        ├── [U] visit_analytics_advanced.py
        ├── [U] visit_analytics_migration.py
        ├── [U] visit_analytics.py
      ├── tasks/
        ├── [M] scheduled_tasks.py
    ├── test-scripts/
      ├── [A] test_article_revision_mysql_concurrency.py
      ├── [A] test_article_revision_offline.py
    ├── tests/
      ├── [U] test_admin_article_order.py
      ├── [A] test_appearance_widget_portability.py
      ├── [U] test_article_admin_catalog.py
      ├── [U] test_article_content_read_revision.py
      ├── [U] test_fresh_site_defaults.py
      ├── [U] test_visit_analytics_advanced.py
      ├── [U] test_visit_analytics.py
  ├── deploy/
    ├── [M] .env.example
    ├── [M] compose.yaml
    ├── [M] nginx.conf.example
  ├── docs/
    ├── [A] article-editor-toolbar.md
    ├── licenses/
      ├── [A] Firefly-hyde-MIT.txt
      ├── [U] Umami-MIT.txt
      ├── [U] Umami-tracker-notice.md
    ├── [U] public-analytics-dashboard.md
    ├── [U] visit-analytics.md
    ├── [A] widget-portability.md
  ├── [M] start.ps1
  ├── [M] THIRD_PARTY_NOTICES.md
  ├── web/
    ├── [M] astro.config.mjs
    ├── [M] package.json
    ├── [M] pnpm-lock.yaml
    ├── scripts/
      ├── [A] admin-sidebar-classic-smoke.mjs
      ├── [A] admin-typography-smoke.mjs
      ├── [A] appearance-history-conflict-smoke.mjs
      ├── [A] appearance-history-navigation-smoke.mjs
      ├── [A] appearance-history-smoke.mjs
      ├── [A] appearance-live-preview-smoke.mjs
      ├── [U] appearance-preview-font-delivery.test.mjs
      ├── [A] article-cm6-smoke.mjs
      ├── [A] article-defaults-smoke.mjs
      ├── [A] article-editor-draft-smoke.mjs
      ├── [A] article-entrance-smoke.mjs
      ├── [A] article-markdown-toolbar-smoke.mjs
      ├── [A] article-scroll-smoke.mjs
      ├── [A] article-scroll-sync-smoke.mjs
      ├── [U] article-settings-protection-smoke.mjs
      ├── [A] article-source-driver.mjs
      ├── [A] article-stage1-smoke.mjs
      ├── [A] article-stage2-smoke.mjs
      ├── [U] article-visit-metrics.test.mjs
      ├── [U] article-workbench-baseline.mjs
      ├── [A] article-workbench-center-smoke.mjs
      ├── [A] article-workbench-controls-smoke.mjs
      ├── [U] article-workbench-debug.mjs
      ├── [U] article-workbench-demo.mjs
      ├── [A] article-workbench-enhanced-smoke.mjs
      ├── [U] article-workbench-five-baseline.mjs
      ├── [A] article-workbench-image-smoke.mjs
      ├── [U] article-workbench-phone-demo.mjs
      ├── [A] article-workbench-scroll-smoke.mjs
      ├── [A] article-workbench-smoke.mjs
      ├── [A] article-workbench-toc-push-smoke.mjs
      ├── [A] article-workbench-toc-smoke.mjs
      ├── [A] banner-title-wrap-smoke.mjs
      ├── [A] calendar-design-ssr-smoke.mjs
      ├── [A] calendar-mark-parity-smoke.mjs
      ├── [A] calendar-parity-smoke.mjs
      ├── [A] cross-page-widget-filters.test.mjs
      ├── cursors/
        ├── [A] convert-chunyun.py
        ├── [A] smoke.mjs
      ├── [U] database-markdown-safe.test.mjs
      ├── [A] design-preview-fixture-smoke.mjs
      ├── [A] inspector-defaults-real-renderer-smoke.mjs
      ├── [A] inspector-defaults-smoke.mjs
      ├── [A] inspector-grouping-smoke.mjs
      ├── [A] mobile-workbench-interaction-smoke.mjs
      ├── [A] mobile-workbench-smoke.mjs
      ├── [A] mobile-workshop-appearance-smoke.mjs
      ├── [A] mobile-workshop-article-actions-smoke.mjs
      ├── [U] mobile-workshop-article-dpr-probe-temp.mjs
      ├── [A] mobile-workshop-article-smoke.mjs
      ├── [A] profile-gallery-smoke.mjs
      ├── [U] public-analytics-dashboard-smoke.mjs
      ├── [A] route-layout-smoke.mjs
      ├── [A] sidebar-rendered-bounds-dark-smoke.mjs
      ├── [A] sidebar-rendered-bounds-smoke.mjs
      ├── [A] studio-center-layout-smoke.mjs
      ├── [A] studio-gutter-interaction-smoke.mjs
      ├── [A] studio-gutter-smoke.mjs
      ├── [A] style-choices-smoke.mjs
      ├── [A] unified-appearance-editor-smoke.mjs
      ├── [A] unified-appearance-fixes-smoke.mjs
      ├── [U] visit-analytics-ingress-runtime.test.mjs
      ├── [U] visit-analytics-ingress.test.mjs
      ├── [A] wallpaper-mode-smoke.mjs
      ├── [A] widget-cross-scope-preview-smoke.mjs
      ├── [A] widget-page-reset-smoke.mjs
      ├── [A] widget-portability-normal-nav-smoke.mjs
      ├── [A] widget-portability-smoke.mjs
      ├── [A] widget-settings-smoke.mjs
      ├── [U] widget-studio-captures.mjs
      ├── [A] widget-studio-smoke.mjs
      ├── [A] widget-studio-stage-preset-smoke.mjs
      ├── [A] widget-studio-stage-smoke.mjs
      ├── [A] widget-studio-v2-smoke.mjs
      ├── [U] workbench-ingress.test.mjs
    ├── src/
      ├── components/
        ├── atoms/
          ├── blog/
            ├── [U] ArticleVisitLabel.astro
            ├── [M] PostCard.astro
            ├── [M] PostMeta.astro
            ├── [M] TagList.astro
            ├── [M] TocList.astro
            ├── [A] TocTreeList.astro
            ├── [A] TocTreeNodes.astro
        ├── friends/
          ├── [A] FriendAvatarMarquee.astro
        ├── molecules/
          ├── [U] AnalyticsActivity.astro
          ├── [U] AnalyticsMetricGrid.astro
          ├── [U] AnalyticsRanking.astro
          ├── [U] AnalyticsTrend.astro
          ├── [M] Announcement.astro
          ├── [M] Calendar.astro
          ├── [M] CalendarView.svelte
          ├── [M] FloatingTOCPanel.astro
          ├── [A] LatestMoments.astro
          ├── [U] PublicAnalyticsDashboard.astro
          ├── [A] QuoteOfTheDay.astro
          ├── [M] Series.astro
          ├── [M] SidebarTOC.astro
          ├── [M] Tags.astro
          ├── [U] VisitStats.astro
          ├── [A] WeatherWidget.astro
        ├── organisms/
          ├── [M] ArchivePanel.svelte
          ├── [M] BannerStage.astro
          ├── [M] CategoryBar.astro
          ├── [M] ContextMenu.svelte
          ├── [M] DisplaySettings.svelte
          ├── [M] FloatingControls.astro
          ├── [A] MascotStage.astro
          ├── music/
            ├── [M] MusicSidebar.astro
          ├── [M] MusicPlayerRuntime.astro
          ├── [M] PostCard.astro
          ├── [M] PostPage.astro
          ├── [M] Profile.astro
          ├── [A] ProfileSocialIcon.astro
          ├── [M] SideBar.astro
          ├── [M] SkillMapRuntime.astro
          ├── [A] TaxonomyIndexPanel.svelte
          ├── [M] TopAppBar.astro
        ├── system/
          ├── [M] ConfigCarrier.astro
        ├── widgets/
          ├── [U] AnalyticsSideWidget.astro
          ├── [A] CircleWidgets.astro
          ├── [A] DashboardWidgets.astro
          ├── [A] DedicatedWidgetRenderer.astro
          ├── [A] FriendWidgets.astro
          ├── [A] MusicWidgets.astro
          ├── [A] PortableVinyl.svelte
          ├── [A] SkillWidgets.astro
          ├── [A] UniversalWidgetRenderer.astro
        ├── witch/
          ├── [M] WitchIcon.astro
          ├── [M] WitchProfileCard.astro
      ├── config/
        ├── [M] musicConfig.ts
        ├── [M] navBarConfig.ts
        ├── [M] profileConfig.ts
        ├── [M] README.md
        ├── [M] siteConfig.ts
      ├── constants/
        ├── [M] constants.ts
      ├── data/
        ├── [M] music.ts
      ├── i18n/
        ├── [M] i18nKey.ts
        ├── languages/
          ├── [M] en.ts
          ├── [M] es.ts
          ├── [M] id.ts
          ├── [M] ja.ts
          ├── [M] ko.ts
          ├── [M] th.ts
          ├── [M] tr.ts
          ├── [M] vi.ts
          ├── [M] zh_CN.ts
          ├── [M] zh_TW.ts
      ├── layouts/
        ├── [M] Layout.astro
        ├── [M] MainGridLayout.astro
      ├── [A] middleware.ts
      ├── pages/
        ├── [A] _workbench-frame.ts
        ├── [M] [...page].astro
        ├── [M] about.astro
        ├── [U] analytics.astro
        ├── api/
          ├── [A] cursor-settings.ts
          ├── friends/
            ├── [A] apply-status.ts
            ├── [A] apply.ts
          ├── v1/
            ├── visit-analytics/
              ├── [U] collect.ts
        ├── [M] categories.astro
        ├── [A] circle.astro
        ├── [M] dashboard.astro
        ├── [M] friends.astro
        ├── [M] music.astro
        ├── posts/
          ├── [M] [slug].astro
        ├── [M] skills.astro
        ├── [M] tags.astro
      ├── plugins/
        ├── markdown/
          ├── code/
            ├── [M] remark-code-tree.mjs
          ├── [M] manifest.json
        ├── [M] rehype-component-artplayer.mjs
      ├── styles/
        ├── markdown/
          ├── [D] acfun.css
          ├── [D] artplayer.css
          ├── [D] bilibili.css
          ├── [U] video-embeds.css
          ├── [D] youtube.css
        ├── [M] toc.css
        ├── [M] transition.css
      ├── types/
        ├── [M] config.ts
        ├── [M] sidebarConfig.ts
      ├── utils/
        ├── [A] appearance-preview-context.ts
        ├── [A] appearance-preview-fonts.ts
        ├── [M] appearance.ts
        ├── [A] article-entrance.ts
        ├── [U] article-visit-metrics.ts
        ├── [M] banner-state.ts
        ├── [U] database-code-meta.d.mts
        ├── [U] database-code-meta.mjs
        ├── [A] design-banner-asset.ts
        ├── [A] design-preview-fixtures.ts
        ├── [A] design-preview-tutorial.md
        ├── [M] fab-controller.ts
        ├── [M] markdown-processor.d.mts
        ├── [M] markdown-processor.mjs
        ├── music/
          ├── [U] default-local-assets.ts
        ├── [A] page-widgets.ts
        ├── [M] preview-markdown.ts
        ├── [M] preview.ts
        ├── [U] public-analytics-dashboard.ts
        ├── [U] public-article-visits.ts
        ├── [U] public-visit-stats.ts
        ├── [M] responsive-utils.ts
        ├── [M] sections.ts
        ├── [M] setting-utils.ts
        ├── [A] toc-tree.ts
        ├── [U] visit-analytics-ingress.ts
        ├── [U] visit-analytics-tracker.ts
        ├── [A] widget-sections.ts
        ├── [U] workbench-ingress.ts
      ├── vendor/
        ├── web-vitals/
          ├── [U] LICENSE
          ├── [U] README.md
          ├── [U] web-vitals.d.mts
          ├── [U] web-vitals.mjs
    ├── tests/
      ├── [U] default-local-music.test.mjs
      ├── site/
        ├── [M] banner.spec.ts
        ├── [M] music-core.spec.ts
      ├── utils/
        ├── [M] markdown-assets.test.mjs
        ├── [U] visit-analytics-tracker.test.mjs
~~~

未展开路径按顶层目录汇总（仅数量，不包含媒体名称、个人数据或环境文件内容）：

| 目录 | 数量 |
|---|---:|
| web | 186 |
| admin | 108 |
| backend | 6 |
| 其他根目录文件 | 1 |
| 其他根目录文件 | 1 |
| 其他根目录文件 | 1 |
| 其他根目录文件 | 1 |
| 其他根目录文件 | 1 |
| 其他根目录文件 | 1 |
| 其他根目录文件 | 1 |
| 其他根目录文件 | 1 |
| 其他根目录文件 | 1 |
| 其他根目录文件 | 1 |
| 其他根目录文件 | 1 |
