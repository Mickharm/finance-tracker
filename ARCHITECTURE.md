# 記帳助手 — 專案架構文件

> 給後續接手的工程師或 AI：這份文件描述專案的結構、資料模型、核心機制與開發慣例。
> 動手改code之前請先讀完「核心機制」與「注意事項」，裡面記錄了幾個違反直覺、但刻意如此設計的地方。

## 1. 專案概觀

- **用途**：Mick 與佳欣兩人共用的家庭記帳 PWA（支出預算、收入、儲蓄、持股、房產、資產淨值）。
- **形態**：單頁 React App，手機以「加入主畫面」方式安裝（iOS standalone PWA 為主要環境）。
- **後端**：Firebase（匿名登入 + Cloud Firestore），無自建伺服器。
- **部署**：GitHub Pages，網址前綴 `/finance-tracker/`。push 到 `main` 即由 GitHub Actions 自動建置部署（`.github/workflows/deploy.yml`）。
  另有**預覽版** `/finance-tracker/preview/`，由 `preview` 分支建置（見 §5.8）。

## 2. 技術棧

| 項目 | 選擇 | 備註 |
|---|---|---|
| 框架 | React 19 | 無 router，用 `currentView` state 切頁 |
| 建置 | Vite（`rolldown-vite@7.2.5`） | `package.json` 用 overrides 固定 |
| 樣式 | Tailwind CSS v4 | 5.0「京都・秋」設計系統，見 §5.7 |
| 圖示 | 自己畫的像素圖＋點陣符號 | 見 §5.7；還沒畫好的分類先用 lucide-react |
| 資料 | Firebase Auth（匿名）+ Firestore | persistent local cache 開啟 |
| 股價 | Finnhub API | 免費 key 寫在 `lib/utils.js`，localStorage 快取 5 分鐘 |

## 3. 目錄結構

```
finance-tracker/
├── index.html              # HTML 外殼：pre-loader、白畫面看門狗、preconnect
├── vite.config.js          # base 路徑 + sw-precache 外掛（自動產生 dist/sw.js，見 §5.4）
├── public/
│   ├── manifest.webmanifest  # PWA manifest（含 shortcuts 主畫面捷徑）
│   └── icon-*.png …         # App 圖示（玻璃球裡的阿奇，黑漆底）；maskable 四周留得比較多，給會裁圖示的手機用
├── .github/workflows/deploy.yml  # push main → build → GitHub Pages
├── tests/                  # 單元測試（npm test）：分類對照、跨年、固定支出入帳、三桶
├── tools/                  # set-pin.mjs 設定開啟密碼；ledger-sheet/Code.gs 是 Google 試算表的自動更新
└── src/
    ├── main.jsx            # React 掛載 + Service Worker 註冊/更新流程
    ├── App.jsx             # AppContent：全域 state、Firestore 訂閱、所有寫入 handler、
    │                       #            頁面路由（currentView）、所有「新增/編輯」Modal 的 JSX
    ├── index.css           # Tailwind 進入點 + 5.0 設計系統（色票、和紙、漆、玻璃、動畫）
    ├── assets/art/         # 畫好的圖：風景、天空、鹿、人物、頭像、圖示、材質（和英文 App 同一批）
    ├── lib/
    │   ├── firebase.js     # Firebase 初始化；匯出 auth, db, appId, LEDGER_ID（專案設定在 firebaseConfig.js）
    │   ├── constants.js    # 持股分組的配色 COLOR_VARIANTS、DEFAULT_SETTINGS、INCOME_CATEGORIES
    │   ├── utils.js        # 日期工具、evalArithmetic 計算機、haptic、股價快取、千分位
    │   ├── format.js       # 數字格式（fmt、fmtSigned、pct、short 萬/億）與兩人設定 PEOPLE
    │   │   ── 預算、分類、跨年（見 §5.5c、§5.5e、§5.9）
    │   ├── budget.js       # 固定／彈性／年度三桶怎麼分、怎麼加總
    │   ├── categoryAlias.js  # 分類的新舊名稱對照（「概念」），兩個方向都對得到
    │   ├── categoryIcons.js  # 分類 → 圖示代號、三桶的顏色
    │   ├── yearConfig.js     # 新的一年設定還沒準備好時，用去年的銜接
    │   ├── yearMemory.js     # 去年的記憶：濃縮成一份文件，一月才有建議和去年的比較
    │   ├── useYearBook.js    # 上面兩個檔給 App 用的 hook
    │   ├── recurring.js      # 固定支出自動入帳
    │   │   ── 記帳
    │   ├── quickAdd.js     # 自動分類第 1、2 層與常用建議；gemini.js 是第 3 層（AI 建議）
    │   ├── meals.js        # 兩個人每一餐有沒有交代
    │   ├── lock.js         # 開啟保護；pinHash.js 是密碼雜湊（tools/set-pin.mjs 共用）
    │   │   ── 畫面
    │   ├── pixelWorld.js   # 像素京都的引擎（風景、舞台）；pixelFrames.js 是動作圖上每一格的位置
    │   ├── uiGlyphs.js     # 介面符號（15×15 格）
    │   └── artIcons.js     # 找彩色小圖（22×22 格）
    ├── components/
    │   ├── glass.jsx       # 基礎元件：Num/Money、Vessel（玻璃球）、Tube、Segmented、SheetShell、useGhostExit
    │   ├── pixelScene.jsx  # PixelLife：什麼時候畫風景、畫多淡、舞台什麼時候在；PixelFace 頭像
    │   ├── UiIcon.jsx CategoryIcon.jsx Seal.jsx Keypad.jsx Sprite.jsx  # 符號、分類圖示、朱印與紅筆圈、數字鍵盤、單獨拿一格動作圖
    │   ├── Toast.jsx       # ToastProvider / useToast（全域訊息提示）
    │   ├── ui.jsx          # ConfirmationModal、LoadingScreen、ViewLoader（舊版表單元件已全部移除）
    │   ├── QuickAddSheet.jsx # 記帳抽屜（新增與編輯支出共用）
    │   └── v2.jsx          # 各頁共用：Hero、Section、Row、Divided、Seg、Chips、MoneyInput、TextInput、Sheet、LineChart…
    └── views/              # 每個頁面一個檔案（皆為純呈現＋自身互動，資料多由 App.jsx 傳入）
        ├── HomeV2.jsx              # 2.0 總覽（本月還能花、今天兩人與每餐、這週、今年三桶）
        ├── LedgerView.jsx          # 2.0 明細（月曆顯示每日金額／卡片＋搜尋、當日明細）
        ├── BucketAnalysis.jsx      # 分析（支出）：每月三色長條、兩人比例、分類排行；最上面可搜尋（打字或點分類，整頁只算符合的紀錄）
        ├── BudgetView.jsx          # 2.0 預算設定（三桶、分類回測、這支手機的記帳人）
        ├── IncomeView.jsx          # 2.0 收入（今年收入、本月薪水進帳、每月長條、組成、月薪、明細）
        ├── PartnerView.jsx         # 2.0 佳欣儲蓄（餘額、存入／提領、餘額走勢、依年紀錄）
        ├── PetView.jsx             # 阿奇的紀錄（基本資料、體重走勢、看診／洗澡／驅蟲／疫苗、照顧花費）
        ├── InvestmentTabView.jsx   # 2.0 持股（自行訂閱 holdings_config、抓 Finnhub 報價；買入抽屜）
        ├── StockGoalView.jsx       # 2.0 存股（今年進度、每年實際 vs 目標、換匯）
        ├── MortgageView.jsx        # 2.0 房產（本月房貸、月付階梯、每年還款、頭期款與雜支）
        └── PrincipalView.jsx       # 2.0 淨值（自行訂閱 principal_config / principal_history；結算）
```

