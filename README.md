# NCL 新构思 · 品牌站 + 内容后台

灯具品牌 **NCL 新构思**（广东 · 全球）的官网，以及一套自己维护内容的后台。
前台是静态页面，文字/图片/影片由后台写入的内容接口驱动；后端是**零依赖的 Node 进程**，数据存在一个 **SQLite 数据库**里（Node 22 内置驱动，无额外服务）。

| | 地址 |
|---|---|
| 前台 | https://nclzs.com/ · `/collection.html`（产品）· `/product.html?id=`（单品）· `/projects.html`（项目）· `/project.html?id=`（单个项目） |
| 后台 | https://nclzs.com/admin/ |
| 接口 | https://nclzs.com/api/… |
| 服务器 | 120.24.169.250（阿里云轻量应用服务器，Alibaba Cloud Linux 4） |

---

## 1. 技术选型

| 层 | 实现 | 规模 |
|---|---|---|
| 前台 | 纯 HTML + CSS + 原生 JS，**无构建、无框架**；GSAP 3.13 本地内置 | `site.js` 344 行 / `main.js` 713 行 / `i18n.js` 325 行 |
| 后台 | 纯 HTML + 原生 JS，**无构建、无框架** | `admin.js` 1666 行 / `admin.css` 574 行 |
| 后端 | **Node.js 22，零 npm 依赖**（`node:http` / `fs` / `crypto`） | `app.js` 852 行，22 个接口 |
| 存储 | **SQLite**（`ncl.db`，WAL + 外键）+ `uploads/` + JSON 导出快照 | 9 项目 / 120 商品 / 6 分组（+ 40 条专利数据留库） |
| 运行 | systemd `ncl-api` → `127.0.0.1:8787`；nginx 1.30.4 反向代理 | HTTP/2 + TLS 1.2/1.3（Let's Encrypt） |

为什么用 SQLite 而不是 MySQL/PostgreSQL：写入频率低、单管理员、单进程，不需要独立数据库服务；`node:sqlite` 是 Node 22 内置的，仍然是零 npm 依赖、单文件、可整库备份。它带来的是**事务**（一次保存在一个事务里全部成功或全部回滚）、**外键**（删分组自动清关联）、**索引**与真正的 SQL 查询。

---

## 2. 目录结构

```
NCL/
├── home/                 前台静态站点（部署到 /var/www/ncl/current）
│   ├── index.html        扉页 + 项目牌堆 + 工艺段 + 页脚
│   ├── collection.html   产品页（分组 + 图版，每张图跳单品页）
│   ├── product.html      单个产品：大图 + 型号尺寸 + 分组 + 询价
│   ├── projects.html     项目列表（三列卡片，点进各自的项目页）
│   ├── project.html      单个项目：同一套详情页逻辑（detail.js）
│   ├── site.js           把 /api/site.js 的内容渲染进页面（含 ?preview=1 预览）
│   ├── main.js           牌堆旋转、滚轮门控、菜单、影片、入场
│   ├── i18n.js           中 / 英 / 阿 切换（按英文原文做字典）
│   ├── media/            图片与影片（不进 git）
│   └── README.md         前端的动效与交互设计说明（很详细，改视觉前先读）
├── backend/              后端 = 接口 + 后台界面 + 部署脚本（一个文件夹）
│   ├── server/
│   │   ├── app.js        全部后端逻辑（API + 静态 + 上传）
│   │   ├── seed.json     全新安装的初始内容
│   │   ├── dev.ps1       本地起站点 + 后台
│   │   ├── migrate.js    给旧内容补新字段（可重复执行）
│   │   ├── fix-project-order.js  按原始顺序恢复牌堆
│   │   ├── tools/        一次性内容生成脚本存档
│   │   └── README.md     接口表、存储结构、备份恢复
│   ├── admin/            后台界面（部署到 /opt/ncl-api/admin）
│   ├── deploy/
│   │   ├── pack.py       给页面资源打 ?v=<stamp> 并打包 zip
│   │   ├── deploy.ps1    上传并切换 releases/current
│   │   ├── nginx-ncl.conf 站点 server 块（HTTP→HTTPS）
│   │   ├── ncl-static.conf 静态资源 / 缓存 / API 反代
│   │   ├── ncl-sec.conf  安全响应头
│   │   ├── ncl-api.service systemd 单元
│   │   └── certbot-renew.* 证书续期
│   ├── server/db.js      SQLite 结构、读写与事务
│   ├── server/db-cli.js  维护命令：stats / import / export
│   ├── data/content.snapshot.json   线上内容快照（本地开发用）
│   └── README.md         后端总览
├── react/                React 19 等价移植，**未部署**，仅留档
└── backup/               历史回滚点
```

