// 彩色的像素小圖（22×22 格，畫面上 33pt）：src/assets/art/icons/ 裡的 cat-<代號>.png（分類）與 ico-<代號>.png（資產、收入、阿奇的紀錄）。
// 圖檔放進資料夾就會用，不用改程式；代號打錯或還沒有圖時，用「未分類」的吊牌。
const FILES = import.meta.glob('../assets/art/icons/{cat,ico}-*.png', { eager: true, import: 'default' });
const ICONS = Object.fromEntries(Object.entries(FILES).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -4), url]));

export const artIcon = (name) => ICONS[name] || ICONS['cat-unknown'];