**依賴方向**（不可反向、無循環）：`views / components → lib`；`App.jsx → 全部`。
大多數 view 是「資料從 App.jsx props 進來」；只有 `InvestmentTabView` 與 `PrincipalView` 例外，
它們自己 `onSnapshot` 訂閱自己的文件（歷史設計，props 仍傳入 `db, appId`）。

## 4. 資料模型（Firestore）

所有資料都在共用帳本路徑下（兩人共用同一份資料，見 §5.6）：

```
artifacts/finance-tracker-production/ledgers/Mick/
```

### 4.1 Collections

| Collection | 用途 | 主要欄位 |
|---|---|---|
| `transactions` | 支出 | `amount:number, type:'monthly'\|'annual', group, category, note, date:'YYYY-MM-DD', payer:'myself'\|'partner', createdAt` |
| `incomes` | 收入 | `amount, category(見 INCOME_CATEGORIES), owner:'myself'\|'partner', date, note, createdAt` |
| `salary_history` | 調薪紀錄 | `amount, owner, date, note` |
| `partner_savings` | 佳欣儲蓄 | `amount, type:'saving'\|'expense', date, note` |
| `mortgage_expenses` | 房產雜支 | `name, amount, date, note, brand, type:'down_payment'\|'misc_appliances'` |
| `mortgage_analysis` | 划算試算 | `name, amount` |
| `mortgage_funding` | 頭期款來源 | `source, amount, symbol, shares, rate, date, note` |
| `stock_goals` | 存股計畫（一年一筆） | `year, roi, firstrade, ib, withdrawal` |
| `usd_exchanges` | 美金換匯 | `date, usdAmount, rate, account:'FT'\|'IB', type:'buy'\|'sell'` |
| `pet_records` | 阿奇的照顧紀錄 | `kind:'vet'\|'bath'\|'deworm'\|'weight'\|'vaccine'\|'other', date, title, place, amount, costNote, note, weight, withCarrier, meds（只拿藥）, monthOnly（只記到月份）`；另有一筆 id＝`profile`：`kind:'profile', date:生日, name, breed, chip, homeDate` |
| `principal_history` | 淨值結算快照 | `date(ISO), netPrincipal, details(config 全文快照)` |

### 4.2 settings/（單一文件）

| 文件 | 用途 |
|---|---|
| `config_{year}`（如 `config_2026`） | **每年一份**的預算設定：`monthlyGroups[]`、`annualGroups[]`、`recurringItems[]`、`lastRecurringCheck:'YYYY-MM'`。固定支出項目可以有 `from`／`until`（`'YYYY-MM'`，選填，沒有就不限）；分類項目可以有 `was[]`（在 App 裡改名前的舊名稱） |
| `budget_v2_{year}` | 那一年的彈性每月額度：`flexMonthly` |
| `year_memory_{year}` | 那一年所有支出的濃縮（約 50 KB）：三桶合計、各分類筆數與合計、每則備註分到哪個分類。隔年用來自動分類、給常用建議、比去年花多少（見 §5.9） |
| `config_v2` | 舊版的全域鏡像。只剩兩個用途：前幾年都找不到完整設定時的最後備援；更新今年的 recurringItems / lastRecurringCheck 時同步寫一份 |
| `app_lock` | 開啟密碼的雜湊（見 §5.6） |
| `holdings_config` | 持股組合：`groups[{id,name,stocks[{symbol,purchases[{id,date,shares,price}]}]}]` |
| `principal_config` | 資產淨值編輯目前值：`assets{bank[],invest[]}, liabilities{encumbrance[]}` |

