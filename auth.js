// 註冊、登入與雲端進度。密碼只交給 Firebase Authentication，不會寫進資料庫。
import { firebaseConfig } from './firebase-config.js';

const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const DOMAIN = '@students.example.com'; // 保留網域，不會寄出任何信
const TEACHER = '603-26'; // 老師的帳號，可以查看全部學生；要和 firestore.rules 裡的一樣
const game = window.circleGame;
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const session = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v ? sessionStorage.setItem(k, v) : sessionStorage.removeItem(k); } catch {} } };
const flag = { get: id => { try { return localStorage.getItem('circle-dirty:' + id); } catch { return null; } }, set: (id, on) => { try { on ? localStorage.setItem('circle-dirty:' + id, '1') : localStorage.removeItem('circle-dirty:' + id); } catch {} } };

const MESSAGES = {
  'auth/email-already-in-use': '這個班級座號已經註冊過了，請改按「登入」。如果不是你註冊的，請告訴老師。',
  'auth/invalid-credential': '班級、座號或密碼不對。還沒有帳號的話，請先註冊。',
  'auth/invalid-login-credentials': '班級、座號或密碼不對。還沒有帳號的話，請先註冊。',
  'auth/wrong-password': '班級、座號或密碼不對。還沒有帳號的話，請先註冊。',
  'auth/user-not-found': '班級、座號或密碼不對。還沒有帳號的話，請先註冊。',
  'auth/weak-password': '密碼太簡單了，換一個長一點的。',
  'auth/password-does-not-meet-requirements': '密碼太簡單了，換一個長一點的。',
  'auth/too-many-requests': '試太多次了，等幾分鐘再試。',
  'auth/network-request-failed': '連不上網路，檢查網路後再試一次。',
  'auth/operation-not-allowed': '老師還沒有在 Firebase 開啟「電子郵件/密碼」登入。',
  'auth/configuration-not-found': '老師還沒有在 Firebase 開啟 Authentication。',
  'permission-denied': '資料庫規則還沒設定好，請老師檢查 Firestore 規則。'
};
const explain = e => MESSAGES[e?.code] || '出了一點問題，請再試一次。';

if (firebaseConfig.apiKey) start();

