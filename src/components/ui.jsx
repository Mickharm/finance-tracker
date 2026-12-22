import { useState, useEffect, useRef } from 'react';
import { Vessel, modalExit, useGhostExit } from './glass';

// 確認視窗：一張紙卡從中間彈出來。一般的確認是漆（會寫入資料）；刪除是玻璃＋朱字，視窗裡就不再有漆
const ConfirmCard = ({ onClose, onConfirm, message, title, confirmText, danger }) => {
  const rootRef = useRef(null);
  useGhostExit(rootRef, modalExit);
  return (
    <div ref={rootRef} className="fixed inset-0 z-[65] flex items-center justify-center p-7">
      <div data-scrim className="sheet-scrim" onClick={onClose} />
      <div data-panel className="glass-card modal-card" role="alertdialog" aria-modal="true">
        <h3 className="text-[18px] leading-snug font-bold tracking-tight text-slate-900">{title}</h3>
        <p className="mt-1.5 mb-5 text-[15px] leading-relaxed text-slate-500">{message}</p>
        <div className="flex gap-2.5">
          <button onClick={onClose} className="btn btn-glass flex-1 h-12 text-[15px]">取消</button>
          <button onClick={() => { onConfirm(); onClose(); }} className={`btn flex-1 h-12 text-[15px] ${danger ? 'btn-danger' : 'btn-ink'}`}>{confirmText}</button>
        </div>
      </div>
    </div>
  );
};

const ConfirmationModal = ({ isOpen, onClose, onConfirm, message, title = "確認", confirmText = "確定", confirmColor = "bg-slate-800" }) => {
  if (!isOpen) return null;
  return <ConfirmCard onClose={onClose} onConfirm={onConfirm} message={message} title={title} confirmText={confirmText} danger={/rose|red/.test(confirmColor)} />;
};

// 開啟畫面：很淡的風景（App.jsx 已經先畫好）前面一顆玻璃球，水位跟著進度升到滿
const LoadingScreen = ({ progress, isComplete, onDone }) => {
  // 進度只會往前：目標比目前顯示的大才更新（在 render 中推導，不用 effect）
  const [displayProgress, setDisplayProgress] = useState(15);
  const target = isComplete ? 100 : progress;
  if (target > displayProgress) setDisplayProgress(target);
  const doneCalledRef = useRef(false);

  useEffect(() => {
    if (isComplete && !doneCalledRef.current) {
      doneCalledRef.current = true;
      const timer = setTimeout(() => { onDone(); }, 380);
      return () => clearTimeout(timer);
    }
  }, [isComplete, onDone]);

  return (
    <div className="absolute inset-0 z-[100] flex items-center justify-center" role="status">
      <div className="boot-orb">
        <Vessel pct={Math.min(displayProgress, 100) / 100} />
        <span className="mt-4 text-[13px] font-semibold text-slate-500">讀取中</span>
      </div>
    </div>
  );
};

// 子分頁資料還在載入時顯示（區分「載入中」與「沒有資料」）：三個墨點輪流變淡
const ViewLoader = ({ label = '讀取中' }) => (
  <div className="flex flex-col items-center justify-center py-24" role="status" aria-label={label}>
    <span className="wait-dots" aria-hidden="true"><i /><i /><i /></span>
  </div>
);

export { ConfirmationModal, LoadingScreen, ViewLoader };