> 群組/分類是「字串比對」關聯：transaction 的 `group`/`category` 對應 settings 裡群組與項目的 `name`。改名不會搬移舊資料，
> 讀的時候由 `lib/categoryAlias.js` 對照新舊名稱（見 §5.9）。**不要直接拿 `category` 字串比對**，一律經過 `makeResolver(settings)`。

## 5. 核心機制（改動前必讀）

### 5.1 讀取：持久快取 + onSnapshot 訂閱
- `lib/firebase.js` 開啟 `persistentLocalCache`：onSnapshot 首次回呼**先來自 IndexedDB 快取**（瞬間），伺服器同步在背景進行。App 重開幾乎不等網路。
- `transactions` / `incomes` 依**年份分片訂閱**（`where date >= / <=`），切年份時增訂新分片，
  各分片結果存在 ref（`transactionDataPartsRef`）再 **k-way merge** 成單一陣列（維持 date desc）。
- 次要 collections（salary/partner/mortgage/stock…）在 App 進入 `ready` 後**統一預先訂閱**（prefetch），或使用者先切到該頁時建立；`generalSubsRef` 防重複訂閱。

### 5.2 寫入：一律非阻塞（重要！）
Firestore 的寫入 Promise 要**等伺服器 ack 才 resolve**，但本地快取在呼叫當下就生效、onSnapshot 立刻更新畫面。因此：

```js
// ✅ 正確：本專案的寫法 — 送出即返回，UI 立即回應，離線也能記帳
commit(addDoc(...));   // commit() 在 App.jsx，只負責 .catch → toast 錯誤
setIsModalOpen(false);

// ❌ 錯誤：不要這樣做 — 網路差會卡住、離線會永遠 pending
await addDoc(...);
setIsModalOpen(false);
```

唯一例外是**需要跨裝置正確性**的操作（固定支出入帳）→ 用 `runTransaction`（需要連線）。
`withSubmission` wrapper 提供 400ms 防連點與錯誤 toast。

### 5.3 每月固定支出：全自動入帳
規則在 `lib/recurring.js`（純函式，`tests/recurring.test.mjs` 有測試），由 `App.jsx` 的 recurring effect 觸發：
- 觸發條件（缺一不可）：今年自己的 `config_{今年}` **是完整的**（剛從去年帶過來、還沒寫進資料庫時先不入帳）、
  已和伺服器核對過（`onSnapshot(..., { includeMetadataChanges: true })` 的 `fromCache`）、當月有該入帳的項目、
  本次開啟還沒試過這個月（ref 防重入）。和正在看哪一年無關；App 一直開著跨到下個月也會入帳。
- 哪些項目要入帳：啟用中，而且當月在 `from`～`until` 之內。
- 三道防線不會重複入帳：① `lastRecurringCheck` 的讀和寫在同一個 `runTransaction`，兩支手機同時開也只有一支成功；
  ② 每筆的文件代號固定是 `auto-{月份}-{誰}-{名稱}`，記號不見了也不會多一筆；③ 離線時交易會失敗，連上線再試。
- ⚠️ 「和伺服器核對過」與「設定完整」這兩個條件不能拿掉，否則會用快取舊狀態誤判，或把空的設定當真。

### 5.4 Service Worker（開啟速度的關鍵）
- GitHub Pages 所有檔案只有 `cache-control: max-age=600`，沒有 SW 時每次開啟都要重新下載 ~900KB。
- `vite.config.js` 內的 **sw-precache 外掛**在每次 build 後產生 `dist/sw.js`：
  - 快取名 `ft-shell-{timestamp}-{contentHash}`；install 時用 `cache:'no-cache'` 預快取全部產物；
  - activate 時**保留最新的前一代快取**（版本交接瞬間，舊頁面還會請求舊資源——伺服器上已不存在，只能靠前一代快取），再舊的才刪；
  - fetch：導航回 `BASE`（忽略 query，deep link 才能運作）、資產先查當前快取→跨快取→網路。
- `src/main.jsx` 負責註冊與更新：新版 SW 接管時（controllerchange），**開啟 20 秒內自動 reload** 套用新版；超過 20 秒改發 `sw-updated` 事件 → App 顯示「新版本已就緒」toast，下次開啟生效。回前景（visibilitychange）會補查更新。
- `index.html` 有 12 秒**白畫面看門狗**：pre-loader 若還在就自動 reload 一次自救（sessionStorage 防循環，App 掛載成功會清旗標）。
- ⚠️ `dist/` 與 `sw.js` 都是 build 產物，**不要手動編輯**；SW 邏輯要改就改 `vite.config.js` 的模板。

### 5.5 設計系統（3.1「紙白墨金」：宣紙的白、墨色的字與按鈕、一點點金，只用淺色）
> 這一節是 3.1 的由來。材質、背景、液體的做法已經由 §5.7（5.0）取代；使用者的偏好、離場動畫、`@layer` 的規則仍然適用。

2026-11-28 3.0「琉璃」全面改版（舊的和紙風格在 `backup/pre-liquid-glass-20261128` 分支）；同一天再把配色換成「紙白墨金」。
配色是 Mick 在選色頁上一輪一輪挑出來的，方向請維持：
- 他要的是**低飽和、低調、日式**，但低飽和色直接放在白底上他覺得「很醜」；最後選的是「墨金」的淺色版「紙白」。
- **背景要淺、要乾淨、不能有形狀**（有邊緣的圖形會干擾閱讀）。特效是氣氛不是表演：**強度用「淡」**、
  **手指碰到的地方不能發光**、**不要粒子**（預覽版試過霧塵，他最後選「不要」）。
