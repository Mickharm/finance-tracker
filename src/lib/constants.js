const COLOR_VARIANTS = {
  slate:   { bar: 'bg-[#868179]' },
  stone:   { bar: 'bg-[#8E9488]' },
  sky:     { bar: 'bg-[#5F7FA3]' },
  blue:    { bar: 'bg-[#6B7286]' },
  rose:    { bar: 'bg-[#B07A74]' },
  emerald: { bar: 'bg-[#6F8F7C]' },
  amber:   { bar: 'bg-[#B08A3E]' },
  indigo:  { bar: 'bg-[#A596BC]' },
  cyan:    { bar: 'bg-[#6FA3A4]' },
};

const DEFAULT_SETTINGS = { monthlyGroups: [], annualGroups: [], recurringItems: [], lastRecurringCheck: '' };
const DEFAULT_PRINCIPAL_CONFIG = { assets: { bank: [], invest: [] }, liabilities: { encumbrance: [] } };
const INCOME_CATEGORIES = ['薪水', '年終獎金', '激勵獎金', '其他獎金'];


// ─── Holdings View (持股檢視) ────────────────────────────────────────────────
// Distinct accent per holdings group so each section reads differently (not all one colour).
const HOLDINGS_GROUP_THEMES = ['sky', 'emerald', 'amber', 'rose', 'indigo', 'cyan', 'blue', 'slate'];
// theme.bar is e.g. "bg-[#5F7FA3]"; pull the raw hex for inline styles (donut fills, accents).
const barToHex = (barClass) => barClass.replace('bg-[', '').replace(']', '');

export { COLOR_VARIANTS, DEFAULT_SETTINGS, DEFAULT_PRINCIPAL_CONFIG, INCOME_CATEGORIES, HOLDINGS_GROUP_THEMES, barToHex };
