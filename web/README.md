# EysnterBlog Web（前台 SSR 应用）

EysnterBlog 的前台渲染服务，基于 **Astro 7 SSR（Node Standalone）+ Svelte 5 + React 19 + Tailwind CSS 4 + animal-island-ui** 构建，采用 **双主题隔离共存架构**，实时对接 `backend/` 的 MySQL 数据。

- 线上站点：[https://blog.eysnter.cn/](https://blog.eysnter.cn/)
- 仓库地址：[https://github.com/Eysnter/EysnterBlog](https://github.com/Eysnter/EysnterBlog)

---

## 双主题架构说明

| 风格标识 | 名称 | 核心布局与技术栈 |
| --- | --- | --- |
| `shirone` | 样式一 · Shirone 原版风 | `src/layouts/Layout.astro` + `MainGridLayout.astro`（M3E 动态色相、Svelte 5、Swup、Banner 轮播） |
| `island-journal` | 样式二 · 海岛手账风 | `src/layouts/IslandJournalLayout.astro` + `src/components/island-journal/*`（React 19、`animal-island-ui` v4、`naive-icons`、手账纸纹与和纸胶带） |

主题解析由 [src/utils/site-theme.ts](./src/utils/site-theme.ts) 在 SSR 阶段统一完成，优先级为：`?siteTheme=` 预览参数 → 访客 Cookie（`eysnter_site_theme`）→ 后台 MySQL 全局默认设置。两套主题 CSS 严格按作用域隔离，互不污染。

---

## 常用命令

```bash
# 安装依赖（使用 pnpm）
pnpm install

# 类型与 Astro 检查
npx astro check

# 生产 SSR 构建
npx astro build

# 启动生产 SSR 服务（127.0.0.1:13471）
HOST=127.0.0.1 PORT=13471 ASTRO_NODE_LOGGING=disabled BLOG_API_ORIGIN=http://127.0.0.1:18001 node dist/server/entry.mjs
```

---

## 核心目录

- `src/pages/`：全站 SSR 页面路由（文章、归档、分类、标签、仪表盘、留言板、友人账、朋友圈、日记、音乐馆、相册、追番、技能树、罗盘、时间轴、项目、更新日志、账单、赞助、关于、RSS/Atom）及 API 代理（`src/pages/api/`）。
- `src/components/island-journal/`：海岛手账风全部页面视图、动态侧边小组件、顶栏、云朵搜索弹窗、便携抽屉与原生评论组件。
- `src/layouts/`：样式一与样式二独立布局壳。
- `src/utils/`：外观配置合并、双主题解析、Markdown 增强渲染管线、访客匿名统计与预览沙盒上下文。