- **最上面的大數字是純墨色，不要金光**；金色只留在卡片右下的邊、金繼線、墨色按鈕上的字、年度支出。
- **裝水的球與瓶子用「清水」**：透明的玻璃＋很淡、透光的水。實色的水他覺得「不像真的水」；
  預覽版試過墨玻璃（煙墨色的玻璃＋淺色的水），他比較後選了清水。
- **不支援深色模式**（沿用 2.0 的決定）。`index.html` 宣告 `color-scheme: light only`。
- **背景**：`components/glass.jsx` 的 `<Aurora />`（`.aurora`，名稱沿用）＝宣紙的底色＋一張畫布＋和紙的顆粒。
  畫布由 `lib/inkField.js` 繪製：低解析度的**水墨**（幾團沒有邊緣的霧＋兩層雲霧紋理，慢慢飄，每秒只重畫約 9 次）。
  分頁在背景時暫停；`prefers-reduced-motion` 時只畫一張靜止的。強度寫死在 `inkField.js` 的 `K`（0.45＝淡）。
- **卡片與玻璃**（都在 `src/index.css` 的 `@layer components`）：
  - `.glass-card`：**內容卡片**，半透明的白玻璃。質感靠邊緣：左上白色高光、**右下一道金邊**、內側亮邊（厚度）、深色細外緣、柔和陰影。
    **卡片不做 `backdrop-filter`**：紙白的底很乾淨，模糊看不出差別，拿掉後捲動與背景動畫都輕很多。
    可加 `.tint-blue/rose/emerald/indigo/amber/red` 淡淡上色、`.r-tile` 用小一號圓角。
  - `.glass`：**浮在內容上方的介面**（頁首按鈕、底部導覽、子分頁），這些才是真的玻璃（`backdrop-filter`）。
    抽屜 `.sheet-panel`、對話框 `.modal-card`、提示 `.toast` 也是（抽屜幾乎不透，表單才好讀）。
  - 另有 `.glass-well`（凹槽）、`.glass-ink`／`.btn-ink`（墨色：主要按鈕與＋號，**字是淡金色 `--gold-ink`**）。
  - `.vein`：金繼線（一段 SVG 路徑，畫在卡片內容後面）。目前只用在總覽最上面那張卡。
- **色票**在 `@theme`，直接覆寫 Tailwind 色系，全部低彩度：slate＝墨與鼠（偏暖）、blue＝縹（士程）、
  rose＝退紅（佳欣）、emerald＝松葉（彈性／正向）、indigo＝青墨（固定）、amber＝金（年度）、cyan＝水淺蔥、
  **red＝茜（警示／超支／刪除，和退紅分開）**、violet＝江戸紫（AI 建議）。**不要加鮮豔的顏色**，新顏色從這幾個色系取。
  彩色文字一律用 700 以上，對比才夠。
  漸層用 `.tone-*`（`--a` 淺、`--b` 深、`--glow`），試管、長條、液體都吃這組變數。
- **字體**：全部系統字，不再下載網路字體。內文 SF Pro＋蘋方；`.font-num`、`.money` 與 `text-2xl` 以上用
  SF Pro Rounded（`ui-rounded`）等寬數字。
- **液體**是視覺語言：`Vessel`（透明玻璃的球／瓶子裡裝著會晃、很淡的水，水位＝比例；水面有一道亮線、水裡有氣泡）、
  `.tube`（試管進度條）、`.vbar`（直條圖）。總覽的「本月還能花」是一顆球、今年三桶是三個瓶子。
  容器是透明的，後面不要放線條或圖形（金繼線到球的前面就淡掉）。
- **動畫**：彈簧曲線 `--spring`／`--spring-soft`（`linear()`，不支援時退回貝茲）。頁面內容用 `.stagger` 一張張浮上來；
  金額用 `Num` 數上去；按下去用 `.press`／`.btn` 的回彈。`prefers-reduced-motion` 時全部關掉。
- ⚠️ **不要在有玻璃子孫（`.glass`、抽屜等有 `backdrop-filter` 的元素）的容器上做 `opacity`／`filter` 動畫**：那會讓容器變成 backdrop root，
  裡面的玻璃在動畫期間會失去背景模糊、動畫結束才突然出現。所以 `.stagger` 的進場（`rise`）只動 `transform`；
  玻璃元素自己做淡入（`.fade-up`）沒問題，包住玻璃的父層不行。
- ⚠️ `@layer components` 裡的樣式可以被 Tailwind 工具類別覆寫（例如 `glass-card !rounded-[24px]`）；
  寫在 layer 外的樣式會贏過所有工具類別，新增元件樣式請放進 layer。
- 分類圖示：`lib/categoryIcons.js`（分類→Lucide 圖示、三桶色調），元件 `components/CategoryIcon.jsx`（`.orb-icon` 玻璃球）。

### 5.5a 離場動畫與抽屜（3.0）
- 呼叫端關閉抽屜都是直接 `setSheet(null)`，元件當下就被卸載，沒有機會播離場動畫。
  `useGhostExit`（`components/glass.jsx`）在卸載的那一刻把 DOM 節點複製一份（`.ghost`）留在原地，
  用 Web Animations 播完離場再移除。所以**不需要為了動畫延後卸載**，新抽屜照舊寫就有離場動畫。
- `SheetShell`：浮在底部的玻璃抽屜外殼（進場彈上來、把手可往下拖曳關閉、鍵盤出現時用 `--kb` 往上推並縮小高度）。
  `v2.jsx` 的 `Sheet` 與 `QuickAddSheet` 都用它。記帳抽屜設 `avoidKeyboard={false}`：它夠高，備註欄本來就在鍵盤上方。
