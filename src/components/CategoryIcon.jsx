import { artIcon } from '../lib/artIcons';
import { getCategoryIconId, getBucketTone, BUCKET_TONE_CLASSES } from '../lib/categoryIcons';

// 分類圖示，三種尺寸（圖本身是 22×22 格＝33pt，不縮放）：
//   md  清單列最前面：40 的圖示座，底色是那一桶的淡底（固定＝藍鼠、彈性＝抹茶、年度＝山吹）
//   sm  小籤、選分類的格子、總覽的小磚：只有圖，沒有座
//   xs  擠不下圖的地方：8pt 的桶色圓點
// note：記帳的備註（有給的話，同一個分類裡看得出是便當、飲料…時會換成那個圖）
const CategoryIcon = ({ category, group, type, note, size = 'md' }) => {
  const tone = BUCKET_TONE_CLASSES[getBucketTone(type, group, category)];
  if (size === 'xs') return <span className={`cat-dot ${tone}`} aria-hidden="true" />;
  const pic = <img src={artIcon(`cat-${getCategoryIconId(category, group, type, note)}`)} alt="" draggable="false" className="cat-art" />;
  return size === 'sm' ? pic : <span className={`orb-icon ${tone}`} aria-hidden="true">{pic}</span>;
};

export default CategoryIcon;
