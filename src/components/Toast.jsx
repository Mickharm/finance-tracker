/* eslint-disable react-refresh/only-export-components -- context/hook/provider 同檔是刻意設計 */
import * as React from 'react';
const { useState, useCallback } = React;

const ToastContext = React.createContext({ showToast: () => {} });
const useToast = () => React.useContext(ToastContext);

// 提示條：一條黑漆的膠囊（出錯是朱漆），不攔點擊。總覽放在頁首下面的風景上，其他頁在導覽列上方（index.css 的 .toasts）。
// showToast('已記下')；第二個參數給 'error' 就是出錯的樣子
const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const showToast = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 2600);
  }, []);
  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className="toasts fixed left-1/2 -translate-x-1/2 z-[70] flex flex-col-reverse items-center gap-2 pointer-events-none w-[92%] max-w-sm"
        aria-live="polite"
      >
        {toasts.map(t => <div key={t.id} className={`toast max-w-full ${t.type === 'error' ? 'err' : ''}`}>{t.message}</div>)}
      </div>
    </ToastContext.Provider>
  );
};

export { useToast, ToastProvider };
