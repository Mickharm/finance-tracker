import { useEffect, useState } from 'react';
import { Aurora } from './glass';
import { Keypad } from './Keypad';
import { PixelLife } from './pixelScene';
import { PersonDot, PersonTile } from './v2';
import { PEOPLE } from '../lib/format';
import { haptic } from '../lib/utils';
import { markUnlocked, readFails, recordFail, verifyPin } from '../lib/lock';
import { PIN_LENGTH } from '../lib/pinHash';

// 開啟保護：先選記帳人 → 輸入 4 位數密碼（輸完第 4 碼自動檢查）。
// 只在這台裝置還沒解鎖過時出現；解鎖後就記住，之後打開直接進 App。
// 畫面和 App 裡是同一個地方：上面是風景，下面站著兩個人和貓（PixelLife 只畫圖，不讀任何帳本資料）。
const LockScreen = ({ onUnlock }) => {
  const [who, setWho] = useState(null);
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [msg, setMsg] = useState('');
  const [shake, setShake] = useState(0);
  const [waitUntil, setWaitUntil] = useState(() => readFails().until);
  const [now, setNow] = useState(() => Date.now());
  const waiting = waitUntil > now;

  // 連錯太多次：倒數到時間才能再試
  useEffect(() => {
    if (!waiting) return undefined;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [waiting]);

  const check = async (code) => {
    setChecking(true);
    const r = await verifyPin(who, code);
    setChecking(false);
    if (r === 'ok') {
      haptic(15);
      markUnlocked(who);
      onUnlock(who);
      return;
    }
    setPin('');
    if (r === 'wrong') {
      haptic(30);
      setShake((s) => s + 1);
      const f = recordFail();
      setWaitUntil(f.until);
      setNow(Date.now());
      setMsg(f.until ? '錯太多次了，請稍等再試' : '密碼不對，再試一次');
    } else if (r === 'unset') {
      setMsg('還沒有設定密碼，請先在電腦上設定');
    } else {
      setMsg('連不上網路，第一次解鎖需要網路');
    }
  };

  const press = (k) => {
    if (checking || waiting) return;
    haptic(8);
    setMsg('');
    if (k === '⌫') { setPin((p) => p.slice(0, -1)); return; }
    if (pin.length >= PIN_LENGTH) return;
    const next = pin + k;
    setPin(next);
    if (next.length === PIN_LENGTH) check(next);
  };

  const back = () => { setWho(null); setPin(''); setMsg(''); };

  // 實體鍵盤（電腦上用）也能輸入
  useEffect(() => {
    if (!who) return undefined;
    const onKey = (e) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('⌫');
      else if (e.key === 'Escape') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const left = Math.max(0, Math.ceil((waitUntil - now) / 1000));

  return (
    <div className="absolute inset-0 z-[100] overflow-hidden" role="dialog" aria-modal="true" aria-label="解鎖記帳助手">
      <Aurora />
      {/* 很矮的螢幕輸入密碼時，數字鍵需要最下面那塊地方，兩個人先讓開（600 和 index.css 的 .lock-sky.short 一致） */}
      <PixelLife clear view={who ? 'pin' : 'pick'} stage={!who || window.innerHeight >= 600} />
      <main className="lock-main scrollbar-hide">
        {!who ? (
          <div key="pick" className="flex flex-col items-center fade-up">
            <div className="lock-sky" aria-hidden="true" />
            <h1 className="halo text-[28px] leading-[34px] font-extrabold tracking-tight text-slate-900">誰在記帳？</h1>
            <div className="flex justify-center gap-4 mt-4">
              {Object.keys(PEOPLE).map((k) => <PersonTile key={k} owner={k} onClick={() => { haptic(8); setWho(k); setPin(''); setMsg(''); }} />)}
            </div>
          </div>
        ) : (
          <div key="pin" className="w-full max-w-[21.5rem] fade-up">
            <div className="lock-sky short" aria-hidden="true" />
            <section className="glass-card pad flex flex-col items-center">
              <div className="w-full flex items-center gap-3">
                <PersonDot owner={who} size={48} />
                <span className={`text-[18px] font-bold ${PEOPLE[who].text}`}>{PEOPLE[who].name}</span>
                <button type="button" onClick={back} className="btn btn-glass h-9 !px-3.5 text-[14px] ml-auto" aria-label="換一個人">換人</button>
              </div>
              <h1 className="mt-3.5 text-[18px] leading-snug font-bold tracking-tight text-slate-900">輸入密碼</h1>
              <div key={shake} className={`flex gap-4 mt-3 ${shake ? 'pin-shake' : ''}`} aria-label={`已輸入 ${pin.length} 碼`}>
                {Array.from({ length: PIN_LENGTH }, (_, n) => (
                  <span key={n} className={`pin-dot ${n < pin.length ? 'on' : ''}`} />
                ))}
              </div>
              <p className={`mt-2.5 h-5 text-[13px] leading-5 font-semibold ${msg && !checking ? 'text-red-700' : 'text-slate-500'}`} aria-live="polite">
                {checking ? '確認中…' : waiting ? `請等 ${left} 秒再試` : msg || '這支手機只要輸入一次，之後會記住'}
              </p>
              <Keypad className="w-full mt-2.5" cols={3} disabled={checking || waiting} keys={['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫']} onPress={press} />
            </section>
          </div>
        )}
      </main>
    </div>
  );
};

export default LockScreen;