---

## 3. 架构

```
浏览器
 ├── /、/collection.html、/product.html、/projects.html、/project.html ──► nginx ──► /var/www/ncl/current
 │      └── 加载 /api/site.js（内容打包成脚本）──► nginx ──► node:8787
 ├── /admin/ ────────────────────────────────► nginx ──► /opt/ncl-api/admin（静态）
 │      └── /api/auth/*、/api/admin/* ────────► nginx ──► node:8787
 └── /uploads/* ──────────────────────────────► nginx ──► /var/www/ncl-data/uploads
```

- **同源**：接口和页面同域，所以没有 CORS，登录 Cookie 用 `HttpOnly + SameSite=Strict + Secure`
- **内容以脚本形式下发**：`/api/site.js` 把内容写成 `window.NCL_SITE_DATA`，页面解析前就能拿到，不需要"先 fetch 再渲染"的空窗期
- **有兜底**：接口挂了，页面显示 HTML 里原有的静态内容，不会白屏
- **代码与内容分离**：代码在 `releases/<时间戳>`，内容在 `/var/www/ncl-data` —— 换版本不动内容，改内容不用重新部署

---

## 4. 后台能做什么

五个页签 + 右上角账号菜单（专利页已下线，数据仍保留在库里）：

| 页签 | 能力 |
|---|---|
| **扉页** | 大标题（逐行，支持 `<em>` 做铜色斜体）、副标题、按钮文字、眉标；1080p / 720p 影片与海报；**预览**（未保存内容直接看真实效果） |
| **项目页** | 「项目仓库 / 展示项目」两栏；搜索、分页、新增、批量删除（弹卡选择 + 二次确认）、点卡片改详情、展示区**拖拽排序** |
| **工艺段** | 三个分区：段落标题 / 图文块（可增删排序、左右版式、视差）/ 收尾块（大图 + CTA） |
| **产品页** | 同上两栏 + 左侧**分组侧栏**（可编辑分组：增删改名，删分组只摘标签不删商品）；一个商品（= 一个型号）可属于**多个分组**；商品详情里编辑「尺寸 + 灯头数 + 多张图片」；展示区按分组筛选 + 拖拽排序 |
| **页脚** | 只维护「Connect with us」：表格式列表（名称 / 平台 / 链接），点行开详情改备注，批量删除弹卡选择，改动即时保存 |
| **账号菜单** | 修改密码（当前 + 新密码 + 确认）、退出登录 |

通用交互：所有图片上传都在浏览器端**裁成 4:5、缩到 1000~1920px、转 WebP** 后再传；保存按钮有「保存中…」禁用态；弹窗支持嵌套（在删除卡里打开详情，关闭后回到原卡片）。

---

## 5. 数据结构（SQLite）

库文件 `/var/www/ncl-data/ncl.db`，WAL 模式、外键打开。九张业务表 + 一张账号表：

| 表 | 存什么 |
|---|---|
| `meta` | `version`、`updated_at` |
| `cover` | 扉页：标题行数组（JSON 列）、副标题、按钮、影片 1080/720、海报 |
| `projects` | 项目卡：名称、说明、图片、alt、`displayed`、`display_order` |
| `groups` | 产品分组：id、锚点、标题、说明、排序 |
| `products` | 型号：型号名、`displayed`、`display_order`、封面 |
| `product_variants` | 一个型号下的尺寸 + 灯头数（一个尺寸可以有多个灯头数） |
| `variant_images` | 每个「尺寸 + 灯头数」的一条图片（可多张，按顺序） |
| `product_groups` | 商品 ↔ 分组的**多对多**关联（`ON DELETE CASCADE`） |
| `patents` | 专利：名称、编号、图片、`displayed`、`display_order` |
| `craft` / `craft_plates` | 工艺段：文字块单行 + 图文块多行（含视差、版式） |
| `footer` / `footer_columns` / `footer_items` / `footer_base` | 页脚：品牌、列、每列的链接/文字/社交、底部小字 |
| `users` | 管理员：邮箱、scrypt 哈希、创建与改密时间 |

