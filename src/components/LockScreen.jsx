import { useEffect, useState } from 'react';
import { Delete, ChevronLeft, LockKeyhole } from 'lucide-react';
import { Aurora } from './glass';
import { PersonDot } from './v2';
import { PEOPLE } from '../lib/format';
import { haptic } from '../lib/utils';
import { markUnlocked, readFails, recordFail, verifyPin } from '../lib/lock';
import { PIN_LENGTH } from '../lib/pinHash';

// 開啟保護：先選記帳人 → 輸入 4 位數密碼（輸完第 4 碼自動檢查）。
// 只在這台裝置還沒解鎖過時出現；解鎖後就記住，之後打開直接進 App。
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

  // 實體鍵盤（電腦上用）也能輸入
  useEffect(() => {
    if (!who) return undefined;
    const onKey = (e) => {
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('⌫');
      else if (e.key === 'Escape') { setWho(null); setPin(''); setMsg(''); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const left = Math.max(0, Math.ceil((waitUntil - now) / 1000));

  return (
    <div className="absolute inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden px-8" role="dialog" aria-modal="true" aria-label="解鎖記帳助手">
      <Aurora />
      <div className="relative z-10 w-full max-w-[19rem] flex flex-col items-center">
        {!who ? (
          <div key="pick" className="w-full flex flex-col items-center fade-up">
            <div className="glass-card !rounded-[26px] w-16 h-16 flex items-center justify-center mb-6">
              <LockKeyhole className="w-7 h-7 text-slate-800" strokeWidth={1.8} />
            </div>
            <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900">誰在記帳？</h1>
            <p className="text-sm text-slate-500 mt-1.5 mb-7 text-center leading-relaxed">這台裝置第一次打開，<br />選好人、輸入密碼後就會記住。</p>
            <div className="flex gap-4">
              {Object.entries(PEOPLE).map(([k, p]) => (
                <button key={k} type="button" onClick={() => { haptic(8); setWho(k); setPin(''); setMsg(''); }}
                  className={`press glass-card !rounded-[26px] ${p.tint} w-28 py-5 flex flex-col items-center gap-2.5`}>
                  <PersonDot owner={k} size="w-14 h-14" />
                  <span className={`text-[15px] font-bold ${p.text}`}>{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div key="pin" className="w-full flex flex-col items-center fade-up">
            <button type="button" onClick={() => { setWho(null); setPin(''); setMsg(''); }}
              className="press flex items-center gap-2 rounded-full pl-1 pr-3 py-1 glass mb-5" aria-label="換一個人">
              <ChevronLeft className="w-4 h-4 text-slate-500" strokeWidth={2.4} />
              <PersonDot owner={who} size="w-9 h-9" />
              <span className={`text-[15px] font-bold ${PEOPLE[who].text}`}>{PEOPLE[who].name}</span>
            </button>
            <h1 className="text-[19px] font-bold tracking-tight text-slate-900">輸入密碼</h1>
            <div key={shake} className={`flex gap-4 mt-5 ${shake ? 'pin-shake' : ''}`} aria-label={`已輸入 ${pin.length} 碼`}>
              {Array.from({ length: PIN_LENGTH }, (_, i) => (
                <span key={i} className={`pin-dot ${i < pin.length ? 'on' : ''}`} />
              ))}
            </div>
            <p className={`h-5 mt-4 text-[13px] font-semibold ${msg && !checking ? 'text-red-700' : 'text-slate-400'}`} aria-live="polite">
              {checking ? '確認中…' : waiting ? `請等 ${left} 秒再試` : msg}
            </p>
            <div className={`grid grid-cols-3 gap-2.5 w-full mt-3 transition-opacity ${waiting ? 'opacity-40' : ''}`}>
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) => (
                k === '' ? <span key={i} /> : (
                  <button key={k} type="button" onClick={() => press(k)} disabled={checking || waiting}
                    className={`key !h-[58px] ${k === '⌫' ? 'fn' : ''}`} aria-label={k === '⌫' ? '刪除' : k}>
                    {k === '⌫' ? <Delete className="w-[22px] h-[22px]" strokeWidth={2} /> : k}
                  </button>
                )
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default LockScreen;
