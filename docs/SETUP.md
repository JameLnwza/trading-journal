# 部署指南

从零到手机上能用，大约 20 分钟。全部免费额度内。

---

## 第 1 步 · 建立 Supabase 项目

1. 打开 <https://supabase.com>，用 GitHub 或邮箱注册。
2. 点 **New project**：
   - **Name**：`jun-trading-journal`
   - **Database Password**：点 Generate，**复制下来存到密码管理器**（之后不会再显示，但日常使用用不到它）
   - **Region**：选 `Southeast Asia (Singapore)` — 离你最近，速度最快
3. 点 **Create new project**，等 2 分钟建好。

---

## 第 2 步 · 建立数据表

1. 左侧菜单点 **SQL Editor** → **New query**。
2. 打开项目里的 `supabase/schema.sql`，**全选复制**，粘贴进去。
3. 点右下角 **Run**（或 Ctrl+Enter）。看到 `Success. No rows returned` 就对了。
4. 再开一个 **New query**，同样把 `supabase/storage.sql` 全部粘贴进去，**Run**。

> 这一步建立了 11 张表、R 倍数的自动计算、`trades_enriched` 视图、
> 每张表的 Row Level Security（只有你自己能读自己的数据），以及截图的私有存储桶。

检查：左侧点 **Table Editor**，应该能看到 `trades`、`daily_plans`、`strategies` 等表。

---

## 第 3 步 · 拿到连接密钥

1. 左侧最下方 **Project Settings**（齿轮）→ **Data API**。
2. 复制两个值：
   - **Project URL** — 长得像 `https://abcdefgh.supabase.co`
   - **anon public** key — 很长的一串（在 **API Keys** 分页里）

> `anon` key 是设计成可以公开的，配合 RLS 使用是安全的。
> 千万**不要**用 `service_role` key，那个能绕过所有权限。

---

## 第 4 步 · 本地跑起来

在 `专案资料夹` 打开终端：

```bash
npm install
```

编辑 `.env.local`，把两行换成你刚复制的真实值：

```
NEXT_PUBLIC_SUPABASE_URL=https://你的项目.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=你的-anon-key
```

然后启动：

```bash
npm run dev
```

打开 <http://localhost:3000>。

---

## 第 5 步 · 建立你的账号

1. 登录页点 **No account yet? Create one**。
2. 填邮箱和密码（至少 8 位）→ **Create account**。

**如果提示要去邮箱确认**，两种做法选一个：

- **A（推荐，单人使用）**：Supabase → **Authentication** → **Sign In / Providers** →
  找到 **Email** → 关掉 **Confirm email** → Save。回来重新注册一次。
- **B**：去邮箱点确认链接，再回来登录。

登录成功后，app 会自动帮你建好：
- 三个账户：Main、Second、Futures
- 六个品种：MNQ、XAUUSD、XAGUSD、NAS100、EURUSD、USDJPY
- 八个 confluence：Absorption、Bubble、TCISD、GEX Level 等
- 十个 rule break：Overtrading (OVT)、FOMO Entry、Revenge Trade、Moved TP 等

---

## 第 6 步 · 改成你自己的门派 ⭐

点右上角齿轮进 **Settings** → **Strategies**。

那里有四个占位 `Strategy 1-4`。**把它们改成你真正的 3-4 个交易门派名字。**
改完点空白处就自动保存。

这一步很重要 —— 后面所有「哪个门派胜率高」的统计，都是按这个分组的。

顺便看一下 **Confluences** 和 **Rule breaks**，加上我漏掉的、删掉你不用的。

---

## 第 7 步 · 部署到云端

### 7a. 推到 GitHub

```bash
git init
git add .
git commit -m "Trading journal"
```

去 <https://github.com/new> 建一个**私有** repo（名字随意，比如 `trading-journal`），
然后照 GitHub 给的命令推上去：

```bash
git remote add origin https://github.com/你的用户名/trading-journal.git
git branch -M main
git push -u origin main
```

> `.gitignore` 已经排除了 `.env.local`，密钥不会被推上去。

### 7b. Vercel

1. <https://vercel.com> 用 GitHub 登录。
2. **Add New** → **Project** → 选你刚建的 repo → **Import**。
3. 展开 **Environment Variables**，加两个（和 `.env.local` 里一模一样）：
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
4. **Deploy**。等 1-2 分钟。

拿到网址，长得像 `https://trading-journal-xxx.vercel.app`。

### 7c. 告诉 Supabase 这个网址是合法的

Supabase → **Authentication** → **URL Configuration**：

- **Site URL**：填你的 Vercel 网址
- **Redirect URLs**：加一条 `https://你的网址.vercel.app/**`

不做这步，线上登录会失败。

---

## 第 8 步 · 装到手机

**iPhone（Safari）**
打开你的 Vercel 网址 → 底部分享按钮 → **加入主画面**

**Android（Chrome）**
打开网址 → 右上角三个点 → **安装应用程序** / **加到主屏幕**

装完就是一个独立 App 图标（三根蜡烛），没有浏览器地址栏，
截图可以直接从相册上传或用相机拍。

---

## 日常流程

| 时间 | 做什么 |
| --- | --- |
| 开盘前 | `Plan` → 写今天的 bias、关键价位、新闻、**最多几单**、**最多亏几 R** |
| 每笔单 | `Log` → 填完八个区块。**第 5 区「Discipline」要诚实** |
| 收盘后 | 回到今天的 Plan → 填 day review，勾「有没有照计划走」 |
| 每周 / 每月 | `Analytics` → 切换周期 → 看各维度胜率 |

### 一定要填的三个字段

没有这三个，这笔单就无法进入统计：

1. **Entry price**
2. **Stop price** ← 这个决定 1R 是多少
3. **Exit price**

MAE / MFE 是选填，但填了才能回答「我的止损是不是太紧」「止盈是不是太早」。

---

## 常见问题

**登录后一片空白 / 报错 `relation does not exist`**
schema.sql 没跑成功。回 SQL Editor 重跑一次，看有没有红色错误。

**截图上传失败**
storage.sql 没跑。Supabase → **Storage** 里应该有一个叫 `screenshots` 的桶。

**改了 `.env.local` 没生效**
Next.js 的环境变量在启动时读取。停掉 `npm run dev`（Ctrl+C）重新启动。

**线上登录一直跳回登录页**
第 7c 步的 Site URL / Redirect URLs 没设。

**想改回浅色主题**
App 跟随系统。Windows 设定 → 个人化 → 色彩 → 改成「浅色」即可。

---

## 之后要做的事

- 用满两周，累积 20-30 笔单，Analytics 才开始有话可说
  （旧数据没有 entry/stop 价格，算不出 R，会作为「历史参考」标记导入）
