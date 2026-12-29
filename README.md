# Jun 交易日誌

繁體中文 | [English](README.en.md)

個人交易日誌網站。重點不只是記錄交易，而是讓紀錄可以拿來**統計和檢討**。

每筆交易都用 **R**（風險倍數，賺賠是當初願意承擔風險的幾倍）計算，不看金額，所以 MNQ 和 XAUUSD 這類不同商品可以放在一起比較。每筆交易也會標記**有沒有遵守規則**，用來回答一個純文字日誌答不了的問題：

> 虧錢的是我的交易系統，還是我的習慣？

![總覽：淨 R、資金曲線，以及守規則與違規交易的結果比較](docs/images/dashboard.zh.jpg)

![月曆：每日與每週的盈虧合計](docs/images/calendar.zh.jpg)

*截圖內容都是虛構的示範資料。*

## 主要功能

- **總覽**：淨 R、勝率、期望值、資金曲線，並比較守規則和違規的交易
- **交易與日曆**：逐筆紀錄，也能用月曆看每天和每週的結果
- **計劃與復盤**：開盤前寫計劃，收盤後和每週回頭檢討
- **分析**：依策略、時段、進場訊號、違規類型等拆開比較
- **現象觀察**：記錄市場規律出現的次數與兌現率
- 介面可切換中文（簡體）與英文，支援深淺色，也能安裝到手機和電腦桌面

## 使用技術

- **Next.js 15**（App Router、TypeScript、Tailwind CSS v4）
- **Supabase**：PostgreSQL 資料庫、登入驗證、私有截圖儲存空間
- **Vercel**：網站部署
- **Vitest 與 GitHub Actions**：自動測試與檢查

## 安裝

需要一個 Supabase 專案和一個 Vercel 帳號，兩者都有免費方案。逐步說明請看[部署指南](docs/SETUP.md)（簡體中文）。

```bash
npm install
```

1. 建立 Supabase 專案。
2. 在 SQL Editor 依序執行 `supabase/schema.sql` 和 `supabase/storage.sql`。
3. 把 `.env.local.example` 複製成 `.env.local`，填入專案網址和 anon key。
4. 執行 `npm run dev`，打開 <http://localhost:3000> 並建立帳號。

第一次登入時，系統會自動建立預設的帳戶、商品、進場訊號和違規類型。接著到**設定**，把四個預設策略改成自己的策略名稱。

## 資料設計

| 資料表 | 內容 |
| --- | --- |
| `daily_plans` | 每天一份盤前計劃：方向、關鍵價位、新聞、交易次數與虧損上限、心情 |
| `trades` | 每筆交易一列：計劃價位、執行結果、紀律、心理狀態、檢討 |
| `strategies` | 交易策略，每筆交易選一個 |
| `confluences` | 支持進場的訊號，每筆交易可選多個 |
| `rule_breaks` | 違規類型，每筆交易可選多個 |
| `trade_screenshots` | 圖表截圖，存放在私有空間 |
| `reviews` | 週、月、年的復盤筆記 |

`trades` 有五個欄位由 PostgreSQL 直接計算，因此不會和原始價格對不上：

| 欄位 | 意思 |
| --- | --- |
| `risk_per_unit` | `abs(entry - stop)`，也就是 1R |
| `planned_rr` | 計劃中的盈虧比 |
| `r_multiple` | 實際結果，以 R 表示 |
| `mae_r` | 持倉期間最大的不利幅度 |
| `mfe_r` | 持倉期間最大的有利幅度 |

`trades_enriched` 檢視表另外提供 `seq_no`（當天第幾筆）和 `prev_outcome`（上一筆的結果），用來分析過度交易和報復性交易。

每張資料表都啟用 Row Level Security，使用者只能讀取自己的資料。

## 常用指令

```bash
npm run dev        # 本機開發
npm run build      # 正式版打包
npm run typecheck  # 型別檢查
npm test           # 單元測試
```