function start() {
  document.head.append(el('style', { textContent: `
#login{width:min(440px,94vw)}#login h2{font-size:28px}#login form{display:grid;gap:12px;margin-top:14px}
#login .tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px}#login .tabs button{background:var(--key)}#login .tabs button[aria-pressed=true]{background:var(--go);color:#fff}
#login .two{display:grid;grid-template-columns:1fr 1fr;gap:12px}#login label{display:grid;gap:4px;font-weight:700}
#login input:not([type=checkbox]){font:inherit;font-size:20px;width:100%;min-height:48px;padding:6px 12px;border:2px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink)}#login input:focus-visible{outline:4px solid #12b5a6;outline-offset:1px}
#login .ck{display:flex;gap:10px;align-items:center;font-weight:500;font-size:16px;min-height:32px}#login .ck input{width:22px;height:22px;accent-color:#0c8577;flex:none}
#login [role=alert]{color:var(--bad);font-weight:700;min-height:1.5em}#login small{font-size:14px;color:var(--soft);line-height:1.5}#login .go:disabled{opacity:.6;cursor:default}
#acct{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;justify-content:center;font-weight:700}#acct:not([hidden]){margin-top:2px}#acct button{background:#fff6ea;color:#35173f;padding:4px 16px}#acct span[data-warn]{color:#8c1720}` }));

  const field = (id, label, props) => el('label', { htmlFor: id }, label, el('input', { id, required: true, ...props }));
  const cls = field('lg-class', '班級（例如 601）', { inputMode: 'numeric', maxLength: 3, autocomplete: 'off' });
  const seat = field('lg-seat', '座號', { inputMode: 'numeric', maxLength: 2, autocomplete: 'off' });
  const pw = field('lg-pw', '密碼（至少 6 個字）', { type: 'password', maxLength: 64, autocomplete: 'current-password' });
  const pw2 = field('lg-pw2', '再輸入一次密碼', { type: 'password', maxLength: 64, autocomplete: 'new-password' });
  const show = el('input', { type: 'checkbox', id: 'lg-show' }), keep = el('input', { type: 'checkbox', id: 'lg-keep' });
  const alertBox = el('div'); alertBox.setAttribute('role', 'alert');
  const go = el('button', { className: 'go', type: 'submit' }), tabIn = el('button', { type: 'button', textContent: '登入' }), tabUp = el('button', { type: 'button', textContent: '註冊' });
  const note = el('small'), guest = el('button', { type: 'button', className: 'lite', textContent: '先不登入，直接玩' });
  const form = el('form', { noValidate: true }, el('div', { className: 'two' }, cls, seat), pw, pw2,
    el('label', { className: 'ck' }, show, '顯示密碼'), el('label', { className: 'ck' }, keep, '這是我自己的裝置，下次自動登入'), alertBox, go, guest, note);
  const box = el('dialog', { id: 'login' }, el('h2', { textContent: '怪獸討伐記' }), el('div', { className: 'tabs' }, tabIn, tabUp), form);
  box.setAttribute('aria-label', '登入或註冊');
  document.body.append(box);
  box.addEventListener('cancel', e => e.preventDefault());

  const $ = id => document.getElementById(id), acct = $('acct');
  let mode = 'in', busy = false, fb = null, current = null;
  const setMode = m => {
    mode = m; tabIn.setAttribute('aria-pressed', m === 'in'); tabUp.setAttribute('aria-pressed', m === 'up');
    pw2.hidden = m === 'in'; $('lg-pw').autocomplete = m === 'in' ? 'current-password' : 'new-password';
    go.textContent = m === 'in' ? '登入' : '註冊並開始'; alertBox.textContent = '';
    note.textContent = m === 'in' ? '忘記密碼請找老師。沒登入的進度只存在這台裝置。' : '請用自己的班級和座號，每個座號只能註冊一次。不要用其他網站用過的密碼。';
  };
  const setBusy = (b, text) => { busy = b; go.disabled = guest.disabled = tabIn.disabled = tabUp.disabled = b; if (text) go.textContent = text; else go.textContent = mode === 'in' ? '登入' : '註冊並開始'; };
  const open = () => { if (!box.open) box.showModal(); };
  const reset = () => { form.reset(); $('lg-pw').type = $('lg-pw2').type = 'password'; setMode('in'); };
  const bar = (text, label, act, warn) => { const t = el('span', { textContent: text }); if (warn) t.dataset.warn = '1'; acct.replaceChildren(t, el('button', { textContent: label, onclick: act })); acct.hidden = false; };
  let guesting = false;
  const teach = fn => { game.roster = fn; $('statb').hidden = !fn; if (!fn && $('stat').open) $('stat').close(); };
  const asGuest = () => { if (guesting) return; guesting = true; current = null; game.board = null; teach(null); game.use('', null, null); bar('訪客模式', '登入或註冊', () => { session.set('circle-guest', ''); guesting = false; reset(); open(); }); };

  tabIn.onclick = () => setMode('in'); tabUp.onclick = () => setMode('up');
  show.onchange = () => { $('lg-pw').type = $('lg-pw2').type = show.checked ? 'text' : 'password'; };
  guest.onclick = () => { session.set('circle-guest', '1'); box.close(); asGuest(); };

  let loading = null;
  const load = () => loading ||= Promise.all(['app', 'auth', 'firestore'].map(n => import(`${SDK}firebase-${n}.js`))).then(([A, U, D]) => {
    const app = A.initializeApp(firebaseConfig); return fb = { U, D, auth: U.getAuth(app), db: D.getFirestore(app) };
  }).catch(e => { loading = null; throw Object.assign(e, { code: 'auth/network-request-failed' }); });

  // 登入後：取回雲端進度，換成這位學生的資料
  async function enter(user) {
    const id = String(user.email || '').split('@')[0], [c, n] = id.split('-');
    if (!n || user.email !== id + DOMAIN) { await fb.U.signOut(fb.auth); return; }
    const { D, db } = fb, ref = D.doc(db, 'students', id), local = game.cached(id);
    const label = `${c} 班 ${n} 號`, still = () => current === id;
    current = id; guesting = false;
    const status = msg => { if (still()) bar(msg ? `${label}（${msg}）` : label, '登出', leave, !!msg); };
    // done 的鍵是題目序號（從 0 開始），值是 1～3 顆星；c 開頭的鍵是擊敗次數，例如 c0；第 28 題起和用掉的星星收在 x 裡，例如 { 27: 次數×10＋星數, s: 用掉的星星 }；t 是每題的答題紀錄（次數×10000＋答對次數）
    const write = (fn, msg = '還沒存到雲端') => { flag.set(id, true); fn().then(() => { flag.set(id, false); status(''); }, () => status(msg)); };
    const base = () => ({ cls: c, seat: Number(n), updatedAt: D.serverTimestamp() });
    // 排行榜只放班級、座號、分數；寫不進去也不影響自己的進度
    const rank = () => { const score = game.score; if (score > 0) D.setDoc(D.doc(db, 'board', id), { ...base(), score }).catch(() => {}); };
    const board = async () => (await D.getDocs(D.query(D.collection(db, 'board'), D.orderBy('score', 'desc'), D.limit(10)))).docs.map(d => ({ ...d.data(), me: d.id === id }));
    // 老師看全部學生的紀錄（不含自己）
    const roster = async () => (await D.getDocs(D.collection(db, 'students'))).docs.filter(d => d.id !== TEACHER).map(d => ({ ...d.data(), id: d.id }));
    const hooks = {
      touch: () => flag.set(id, true), // 有還沒上傳的答題紀錄
      put: entry => { write(() => D.setDoc(ref, { ...base(), done: entry }, { merge: true })); if (entry.t) rank(); }, // 答對率變了，排行榜也更新
      win: entry => { write(() => D.setDoc(ref, { ...base(), done: entry }, { merge: true })); rank(); },
    };
    let done = local, warn = '';
    try {
      const snap = await D.getDoc(ref), cloud = snap.exists() ? snap.data().done || {} : null;
      if (!still()) return;
      done = { ...(cloud || {}) };
      const x = { ...(done.x || {}) }; let old = false;
      for (const k in done) if (/^e\d+$/.test(k)) { const n = k.slice(1); x[n] = Math.max(x[n] || 0, done[k]); delete done[k]; old = true; } // 舊格式 e27 併進 x
      if (flag.get(id)) { // 上次沒存成功的補上
        for (const k in local) if (k !== 'x' && k !== 't') done[k] = Math.max(done[k] || 0, local[k]);
        for (const k in local.x || {}) x[k] = Math.max(x[k] || 0, local.x[k]);
      }
      if (Object.keys(x).length) done.x = x;
      if (flag.get(id) && local.t) { done.t = { ...(done.t || {}) }; for (const k in local.t) done.t[k] = Math.max(done.t[k] || 0, local.t[k]); }
      if (!cloud || old || flag.get(id)) write(() => D.setDoc(ref, { ...base(), done }));
    } catch (e) { warn = e?.code === 'permission-denied' ? '資料庫規則未設定' : '目前離線'; flag.set(id, true); }
    if (!still()) return;
    session.set('circle-guest', ''); reset(); box.close(); game.use(id, done, hooks); game.board = board; teach(id === TEACHER ? roster : null); rank(); status(warn);
  }
  async function leave() {
    try { await fb.U.signOut(fb.auth); } catch { bar('登出沒有成功，請關掉其他分頁再試', '登出', leave, true); return; }
  }

  form.onsubmit = async e => {
    e.preventDefault(); if (busy) return;
    const c = $('lg-class').value.trim(), n = Number($('lg-seat').value.trim()), p = $('lg-pw').value;
    const fail = (m, f) => { alertBox.textContent = m; if (f) $(f).focus(); };
    if (!/^[1-9]\d{2}$/.test(c)) return fail('班級請填 3 個數字，例如六年一班是 601。', 'lg-class');
    if (!Number.isInteger(n) || n < 1 || n > 99) return fail('座號請填 1 到 99 的數字。', 'lg-seat');
    if (p.length < 6) return fail('密碼至少要 6 個字。', 'lg-pw');
    if (mode === 'up' && p !== $('lg-pw2').value) return fail('兩次輸入的密碼不一樣。', 'lg-pw2');
    alertBox.textContent = ''; setBusy(true, '請稍等…');
    try {
      const { U, auth } = await load();
      await U.setPersistence(auth, keep.checked ? U.browserLocalPersistence : U.browserSessionPersistence);
      const email = `${c}-${n}${DOMAIN}`;
      await (mode === 'in' ? U.signInWithEmailAndPassword : U.createUserWithEmailAndPassword)(auth, email, p);
      watch();
    } catch (err) { fail(explain(err)); }
    setBusy(false);
  };

  let watching = false;
  function watch() {
    if (watching) return; watching = true;
    fb.U.onAuthStateChanged(fb.auth, user => {
      if (user) { enter(user); return; }
      const was = current; current = null; game.board = null; teach(null);
      if (session.get('circle-guest')) return asGuest();
      if (was) game.use('', null, null);
      acct.hidden = true; reset(); open();
    });
  }

  setMode('in');
  if (session.get('circle-guest')) asGuest(); else open();
  setBusy(true, '連線中…');
  load().then(watch).catch(err => { alertBox.textContent = explain(err); }).finally(() => setBusy(false));
}
