import { UiIcon } from './UiIcon';

// 數字鍵盤：數字是一片一片的紙，功能鍵（⌫ ＋ − ＝ C）是紙上的槽。記一筆與開啟保護共用。
//   <Keypad keys={['7','8','9','⌫', …]} onPress={(k) => …} />      預設 4 欄；空字串是空格
// 功能鍵畫的是像素符號，按鍵上仍留著看不見的字，讀螢幕軟體與測試才找得到。
const GLYPH = { '⌫': 'backspace', '+': 'plus', '−': 'minus', '=': 'equals', C: 'clear' };
const LABEL = { '⌫': '刪除', '+': '加', '−': '減', '=': '算出結果', C: '清除' };

export const Keypad = ({ keys, onPress, cols = 4, disabled = false, className = '' }) => (
  <div className={`keypad ${className}`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
    {keys.map((k) => (k === '' ? <span key="blank" /> : (
      <button key={k} type="button" onClick={() => onPress(k)} disabled={disabled} className={`key ${GLYPH[k] ? 'fn' : ''}`} aria-label={LABEL[k] || k}>
        {GLYPH[k] ? <><UiIcon name={GLYPH[k]} tight /><span className="sr-only">{k}</span></> : k}
      </button>
    )))}
  </div>
);