- `Segmented`：分段切換，選中的玻璃片會量位置滑過去（各格不等寬也可以）。頁首的子分頁、`Seg` 都用它。
- 頁首 `.topbar` 浮在內容上方，高度由 App.jsx 量出來寫進 `--header-h`，`<main>` 用它留白；
  內容捲到頁首底下時（`data-scrolled`）才出現漸層霧面。

### 5.5b 快速記帳（2.0 P1）
- 新增支出走 `components/QuickAddSheet.jsx`（FAB、日曆「在這天新增」、`?action=add-expense`）；
  編輯既有紀錄也用同一個抽屜（`setQuickAdd({ edit: t })`），可刪除；儲存時整筆覆寫，取消的餐別／一起吃會移除。
- `lib/quickAdd.js`：
  - 自動分類第 1 層＝同備註的歷史多數分類（一致率 ≥60%；順序是今年自己的 → 今年兩人的 → 去年自己的 → 去年兩人的）；
    第 2 層＝包含已知備註或關鍵字表，只當猜測（畫面標「？」）；都對不上就要使用者自己選。第 3 層 Gemini 見 `lib/gemini.js`（下方）。
  - 常用建議只看該記帳人自己的紀錄（近 90 天為主）；金額幾乎固定的備註會一併帶出金額（$0 也算）。
  - 去年的部分來自 `year_memory_{去年}`，常用建議裡的比重從元旦起 90 天內慢慢降到 0，一月才不會變成空的。
  - 金額可以是 $0：只要有備註和分類就能記下（公司便當、別人請客等）。
  - 這支手機的記帳人存在 `localStorage['ft-device-payer']`，第一次開抽屜時詢問。
- 新欄位（只在日常飲食）：`meal: 'lunch' | 'dinner'`、`together: true`（這一餐兩人一起，午晚餐都可）。
  「沒花錢」＝ $0 紀錄，備註為 請客／自煮／沒吃。舊紀錄沒有這些欄位。

### 5.5c 2.0 導覽與預算三桶
- 底部 5 個入口：總覽／明細／＋（記一筆）／分析（子分頁：支出、收入）／資產（子分頁：淨值、持股、存股、佳欣儲蓄、房產、阿奇）。
  預算設定從總覽右上角齒輪進入。App.jsx 用 `activeView` 表示子分頁實際顯示的頁面；舊代號（income、watchlist…）會自動轉到新位置。
- 預算三桶（`lib/budget.js`）：固定＝啟用中的固定支出加總（看 `from`／`until`，每個月可能不同）；彈性＝每月一個總額度，
  存在 `settings/budget_v2_{year}`；年度＝annualGroups 的金額。年度總預算＝全年固定（逐月加）＋彈性×12＋年度。
  交易歸桶：type annual → 年度；備註＋分類對上固定支出項目 → 固定；其餘 → 彈性。
  判斷固定支出時，每筆紀錄用**它自己那一年的設定**（`settings.byYear`），今年改了固定支出不會改變去年的合計。
- 每月分類的 `budget` 是「這個分類一個月的參考金額，含固定支出」，只用來分配彈性額度，不會各自算超支（`monthlyAllocation`）。
- 兩人每餐（`lib/meals.js`）：午、晚餐都是：有人在那一餐標「兩人一起」兩個人都算，否則各自算；$0 的 請客／自煮／沒吃 算有交代。
- 分類回測在預算設定頁（leave-one-out）。
- `lib/gemini.js`（第 3 層）：前兩層都分不出來、且這支手機設了金鑰時，停止打字 0.8 秒後問 Gemini（REST，`x-goog-api-key` 標頭，模型 `gemini-flash-latest`，404 時退回 `gemini-2.5-flash`；結構化 JSON、只能選現有分類或「不確定」）。
  結果只顯示成「AI 建議」，點一下才採用，不會自動寫入。金鑰存 localStorage `ft-gemini-key`，**不進程式碼、不進 Firestore**。
  預算設定頁可貼／移除金鑰，並做 AI 回測（今年前兩層分不出來的備註最多 40 則，一次請求）。

### 5.5d 收入與資產頁（2.0）
- 六頁同一個版型（`components/v2.jsx`）：頁首大數字直接寫在紙上 → 一張圖 → 一列一列的清單；點一列從下方拉出 `Sheet` 編輯，新增也用同一個抽屜。
  不再有右下角浮動 + 按鈕，也不再用 ModalWrapper 表單（App.jsx 裡舊的收入／儲蓄／調薪／換匯／房產表單已刪除）。
- `Sheet` 用 portal 掛到 body，z-[55]：`<main>` 自成一層（relative z-10），放在裡面會被頁首與底部導覽蓋住；確認刪除對話框是 z-60，所以會疊在抽屜上面。
- 寫入：App.jsx 的 `saveRecord(col, data, id, msg)`（有 id 就 setDoc merge，沒有就 addDoc）與 `removeRecord(col, id, message)`（經 requestDelete 確認）。
  收入、佳欣儲蓄、存股、換匯、房產都走這兩個；持股與淨值仍各自寫自己的設定文件。
- 收入預設載入今年與去年（比去年同期）；翻到其他年份時呼叫 `requestHistory(year)` 補載。
- 記收入選「薪水」時可一鍵帶入「同上次」或「目前月薪」（salary_history 最新一筆）。

