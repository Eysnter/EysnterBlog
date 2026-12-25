# EysnterBlog Admin（Cozy Admin Studio 后台工作台）

EysnterBlog 的现代化内容与外观管理后台，基于 **React 19 + TypeScript + Vite 7 + CodeMirror 6 + ECharts/Recharts** 构建。

---

## 核心模块

- **仪表盘与分析**：站点运营总览、趋势折线图、热力图、实时日志、访客来源与热门页面分析。
- **内容与社区管理**：
  - Markdown/MDX 文章编辑器（拖拽排序、置顶、封面开关、实时增强预览）
  - 日记/动态管理（图片上传/外链、Markdown 渲染、导入导出）
  - 原生评论审核与管理（待审/已通过/垃圾箱、站主回复、置顶）
  - 友人账管理与友链申请审批、朋友圈 RSS 源同步
  - 音乐馆、相册、追番、技能树、项目集、时间轴、更新日志、建站账单、赞助鸣谢
- **双主题外观与组件工作室（`src/pages/Appearance.tsx`）**：
  - 支持 **样式一（Shirone）** 与 **样式二（海岛手账风）** 默认切换与专属配置
  - 按页独立左右侧栏组件编排与自定义组件（`PageWidgetsManager`）
  - 无凭据安全沙盒双主题实时预览（`AppearanceLivePreview`）

---

## 常用命令

```bash
# 安装依赖
npm install

# 启动本地开发服务器（默认代理至 http://127.0.0.1:18001）
npm run dev

# 运行自动化单元测试
npm test

# TypeScript 类型检查与生产构建
npm run build
```