- 前台只收到 `displayed = 1` 的行，按 `display_order` 排序
- 图片路径是站点相对路径（`media/…`）或 `/uploads/…`
- 每次写入仍会导出 `content.json`（可读快照）并在 `backups/` 留一份最近 20 个的副本，方便回滚与本地开发

查看/维护：

```bash
cd /opt/ncl-api
NCL_DATA=/var/www/ncl-data node db-cli.js stats      # 行数 + 完整性检查
NCL_DATA=/var/www/ncl-data node db-cli.js export /tmp/ncl.json
```

## 6. 本地开发

```powershell
.\backend\server\dev.ps1            # http://127.0.0.1:8788（站点 + 后台）
```

- 使用 `.devdata/`（首次从 `data/content.snapshot.json` 复制），**不碰线上**
- 首次启动会在控制台打印随机管理员密码；之后在后台右上角「修改密码」
- 想重置本地数据：删掉 `.devdata/` 再启动
- 前台预览模式：`http://127.0.0.1:8788/?preview=1&plain=1`（后台「预览」按钮就是用它）

更新内容快照（把线上内容拉到本地）：

```powershell
scp -i <key> root@120.24.169.250:/var/www/ncl-data/content.json backend\data\content.snapshot.json   # 导出快照，每次保存都会更新
```

---

## 7. 部署与运维

```powershell
# 1) 打包：给 css/js/html 的资源引用打版本号，生成 zip
python backend\deploy\pack.py 20261122a

# 2) 上传并切换
.\backend\deploy\deploy.ps1 -User root -HostName 120.24.169.250 -IdentityFile <key>
```

- 发布目录 `/var/www/ncl/releases/<时间戳>`，`current` 是指向它的软链；回滚就是改软链
- 只改单个文件时可以直接 `scp` 到当前 release（**必须同步改 `?v=` 版本号**，否则浏览器用旧缓存）
- 后端改动：`scp backend\server\app.js` → `node --check` → `systemctl restart ncl-api`
- 证书：Let's Encrypt（`nclzs.com` + `www`），`/etc/cron.d/certbot-renew` 每天两次调 `/usr/local/sbin/ncl-certbot-renew.sh`；`certbot renew --dry-run` 已验证
- 备份：`/var/www/ncl-data/backups/` 保留最近 20 份；整目录备份 `tar -czf ncl-data-$(date +%F).tgz -C /var/www ncl-data`
- 统计：`journalctl -u ncl-api`（启动/改密日志）、`/var/log/nginx/access.log`

细节见 [`backend/deploy/README.md`](backend/deploy/README.md) 与 [`backend/server/README.md`](backend/server/README.md)。

---

## 8. 已知限制与后续方向

| 限制 | 现状 | 打算 |
|---|---|---|
| 单管理员 | `users` 表支持多用户，但没有管理界面 | 需要多人时再加 |
| 无并发保护 | 两个标签页同时保存仍是后写覆盖先写（事务只保证不写坏，不保证不覆盖） | 加 `revision` 列 + `If-Match`（推荐先做） |
| 整文档重写 | 每次保存在一个事务里重建全部行（150 行，毫秒级） | 到万级改为按行增量更新 |
| `node:sqlite` 属实验 API | 启动日志有一条 ExperimentalWarning，功能稳定 | Node 24 转正后自然消失 |
| 备份同盘 | `backups/` 与 `ncl.db` 在同一块盘 | 加每日异地 `tar` |
| 拖拽排序 | HTML5 DnD，触摸屏不触发 | 需要的话加 Pointer Events 兜底 |
| React 版 | `react/` 是等价移植，未部署、未跟进最新改动 | 只作留档 |

已经落在 SQLite 上；再往上（多机部署、几十人同时编辑、需要独立数据库运维备份策略）才考虑 PostgreSQL/MySQL，届时代价是引入驱动与一个需要维护的服务。

---

## 9. 约定

- 后端**不加 npm 依赖**；前端**不加构建步骤**（这样部署就是拷文件，出问题也能直接看源码）
- 任何改动的资源都要替换 `?v=<stamp>`，否则用户拿不到新版
- 视觉/动效改动先读 [`home/README.md`](home/README.md)，那里记录了每个动效的数值与取舍
- 语言切换是 `home/i18n.js` 里的手写字典（英文原文 → 中/阿），没有机器翻译；
  新增文案用 `backend/server/tools/i18n-scan.js` 检测并生成词条（见 server/README）
- 内容改动走后台；`content.json` 现在是导出快照，直接改它不会影响数据库（要用 `db-cli.js import --force` 显式导入）
