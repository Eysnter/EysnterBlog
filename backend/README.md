# EysnterBlog Backend（FastAPI 后端服务）

EysnterBlog 的统一数据与业务逻辑层，基于 **FastAPI + SQLAlchemy + PyMySQL + MinIO/S3** 构建，为前台 `web/` 与后台 `admin/` 提供实时数据持久化与聚合能力。

---

## 核心接口分组

- **公开内容读取**：
  - `/articles`、`/articles/{id}`：公开文章列表与详情（按置顶 → 手动排序 → 发布时间输出）
  - `/public/{section}`：日记、相册、音乐馆、追番、技能树、项目、时间轴、罗盘、友人账、朋友圈、更新日志、建站账单、赞助鸣谢、关于页等数据
  - `/public/comments*`：原生 MySQL 评论读取、提交与点赞
  - `/api/v1/site-config/public`：站点基础信息与完整外观 JSON 配置（含双主题设置）
  - `/api/v1/visit-analytics/public/*`：公开匿名仪表盘与文章阅读量统计
- **后台管理接口（`/api/v1/*`，JWT 鉴权）**：
  - 文章 CRUD 与拖拽排序、友链及友链申请审批、朋友圈 RSS 抓取、评论审核、站点配置与外观持久化、文件与图片对象存储上传及代理（`/api/v1/proxy/oss/*`）、实时系统日志与访问统计。

---

## 本地启动

后端依赖与环境变量由根目录 `start.ps1` 自动配置并拉起，也可手动运行：

```bash
uvicorn preview:app --host 127.0.0.1 --port 18001
```

主要环境变量：
- `DATABASE_URL`：MySQL 连接串（如 `mysql+pymysql://root:<pass>@127.0.0.1:15316/phase3`）
- `MINIO_ENDPOINT` / `MINIO_BUCKET_NAME` / `MINIO_ACCESS_KEY` / `MINIO_SECRET_KEY`：对象存储配置
- `SECRET_KEY`：JWT 会话密钥