### 5.5e 不再顯示「群組」（2.0 全面淘汰舊版）
- 畫面上只有「分類」＋「三桶」（固定／彈性／年度），任何地方都不顯示舊版的群組名稱（例如「生活固定支出」）。
  明細每筆寫「日常飲食・彈性」；分類選單只分「每月」「年度」兩區。
- 資料結構不變：`config_{year}` 的 monthlyGroups／annualGroups 仍是「群組 → 分類」兩層，交易也照樣存 group，
  因為正式版（main）還在讀。2.0 新增的分類一律放進底層群組「其他」，使用者看不到。
- 分類管理在預算設定頁：每月分類與年度項目都可以新增／改金額／刪除；名稱只有在那一年還沒有紀錄時才能改
  （`日常飲食` 不能改名，午餐、晚餐的選項跟著它）。改名時會把舊名記進 `was[]`。
- 預算設定頁可以切到明年先改。只是看不會寫入；按下任何一個儲存，才把整份存成 `config_{明年}`。
  舊制「每個分類的月預算」、舊的分析頁（依預算群組看細項）、GroupSettingsEditor、RecurringManagerModal 已刪除。
- 固定支出改在預算設定頁直接管理（名稱、金額、每月幾號、從幾月開始、到幾月為止、記在誰名下、分類、啟用／暫停）。

### 5.6 帳號與多裝置
- 使用者用 `signInAnonymously` 匿名登入（每台裝置一個匿名 UID），但資料都讀寫
  `ledgers/Mick` 這一份共用帳本（`LEDGER_ID`），兩人資料即時互通。
- 區分「誰的」靠資料欄位：支出 `payer`、收入 `owner`（`'myself'`=士程、`'partner'`=佳欣）。
- **開啟保護**（2026-12，`lib/lock.js`、`components/LockScreen.jsx`）：裝置第一次打開先選記帳人、輸入 4 位數密碼；
  解鎖前不掛載 AppContent（不登入、不讀帳本）。解鎖後記在 localStorage `ft-unlocked`，之後打開不再問；
  同時把 `ft-device-payer` 設成解鎖的人。預算設定頁「鎖上這台裝置」可清掉。連錯 5 次等 30 秒。
  - 密碼**不在程式碼裡**（repo 公開），`settings/app_lock` 只存 `pinHash.{myself,partner}`
    ＝ SHA-256(`finance-tracker|{who}|{pin}`)（`lib/pinHash.js`，自寫 SHA-256，http 區網測試也能用）。
  - 設定／更換：`node tools/set-pin.mjs <士程> <佳欣>`；只核對加 `--check`。
- ⚠️ 安全性現況：開啟保護只擋「拿到網址的人」打開畫面；知道 firebaseConfig（就在 bundle 裡）又會寫程式的人
  仍能匿名登入直接讀寫此帳本，4 位數的雜湊也能被暴力試出。真正防護要靠 Firestore Rules（UID 白名單），尚未做。

### 5.7 Deep Links（主畫面捷徑）
- `manifest.webmanifest` 的 `shortcuts`（Android 長按圖示；iOS 尚不支援）。
- App 在 `ready` 後解析 `?action=`：`add-expense` 開記帳視窗、`analysis` 跳分析頁，處理完
  `history.replaceState` 清參數。新增動作照這個模式擴充。

### 5.8 預覽版（preview 分支 → /finance-tracker/preview/）
- 用途：大改版先在預覽網址試用，正式版不動。加到主畫面是第二個圖示（名稱「記帳2.0」）。
  **同網域、同一本帳**：預覽版記的帳是真的。
- 部署：Pages 一個 repo 只有一個站，所以 `deploy.yml` 每次都**同時**建置 main（→ `dist/`）
  與 `preview` 分支（`FT_PREVIEW=1` → `dist/preview/`），分支不存在就只建正式版。
  push 到 `preview` 會先跑該分支上的「Preview trigger」workflow，再以 `workflow_run`
  觸發 main 的部署（github-pages 環境只允許 main 部署）。
- `FT_PREVIEW=1` 時 `vite.config.js`：`base` 改 `/finance-tracker/preview/`、**不產生 SW**
  （每次開都是最新版）、改寫 manifest（id/start_url/scope/名稱）與 iOS 主畫面名稱；
  程式內可用 `__FT_PREVIEW__` 判斷。正式版 SW 對 `/finance-tracker/preview/` 一律放行。
- 預覽滿意後把 `preview` 合併回 `main` 即上線。2026-11-25 已把 2.0 合併進 main；舊版（1.x）保留在 `legacy/v1` 分支。

### 5.9 跨年與分類的新舊名稱
每年的設定各存一份，所以元旦那天新的一年還沒有設定。這一段讓它自己接起來：
- **帶入設定**（`lib/yearConfig.js`，hook 在 `lib/useYearBook.js`）：`config_{今年}` 不存在或不完整（沒有分類）時，
  往前最多找 3 年，用最近一份完整的；去年就繳完的固定支出（`until`）不帶。和伺服器核對過之後，用 `runTransaction` 寫回資料庫
  （交易內重讀，另一支手機已經寫好就不動）。離線時先放在記憶體裡用，連上線再寫。
  過去的年份沒有自己的設定時，借用今年的來顯示，不會寫入。
- **去年的記憶**（`lib/yearMemory.js`）：App 只訂閱正在看的那一年和今年，一月時自動分類會沒有歷史可用。每年第一次打開時，
  把去年濃縮成 `year_memory_{去年}`。先用手機快取，筆數和伺服器不同才整年讀一次（約 1,400 次讀取，一支手機一天最多一次）；
  1/15 之後會重建一次，把一月初補記的去年支出算進去。
