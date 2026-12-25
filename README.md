# EysnterBlog

> 独立设计与持续演进的全栈双主题个人博客系统 · 线上地址：[https://blog.eysnter.cn/](https://blog.eysnter.cn/)

EysnterBlog 是一套前后端完全分离、基于 **MySQL 实时驱动** 的现代个人博客与内容管理平台。前台首创 **双主题完全隔离共存架构**（**样式一 · Shirone 玻璃拟态风** 与 **样式二 · 海岛手账风 Island Journal**），后台采用自研 **Cozy Admin Studio**，所有内容、评论、友链、朋友圈 RSS 聚合、相册、音乐馆、技能树、账单、访客分析与页面组件编排均可后台修改、刷新即刻生效。

---

## 核心特性

### 前台双主题共存（`web/`）
- **样式一 · Shirone 原版风**：Material 3 Expressive 动态色相、多套氛围皮肤、Banner 轮播与水波纹、背景纹理与氛围粒子、看板娘、自定义可爱光标。
- **样式二 · 海岛手账风（Island Journal）**：融合 `animal-island-ui` v4 与 `naive-icons` 手绘图标、FlatPaper 和纸胶带/手撕纸/荧光笔划过工艺、暖奶油日间与暖木炭暗夜双模式、全站 23+ 页面完整覆盖。
- **全站功能矩阵**：
  - 博客文章（拖拽排序 + 置顶 + 封面策略 + 增强 Markdown 扩展：代码树、文件树、Expressive Code、KaTeX、Mermaid、剧透黑幕、选项卡、视频与 GitHub 卡片 + 灯箱缩放 + TOC 滚动跟随）
  - 原生 MySQL 评论系统 & 留言板（嵌套回复、点赞、QQ 邮箱头像、审核开关、敏感词过滤）
  - 友人账 & 朋友圈 RSS 聚合（在线申请友链、进度查询、后台审核、定时抓取好友文章）
  - 站点观测仪表盘（实时在线人数、PV/UV 趋势、设备/浏览器/页面统计、手绘 Island Charts）
  - 音乐馆（黑胶唱片机、歌单切换、进度拖动、侧栏迷你随身听）、生活日记、光影相册、追番清单、技能树与雷达图、站点罗盘、时间轴、项目集、建站透明账本、更新日志、赞助鸣谢、RSS/Atom 订阅。

### 后台工作室（`admin/`）
- **Cozy Admin Studio**：治愈系玻璃卡片工作台、五维聚合导航 + 底部 Dock、全套 SVG 手绘图标、可撤销/重做历史栈与草稿守卫。
- **双主题外观管理 & 实时预览**：支持全站默认风格设定、访客自由切换控制、Shirone 与海岛手账风独立专属配置、双主题真机无凭据实时预览。
- **按页独立可视化组件编排（Page Widgets Studio）**：支持主页/文章/友人账/朋友圈/音乐馆/技能/仪表盘等页面独立拖拽左右侧栏组件、添加自定义组件（Markdown / 海报 / 链接 / 倒计时）。

### 后端服务（`backend/`）
- **FastAPI + MySQL + SQLAlchemy + S3/OSS**：统一的公共读取接口（`/public/*`、`/articles*`）与 JWT 鉴权管理接口（`/api/v1/*`），内置访客匿名统计、RSS 朋友圈抓取、评论审核与对象存储代理。

---

## 项目目录结构

```text
EysnterBlog/
├── web/          # 前台 SSR 应用（Astro 7 + Svelte 5 + React 19 + Tailwind CSS 4 + animal-island-ui）
├── admin/        # 后台管理工作台（React 19 + TypeScript + Vite 7 + CodeMirror + ECharts）
├── backend/      # 后端 API 服务（FastAPI + SQLAlchemy + PyMySQL + S3/OSS）
├── start.ps1     # Windows 一键启动全栈开发环境脚本（MySQL + OSS + API + Admin + Web）
└── README.md     # 项目总览文档
```

---

## 本地快速启动

1. **一键启动全栈服务（Windows PowerShell）**：
   ```powershell
   .\start.ps1
   ```
2. **默认本地端口**：
   - 博客前台：`http://127.0.0.1:13471/`
   - 后台工作台：`http://127.0.0.1:15173/`
   - FastAPI 接口：`http://127.0.0.1:18001/`
   - 本地 MySQL：`127.0.0.1:15316`
   - 本地对象存储：`127.0.0.1:19001`

各子项目开发与构建命令请分别查阅：
- [web/README.md](./web/README.md)
- [admin/README.md](./admin/README.md)
- [backend/README.md](./backend/README.md)

---

## 开源致谢

EysnterBlog 的早期原型与部分设计灵感借鉴了以下优秀开源项目，在此诚挚致谢：
- [Astro](https://astro.build/) / [Svelte](https://svelte.dev/) / [React](https://react.dev/) / [FastAPI](https://fastapi.tiangolo.com/)
- [animal-island-ui](https://github.com/guokaigdg/animal-island-ui) & [naive-icons](https://github.com/guokaigdg/naive-icons)
- 早期界面风格参考：Shirone、WitchBlog、FlatPaper、Firefly 等开源社区作品
