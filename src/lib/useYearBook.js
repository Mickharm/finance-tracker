// ─── 每年一份的設定（App 用的 hook） ────────────────────────────────────────
// 訂閱設定文件、銜接新的一年（yearConfig.js）、建立去年的記憶（yearMemory.js）。
// 交給各頁的 settings 是「這一年的設定」再加上跨年要用的東西（只在記憶體裡，不會寫回資料庫）：
//   year       哪一年的設定
//   byYear     { 年: 那一年的設定 }，每筆紀錄用自己那一年的設定來分固定／彈性／年度
//   flexByYear { 年: 彈性每月額度 }
//   memory     前一年的記憶（自動分類、常用建議、去年的合計），只有今年的 settings 有
//
// 每次開 App 的讀取：今年的設定 1、彈性額度 1（今年的還沒有時多讀前一年的 1）、去年的記憶 1；
// 一月再多讀去年的設定 1。切到別的年份時多讀那一年的設定與額度，讀過就留著。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection, doc, getCountFromServer, getDocsFromCache, getDocsFromServer, onSnapshot, orderBy, query,
  runTransaction, serverTimestamp, setDoc, where,
} from 'firebase/firestore';
import { LEDGER_ID, appId, db } from './firebase';
import { getTodayString } from './utils';
import { registerCategories } from './categoryIcons.js';
import { GLOBAL_ID, configId, flexId, resolveYear, writeYearConfig } from './yearConfig.js';
import { buildYearMemory, isStale, memoryId } from './yearMemory.js';
import { postRecurring } from './recurring.js';

const ledger = ['artifacts', appId, 'ledgers', LEDGER_ID];
const settingRef = (id) => doc(db, ...ledger, 'settings', id);
const store = {
  transact: (fn) => runTransaction(db, fn),
  ref: settingRef,
  txRef: (id) => doc(db, ...ledger, 'transactions', id),
  stamp: serverTimestamp,
};

// 整年重讀一次約 1,400 次讀取：一支手機一天最多一次
const FULL_READ_KEY = 'ft-memory-read';
const mayReadYear = (year) => {
  const mark = `${year}@${getTodayString()}`;
  try {
    if (localStorage.getItem(FULL_READ_KEY) === mark) return false;
    localStorage.setItem(FULL_READ_KEY, mark);
    return true;
  } catch { return false; }
};

const readYear = (year) => {
  const q = query(collection(db, ...ledger, 'transactions'), where('date', '>=', `${year}-01-01`), where('date', '<=', `${year}-12-31`), orderBy('date', 'desc'));
  const rows = (snap) => snap.docs.map((d) => d.data());
  return {
    cached: async () => rows(await getDocsFromCache(q)),
    count: async () => (await getCountFromServer(q)).data().count,
    server: async () => rows(await getDocsFromServer(q)),
  };
};

