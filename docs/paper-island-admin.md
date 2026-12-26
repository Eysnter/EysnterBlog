# 纸岛工作室（Paper Island）后台改造

## 使用方式
后台 → 小屋设置 → 后台样式 → 纸岛工作室。Cozy Studio 保留，已下线的经典后台不恢复。新样式选择只改变管理界面，不改变 Shirone 或海岛手账访客端主题、文章内容及组件实际尺寸。

## 视觉系统
- `admin/src/components/PaperIslandShell.tsx`：独立的活页导航，置顶文章创作/页面组件，分组栏目、搜索、明暗、账号入口、移动抽屉；高频工作台打开时让出空间。
- `admin/src/components/PaperIslandPrimitives.tsx/css`：按钮、原创动物入口标识、日期纸签、样式缩略图；原生可聚焦控件。
- `admin/src/styles/paper-island-theme.css`：纸张颜色、统一边框、按钮/输入/滑块/卡片与桌面仪表盘令牌。仅 `data-admin-style=paper-island` 生效。
- `admin/src/components/PaperIslandWorkbench.css`：组件工作台格纸画布、库/属性/编排；沿用原有的真实主题预览、选中拖拽、移动端与全屏机制。
- `admin/src/pages/ArticleWorkbench.css`：文章工作台纸张布局，真实 Markdown 渲染、目录及同步滚动不被替换。
- 背景默认不加载壁纸；显式选择自定义壁纸后才使用遮罩、漂移和模糊。

## 功能
- 访客分析仅从新版自建访问统计读取。旧独立访客分析路径重定向到新版，旧聚合 API 退役；外接 Umami/oddmisc 的运行路径和依赖已移除。独立运维请求日志与历史数据库保留，避免数据损失；内容统计、站点运行天数及公开统计仍提供。
- 主题快速个性化：Shirone 与海岛各自编辑、指定原生主题预览、直达对应页面组件工作台。共用设置单独分组，详细设置按需挂载。
- 字体页面以文章标题、正文、代码与卡片排版展示即时效果，保留原字体资源和上传能力。
- 账号与安全：修改用户名或密码必须验证当前密码，验证新密码强度及重名；修改后撤销旧会话并重新登录。既有刷新会话升级路径保留，无数据库迁移。
- 文章预览公开字体通过限定只读文件通道加载。保持隔离 iframe 与原有认证策略。

## 参考与资源
以下区分直接复用和视觉参考，避免把插画站的素材许可错误理解成可随开源项目二次分发。

- Animal Island UI v0.9.8: https://github.com/guokaigdg/animal-island-ui — MIT。实际使用项目本机参考库的 footer-tree 插画，以及按其按钮按压交互适配的原生组件。许可位于 `admin/public/paper-island/ANIMAL-ISLAND-UI-LICENSE.txt`。
- Naive Icons: https://github.com/guokaigdg/naive-icons — MIT，参考提交 4d025b0。直接接入 28 张手绘导航 SVG；原始许可 `admin/public/paper-island/naive/LICENSE.txt`。
- SketchUI: https://sketchui.sanjoydev.com/docs/components/doodle_grid_background — 参考网格纸画布，独立 CSS。
- Looseleaf: https://kevintngo.github.io/looseleaf/#/blocks/sidebar-12 — 参考活页导航与层级组织。
- Ephemera: https://ephemera.kerrshift.com/ — 参考压纸按钮、信纸、分组标签。
- With Icons: https://withicons.com/live.html — 参考数据驱动日期签，使用本项目自己的组件实现。
- ONWA、Yuru Sozai、PiyotaSo、No Copyright Girl、Girly Sozai：参考动物与手绘的视觉语言。兔兔和狸猫入口插画为本地原创 SVG；未批量搬运或热链这些插画网站的素材。

## 验证
后台完整自动化测试 150 项通过。另有真实 Chrome 的样式切换、组件工作台、文章工作台、字体、快速个性化、统计退役及账号安全的独立烟测。涉及账号/个性化写入的浏览器测试均拦截使用虚拟数据，不修改本地正式内容或账户。
