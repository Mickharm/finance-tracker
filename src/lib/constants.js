const DEFAULT_SETTINGS = { monthlyGroups: [], annualGroups: [], recurringItems: [], lastRecurringCheck: '' };
const DEFAULT_PRINCIPAL_CONFIG = { assets: { bank: [], invest: [] }, liabilities: { encumbrance: [] } };
const INCOME_CATEGORIES = ['薪水', '年終獎金', '激勵獎金', '其他獎金'];

// 持股分組的顏色：第 1 組用第 1 個，依序往下。這裡放的是色調的名稱，色值在 index.css 的 .tone-*（山吹、藍鼠、柿、墨、抹茶、朱、藍、紅梅）。
// 順序不要隨便調：相鄰的兩色在一般視力與紅綠色弱下都分得開，前四色任兩個也分得開；代表人的藍與紅梅排最後，很少用到
const HOLDINGS_GROUP_TONES = ['amber', 'indigo', 'orange', 'ink', 'emerald', 'red', 'blue', 'rose'];

export { DEFAULT_SETTINGS, DEFAULT_PRINCIPAL_CONFIG, INCOME_CATEGORIES, HOLDINGS_GROUP_TONES };