// canBuild：今年的資料都到了、畫面也出來了，才開始建去年的記憶
export const useYearBook = ({ user, viewYear, thisYear, extraYears, canBuild }) => {
  // 讀到的文件：{ 文件代號: { data（沒有這份文件是 null）, server（和伺服器核對過） } }
  const [docs, setDocs] = useState({});
  const docsRef = useRef({});
  const subsRef = useRef({});
  const thisYearRef = useRef(thisYear);

  // 圖示的色調要看今年的設定，在畫面更新之前就先登記
  const register = useCallback(() => {
    const { config } = resolveYear(thisYearRef.current, docsRef.current);
    registerCategories({ ...config, year: thisYearRef.current });
  }, []);
  useEffect(() => { thisYearRef.current = thisYear; register(); }, [thisYear, register]);

  const receive = useCallback((id, data, server) => {
    const old = docsRef.current[id];
    const same = old && JSON.stringify(old.data) === JSON.stringify(data);
    if (same && old.server === server) return;
    docsRef.current = { ...docsRef.current, [id]: { data: same ? old.data : data, server } }; // 內容沒變就沿用原本的物件
    if (id.startsWith('config_')) register();
    setDocs(docsRef.current);
  }, [register]);

  const watch = useCallback((id) => {
    if (subsRef.current[id]) return;
    // includeMetadataChanges: 即使資料內容和快取相同，伺服器核對完成時也會再收到
    // 一次 fromCache=false 的快照 — 帶入新年度與自動入帳靠這個訊號，不會拿舊快取誤判
    subsRef.current[id] = onSnapshot(settingRef(id), { includeMetadataChanges: true },
      (snap) => receive(id, snap.exists() ? snap.data() : null, !snap.metadata.fromCache),
      () => { if (!docsRef.current[id]) receive(id, null, false); });
  }, [receive]);

  useEffect(() => () => {
    Object.values(subsRef.current).forEach((stop) => stop());
    subsRef.current = {};
  }, [user]);

  // ── 每一年要用的設定。過去的年份只認自己存的那一份，沒有就借用今年的（只為了看，不寫入）
  const lastYear = thisYear - 1;
  const now = useMemo(() => resolveYear(thisYear, docs), [thisYear, docs]);
  const forYear = useCallback((year) => {
    if (year === thisYear) return now;
    const r = resolveYear(year, docs);
    if (year > thisYear || r.complete) return r;
    return { ...now, year, needs: [configId(year), flexId(year)], complete: false, carriedFrom: null, loaded: r.loaded, ready: r.loaded && now.ready };
  }, [thisYear, now, docs]);
  const view = useMemo(() => forYear(viewYear), [forYear, viewYear]);

  const wanted = [...new Set([
    ...now.needs, ...view.needs, memoryId(lastYear),
    ...extraYears.flatMap((y) => [configId(y), flexId(y)]),
    // 一月的「昨天」「這週」會看到去年底的紀錄，要用去年的設定來分固定、彈性
    ...(new Date().getMonth() === 0 ? [configId(lastYear)] : []),
  ])].join();
  useEffect(() => { if (user) wanted.split(',').forEach(watch); }, [user, wanted, watch]);

  // ── 去年的記憶：沒有，或是太舊，就建一次
  const [draft, setDraft] = useState(null); // 先用手機快取算的，寫進資料庫之前（或離線時）用
  const memoryDoc = docs[memoryId(lastYear)];
  const lastConfig = docs[configId(lastYear)];
  const needBuild = !!memoryDoc && (!memoryDoc.data || (memoryDoc.server && isStale(memoryDoc.data, getTodayString())));
  const buildingRef = useRef(false);
  useEffect(() => {
    if (!canBuild || !needBuild) return undefined;
    if (!lastConfig) { watch(configId(lastYear)); return undefined; } // 要用去年自己的設定分三桶，讀到後會再進來
    const timer = setTimeout(async () => {
      if (buildingRef.current) return;
      buildingRef.current = true;
      try {
        await buildYearMemory({
          ...readYear(lastYear),
          mayRead: () => mayReadYear(lastYear),
          save: (memory) => setDoc(settingRef(memoryId(lastYear)), memory),
          onDraft: setDraft,
        }, lastYear, forYear(lastYear).config, getTodayString());
      } catch (e) {
        console.warn('Year memory build skipped (will retry later):', e.message); // 離線、額度用完：下次再試，不影響記帳
      }
      buildingRef.current = false;
    }, 800);
    return () => clearTimeout(timer);
  }, [canBuild, needBuild, memoryDoc, lastConfig, lastYear, forYear, watch]);
  const memory = memoryDoc?.data || (draft?.year === lastYear ? draft : null);

  // ── 給各頁的 settings
  const years = useMemo(() => {
    const byYear = {}; const flexByYear = {};
    new Set([thisYear, viewYear, lastYear, ...extraYears]).forEach((y) => {
      const r = forYear(y);
      if (r.complete || (y >= thisYear && r.ready)) { byYear[y] = r.config; flexByYear[y] = r.flex; }
    });
    return { byYear, flexByYear };
  }, [forYear, thisYear, viewYear, lastYear, extraYears]);
  const settingsOf = useCallback((year) => ({ ...forYear(year).config, ...years, year, memory: year === thisYear ? memory : null }), [forYear, years, thisYear, memory]);
  const settings = useMemo(() => settingsOf(viewYear), [settingsOf, viewYear]);

  // ── 新的一年：和伺服器核對過之後，把帶過來的設定寫回資料庫（只寫今年的）
  const carriedRef = useRef('');
  useEffect(() => {
    if (!user || !now.fromServer || !now.ready || !(now.carriedFrom || now.flexCarried)) return;
    const mark = `${thisYear}|${now.complete}`;
    if (carriedRef.current === mark) return;
    carriedRef.current = mark;
    writeYearConfig(store, thisYear).catch((e) => {
      console.warn('Year carry-over failed (will retry):', e.message);
      carriedRef.current = '';
    });
  }, [user, thisYear, now]);

  // 使用者按了儲存。change：{ patch（設定裡改到的欄位）, flex（彈性每月額度） }
  // 這一年的設定已經有了 → 只寫改到的欄位，離線也可以，連上線再同步；
  // 還沒有 → 要把前一年的整份帶過來一起寫，得連上網路
  const save = (year, { patch = null, flex = null }) => {
    if (!forYear(year).complete) return writeYearConfig(store, year, { patch, flex });
    const jobs = [];
    if (patch) jobs.push(setDoc(settingRef(configId(year)), patch, { merge: true }));
    if (patch?.recurringItems && year === thisYear) jobs.push(setDoc(settingRef(GLOBAL_ID), { recurringItems: patch.recurringItems }, { merge: true }));
    if (flex) jobs.push(setDoc(settingRef(flexId(year)), { flexMonthly: flex, updatedAt: serverTimestamp() }, { merge: true }));
    return Promise.all(jobs);
  };

  return { settings, settingsOf, view, now, save };
};

// 把這個月的固定支出入帳（見 recurring.js）
export const postMonth = (month) => postRecurring(store, month);