- **新舊名稱對照**（`lib/categoryAlias.js`）：分類歸到「概念」（代號同時是圖示檔名 `cat-<代號>.png`），每個概念列出新舊名稱，
  兩個方向都對得到。換標籤時在 `CONCEPTS` 的 `now` 加新名稱、舊名稱移到 `old`；在 App 裡改的名字不用加（看 `was[]`）。
  歷史紀錄不改寫。這個檔案是公開的，不要放人名、公司、學校或只對得到某一筆紀錄的詞。
- 交給各頁的 `settings` 除了那一年的設定，還有只在記憶體裡的 `year`、`byYear`、`flexByYear`、`memory`，不會寫回資料庫。
- 測試：`npm test`（`tests/`，不連網路）。

## 6. UI 慣例

- **卡片**：用 `v2.jsx` 的 `Card`／`Tile`（樣式是 `.glass-card`）；清單用 `Divided`＋`Row`；不要自己拼卡片樣式，也不要再加 Tailwind 的 `border`
  （預設是文字色，會畫出一圈深色框）。
- **每頁版型**：最上面一張 `Hero` 主卡（`amount` 給數字就會數數；比例條、小統計放進 children）→ `Section` 一段一段往下。
  頁面最外層加 `stagger`。
- **顏色**：語意色用 `tone` 名稱（emerald／indigo／amber／blue／rose／red／cyan／slate），元件會對到
  `.tone-*`、`.orb-*`、`.tag-*`、`.chip.on-*`。持股群組的顏色仍從 `COLOR_VARIANTS` 取。
- **按鈕**：主要 `.btn .btn-ink`、次要 `.btn .btn-glass`、刪除 `.btn .btn-danger`，高度用 `h-14`／`h-[52px]`／`h-11`／`h-9`；
  圓形小鈕 `.icon-btn .btn-glass`；「還是空的、等著放東西」的位置才用 `.btn-dashed`；可選的小籤 `.chip`（選中 `aria-pressed` 或 `.on`）。
- **輸入**：文字 `TextInput`、日期 `DateInput`、金額 `MoneyInput`、小欄位 `SmallInput`（都在 `v2.jsx`，樣式是 `.field`）。
- **抽屜**：新增／編輯一律用 `components/v2.jsx` 的 `Sheet`（支出用 `QuickAddSheet`）；刪除確認用
  `requestDelete` / `requestConfirmation`（App.jsx）觸發共用 `ConfirmationModal`。
- **提示**：`useToast()` → `showToast(msg, 'success'|'warning'|'error')`；操作成功搭配 `haptic()`
  （iPhone 沒有 Vibration API，`lib/utils.js` 改用 iOS 17.4+ 的 switch 核取方塊觸發輕觸回饋，必須在點按當下呼叫）。
- **金額**：顯示用 `Money`（小一號的 `$`＋等寬數字；`animate` 會數數）或 `fmt()`。
- **日期**：一律 `'YYYY-MM-DD'` 字串（`toLocalISOString`/`getTodayString`），比較用字串比較。
- **進度條**：`Tube`／`StackTube`（`limit` 是額度，超過會變朱色；`marker` 畫一道刻度）；剩餘 <10% 可加 `alert`。
- Safe area：頁首、底部導覽、抽屜都已在各自的 class 裡處理 `env(safe-area-inset-*)`，勿硬編 padding。
- **改畫面後怎麼檢查**：無頭 WebKit 的截圖不會畫出 `backdrop-filter`，要看玻璃模糊請用 Chromium 截圖或實機。

## 7. 開發與部署

```bash
npm run dev        # 開發（http://localhost:5173/finance-tracker/）
npm run build      # 建置（會順帶產生 dist/sw.js）
npm run preview    # 以正式模式本機預覽 dist（http://localhost:4173/finance-tracker/，SW 會啟用）
npx eslint src/    # 檢查（有少量既有警告為 baseline）
```

**部署流程（慣例）**：
1. 動大刀前先開備份分支：`git branch backup/<說明>-<日期>`（已有先例：`backup/pre-redesign-20260616`、`backup/pre-perf-opt-20260702`）。
2. 改完在本機 `npm run build && npm run preview` 驗證。
3. commit → push `main` → GitHub Actions 自動部署 Pages。
4. Mick 會在手機上開 App 驗收（開啟後幾秒 SW 自動更新到新版）。有問題就 revert 到備份分支。

## 8. 注意事項 / 陷阱清單

1. **不要 `await` Firestore 寫入**後才更新 UI（見 §5.2）——會破壞離線與弱網體驗。
2. **不要移除自動入帳的「和伺服器核對過」「設定完整」「`runTransaction`」這三個條件**（見 §5.3）——會重現「多裝置重複入帳」bug。
3. **`config_{year}` 是一年一份**：儲存設定一律走 `App.jsx` 的 `saveYear`（那一年還沒有設定時，它會把前一年整份帶過來一起寫），
   不要自己 `setDoc` 某幾個欄位，否則會留下沒有分類的半份設定。
4. **只有浮著的東西有 `backdrop-filter`**（頁首膠囊、底部導覽、頂部分頁）：不要把它們包在會做 `opacity` 動畫的父層裡；卡片是不透明的和紙，不要加模糊。清單請用一張 `Divided` 裝很多列，不要一列一張卡。
5. **SW 是 build 產物**：改快取策略只能動 `vite.config.js`；部署後第一次開啟仍是舊版、第二次（或自動 reload 後）才是新版，這是預期行為。
6. Finnhub API key 是免費方案且暴露在前端（可接受的風險）；報價有 5 分鐘 localStorage 快取，抓價間隔 100ms 防 rate limit。
7. `getFixedDepositAmount()`（lib/utils.js）內含佳欣儲蓄的年度定存金額規則（寫死的年份區間），是業務邏輯不是 bug。
8. eslint 有少量 baseline 警告（react-hooks compiler 對既有寫法的提示、歷史未用變數）；新程式碼不要再新增，既有的可趁重構順手清。
9. `dist/` 已被 `.gitignore`，CI 會自己 build；本機 build 只是驗證用。
10. iOS PWA 的特性：常駐記憶體少有真正重啟（更新靠 visibilitychange 檢查）、每個主畫面圖示有獨立的儲存空間。

### 5.6 4.0「京都・秋」（2026-11-30）
- 背景：生成（和紙）的暖白＋很淡的像素京都秋景（清水寺、三重塔、紅葉、奈良的鹿），只在頁首下面清楚、往下留白；畫面最下面是像素舞台（兩個人、金漸層貓、抹茶茶席）。場景與濃淡（wash 0.7）是使用者定案的，不提供切換。
- 程式與畫法在 5.0 換成和英文 App 同一套（§5.7），舊的像素圖產生器 `tools/pixel/` 已刪除。
- 配色是一套和色：墨 #2B2622、金 #C0963F；抹茶（emerald）、藍（blue＝士程）、藍鼠（indigo＝固定）、山吹（amber＝年度、今天）、柿（orange＝吃緊）、朱（red＝超支）、紅梅（rose＝佳欣）。Tailwind 的色名沿用，色值換掉。
- 裝水的容器一律是玻璃球（`Vessel`，傳 size）；超支時主卡標題改「本月已超支」、數字是朱色的正數（不顯示負號）。
- 卡片不做後方模糊（背景會動，效能考量）；舞台不攔觸控，點小人用座標判斷。記一筆會發出 `pixel:spend` 事件讓舞台撒金幣。

### 5.7 5.0：和英文 App 同一個世界、同一套材質（2026-12-22）
- **圖**在 `src/assets/art/`，和英文 App（ngsl-learner v8）是同一批。1 格美術像素＝1.5pt，任何地方都不縮放；放不下就改版面。
- **引擎** `lib/pixelWorld.js`＋`lib/pixelFrames.js` 也是同一份，可以直接改（記得兩邊一起改）。`components/pixelScene.jsx` 決定什麼時候畫：
  總覽與鎖定畫面的風景清楚、會動，往下捲就褪掉；其他頁很淡、每分鐘換一次天色，舞台只在捲到最上或最下時出現；抽屜打開時都停住。
  網址加 `#t=18.2` 可以固定時刻（檢查畫面用）。頁首日期的字色看天色有多亮（`data-sky`）。
- **小人做什麼**看 `pixelWorld.js` 的 `ACTS`（平常、超支、記一筆成功各一組）。要加動作：圖接在動作圖右邊，位置寫進 `FRAMES`，再加進 `ACTS`。
  兩格的動作自己輪流播（`beat` 秒換一格）、不加呼吸；一格的靠 1 格的呼吸，`KEEP` 是呼吸時不動的那幾列。
  `pixel:spend` 事件＝記一筆成功（這支手機的主人跳起來撒金幣），`pixel:mood` 事件＝這個月夠不夠用（總覽發的）。
- **材質**（`index.css` 的 `@layer components`）：和紙 `.glass-card`、小磚 `.r-tile`、黑漆 `.btn-ink`、透明玻璃 `.btn-glass`、浮著的薄紙 `.glass`、紙槽 `.seg`／`.field`。
  每種材質只代表一件事：漆＝會寫入資料的那一下（一個畫面除了＋號最多一個），玻璃＝其他可以按的，山吹金圈＝選中或今天，朱＝超支、刪除、印泥。
  金楓葉（`.leaf`）只放主卡與圖表卡，而且右上角沒有東西的時候。
- ⚠️ **玻璃與印章靠 `mix-blend-mode` 和底下的紙混色**：它們和紙之間不可以有 `transform`、`opacity`、`filter`、`isolation`、`will-change`，
  不然會變成一塊灰。所以進場動畫只放在卡片外層，播完就沒有 `transform`。
- **元件**：各頁共用的都在 `components/v2.jsx`（檔頭寫了每頁的節奏與擺放規則），總覽 `HomeV2.jsx` 是樣板。
- **圖示**：符號用 `<UiIcon name="…" />`（點陣在 `lib/uiGlyphs.js`）；分類用 `CategoryIcon`，圖檔是 `icons/cat-<代號>.png`（22×22 格），
  沒有檔案就退回線條圖示；資產與阿奇的紀錄用 `<IconDot art="ico-…" />`。圖檔放進資料夾就會用，不用改程式。

### 生活記帳盤點表（Google 試算表，2026-12）
- `tools/ledger-sheet/Code.gs`：貼進 Google 試算表的 Apps Script。每天 6 點（Asia/Taipei）用匿名身分經 Firestore REST 唯讀讀取帳本，重建「YYYY 盤點」「YYYY 明細」分頁；「筆記」分頁只建立一次，不覆蓋。
- 歸桶與年度預算的規則和 `src/lib/budget.js` 相同（改了那邊要一起改這裡）。沒有分類設定的年份沿用前幾年的 `config_{year}`。
- 「補記」分頁（只建立一次）：App 裡沒有、但要算進盤點的支出，每次更新併進對應年份；明細的「來源」欄標「補記」。
- 匿名身分存在 Apps Script 的「指令碼屬性」（refreshToken、uid），每天沿用同一個。日後若把 Firestore Rules 改成 UID 白名單，要把這個 uid 加進去。
