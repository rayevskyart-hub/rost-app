/* Рост в кайф: мини-приложение для @uvatenko_bot.
   Результаты человека приходят из таблицы событий (Apps Script) после проверки подписи Telegram.
   Демо-режим для проверки вёрстки: адрес с ?demo=1 (и &state=new|test|full). */
(function () {
  'use strict';

  const C = window.CONTENT;
  const params = new URLSearchParams(location.search);
  const DEMO_ON = params.get('demo') === '1';

  const tg = window.Telegram && window.Telegram.WebApp;
  const inTg = !!(tg && tg.initData);
  const ver = (v) => inTg && typeof tg.isVersionAtLeast === 'function' && tg.isVersionAtLeast(v);
  const tgUser = (inTg && tg.initDataUnsafe && tg.initDataUnsafe.user) || null;
  const startParam = (inTg && tg.initDataUnsafe && tg.initDataUnsafe.start_param) || params.get('tgWebAppStartParam') || '';

  /* ---------- данные человека ---------- */
  // профиль из таблицы -> модель для экранов
  function model(p) {
    p = p || {};
    const out = {};
    if (p.test && p.test.zone) {
      const t = p.test;
      out.test = { total: Number(t.total) || 0, level: t.level || '', phrase: t.phrase || '', zones: t.lights || {},
        main: C.zoneByName[t.zone] || 'nodata', plan: (t.plan || []).filter(Boolean), role: t.role || '' };
    }
    ['rychag', 'cena', 'rol'].forEach((k) => { if (p[k] && p[k].sc && p[k].sc !== 'none') out[k] = p[k]; });
    return out;
  }
  const CACHE = 'rvk_profile_v1';
  function readCache() {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE) || 'null');
      if (c && tgUser && c.u === tgUser.id) return model(c.p);
    } catch (e) { /* хранилище недоступно */ }
    return null;
  }
  function writeCache(p) { try { if (tgUser) localStorage.setItem(CACHE, JSON.stringify({ u: tgUser.id, p })); } catch (e) { /* */ } }

  let demoKey = ['new', 'test', 'full'].includes(params.get('state')) ? params.get('state') : 'test';
  const cached = DEMO_ON ? null : readCache();
  let D = DEMO_ON ? model(window.DEMO[demoKey]) : (cached || {});
  // loading: ждём таблицу, ok: данные свежие, error: не загрузилось, outside: открыто не в Telegram
  let loadState = DEMO_ON ? 'ok' : !inTg ? 'outside' : cached ? 'refresh' : 'loading';
  const TABS = ['home', 'tests', 'result', 'egor'];
  let tab = TABS.includes(params.get('tab')) ? params.get('tab') : TABS.includes(startParam) ? startParam : 'home';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n).toLocaleString('ru-RU').replace(/ /g, ' ');
  // деньги как в боте (калькулятор fmt_): 833, 2,5 тыс., 13 тыс., 1,5 млн
  const money = (v) => {
    const n = Math.round(Number(v) || 0);
    if (n >= 1e6) return String(Math.round(n / 1e5) / 10).replace('.', ',') + ' млн';
    if (n >= 1e4) return Math.round(n / 1000) + ' тыс.';
    if (n >= 1000) return String(Math.round(n / 100) / 10).replace('.', ',') + ' тыс.';
    return String(n);
  };

  /* ---------- Telegram ---------- */
  if (tg) { try { tg.ready(); tg.expand(); } catch (e) { /* вне Telegram */ } }
  if (ver('7.7')) { try { tg.disableVerticalSwipes(); } catch (e) { /* старый клиент */ } }

  function applyTheme() {
    const forced = params.get('theme');
    const scheme = forced || (inTg ? tg.colorScheme : (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    document.documentElement.dataset.theme = scheme === 'dark' ? 'dark' : 'light';
    const cs = getComputedStyle(document.documentElement);
    const bg = cs.getPropertyValue('--bg').trim();
    const card = cs.getPropertyValue('--card').trim();
    if (ver('6.1')) { try { tg.setHeaderColor(bg); tg.setBackgroundColor(bg); } catch (e) { /* */ } }
    if (ver('7.10')) { try { tg.setBottomBarColor(card); } catch (e) { /* */ } }
  }
  applyTheme();
  if (tg && tg.onEvent) tg.onEvent('themeChanged', applyTheme);

  const haptic = (kind = 'light') => { if (ver('6.1')) { try { tg.HapticFeedback.impactOccurred(kind); } catch (e) { /* */ } } };
  const hapticOk = () => { if (ver('6.1')) { try { tg.HapticFeedback.notificationOccurred('success'); } catch (e) { /* */ } } };

  const userName = (() => {
    const u = inTg && tg.initDataUnsafe && tg.initDataUnsafe.user;
    return (u && u.first_name) || (DEMO_ON ? 'Артём' : '');
  })();

  /* ---------- всплывашки ---------- */
  function popup({ title, message, buttons }) {
    buttons = buttons || [{ type: 'ok' }];
    return new Promise((resolve) => {
      if (ver('6.2')) {
        try { tg.showPopup({ title, message, buttons }, (id) => resolve(id)); return; } catch (e) { /* fallthrough */ }
      }
      const wrap = $('#modal');
      const names = { ok: 'Понятно', close: 'Закрыть', cancel: 'Отмена' };
      $('#modal-box').innerHTML = `
        ${title ? `<h3>${esc(title)}</h3>` : ''}<p>${esc(message)}</p>
        <div class="btn-row">${buttons.map((b, i) => `<button class="btn ${b.type === 'cancel' || b.type === 'close' ? 'line' : ''}" data-i="${i}">${esc(b.text || names[b.type] || 'OK')}</button>`).join('')}</div>`;
      wrap.classList.add('on');
      $$('#modal-box [data-i]').forEach((el) => el.addEventListener('click', () => {
        wrap.classList.remove('on');
        const b = buttons[+el.dataset.i];
        resolve(b.id || b.type);
      }));
    });
  }

  let toastTimer;
  function toast(text) {
    const t = $('#toast'); t.textContent = text; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
  }

  /* ---------- переходы в бот и ссылки ---------- */
  // событие в таблицу «Рост в кайф: события бота» (лист «События», событие app)
  const sentOnce = new Set();
  function track(ev, once) {
    if (DEMO_ON) { console.log('[track]', ev); return; }
    if (!inTg) return;
    if (once) { if (sentOnce.has(ev)) return; sentOnce.add(ev); }
    const body = JSON.stringify({ action: 'app', initData: tg.initData, ev, want: 'none' });
    try { if (navigator.sendBeacon && navigator.sendBeacon(C.api, new Blob([body], { type: 'text/plain' }))) return; } catch (e) { /* */ }
    try { fetch(C.api, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' } }); } catch (e) { /* */ }
  }

  async function loadProfile() {
    if (DEMO_ON || !inTg) return;
    const before = JSON.stringify(D);
    try {
      const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = setTimeout(() => { if (ctrl) ctrl.abort(); }, 20000);
      const res = await fetch(C.api, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({ action: 'app', initData: tg.initData, ev: 'open', src: startParam || 'menu' }),
      });
      clearTimeout(timer);
      const j = await res.json();
      if (!j || !j.ok) throw new Error((j && j.error) || 'bad response');
      D = model(j.profile);
      writeCache(j.profile || {});
      loadState = 'ok';
    } catch (e) {
      loadState = 'error';
      console.warn('profile', e);
    }
    if (JSON.stringify(D) !== before || $('[data-loading]')) render();
  }

  function goBot(key) {
    haptic('medium');
    track('cta_' + key);
    if (DEMO_ON) {
      popup({ title: 'Демо-режим', message: 'В рабочей версии здесь откроется чат с ботом и сразу начнётся нужный шаг. Приложение свернётся, отвечать будешь в чате.' });
      return;
    }
    const url = `https://t.me/${C.bot}?start=${C.start[key]}`;
    if (inTg) { tg.openTelegramLink(url); setTimeout(() => { try { tg.close(); } catch (e) { /* */ } }, 400); } else { location.href = url; }
  }

  function openUrl(url) {
    haptic();
    const lk = Object.keys(C.links).find((k) => C.links[k] === url);
    if (lk) track('link_' + lk);
    if (inTg) {
      if (/^https:\/\/t\.me\//.test(url)) tg.openTelegramLink(url); else tg.openLink(url);
    } else { window.open(url, '_blank', 'noopener'); }
  }

  async function signupDiag() {
    const id = await popup({
      title: 'Записаться на диагностику?',
      message: 'Диагностика платная. Стоимость зависит от задачи и масштаба бизнеса, Егор назовёт её лично до встречи, без обязательств.',
      buttons: [{ id: 'yes', type: 'default', text: 'Записаться' }, { type: 'cancel' }],
    });
    if (id !== 'yes') return;
    goBot('diag');
  }

  async function signupTeam() {
    const id = await popup({
      title: 'Заявка команде Webolution',
      message: 'Передам задачу команде, с тобой свяжутся прямо в чате и уточнят детали.',
      buttons: [{ id: 'yes', type: 'default', text: 'Оставить заявку' }, { type: 'cancel' }],
    });
    if (id !== 'yes') return;
    goBot('team');
  }

  /* ---------- иконки ---------- */
  const I = {
    home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/></svg>',
    tests: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/></svg>',
    result: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 3v9l6.4 6.4"/></svg>',
    egor: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
    test: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>',
    rychag: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h18l-7 8v6l-4 2v-8z"/></svg>',
    cena: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 20V4h6a4 4 0 0 1 0 8H6"/><path d="M6 16h8"/></svg>',
    rol: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5"/><path d="M9 2h6"/></svg>',
    tgm: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M21 4 3 11l6 2 2 6 3-4 5 4z"/><path d="m9 13 8-6"/></svg>',
    yt: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z" fill="currentColor"/></svg>',
    ig: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
    chat: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>',
    team: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.5c2.5 0 4.2 1.4 5 4"/></svg>',
    diag: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
    chev: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  };

  const TEST = Object.fromEntries(C.tests.map((t) => [t.key, t]));
  const ZONE = Object.fromEntries(C.zones.map((z) => [z.key, z]));
  const ST = { g: ['g', 'в норме'], y: ['y', 'есть риски'], r: ['r', 'тормозит рост'], n: ['', 'нет данных'] };
  const COLOR = { g: 'var(--green)', y: 'var(--yellow)', r: 'var(--red)', n: 'var(--grey)' };

  /* ---------- логика следующего шага (как «Подобрать мне» в боте) ---------- */
  function magnetOrder(d) {
    const m = d.test && d.test.main;
    if (m === 'econ' || m === 'prod' || m === 'nodata') return ['cena', 'rychag', 'rol'];
    if (m === 'team' || m === 'mgmt' || m === 'owner') return ['rol', 'rychag', 'cena'];
    return ['rychag', 'cena', 'rol'];
  }
  function nextKey(d) {
    if (!d.test) return 'test';
    for (const k of magnetOrder(d)) if (!d[k]) return k;
    return 'diag';
  }
  const doneCount = (d) => ['test', 'rychag', 'cena', 'rol'].filter((k) => d[k]).length;

  /* ---------- графика ---------- */
  function wheel(zones, main, opts = {}) {
    const cx = 170, cy = 165, R = 98, n = C.zones.length, step = 360 / n, gap = 5;
    const pt = (a, r) => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)];
    const size = { g: 1, y: 0.72, r: 0.46, n: 0.25 };
    let s = '';
    [0.4, 0.7, 1].forEach((k) => { s += `<circle class="ring-bg" cx="${cx}" cy="${cy}" r="${(R * k).toFixed(1)}"/>`; });
    C.zones.forEach((z, i) => {
      const st = zones[z.key] || 'n';
      const r = R * size[st];
      const a0 = -90 + i * step + gap / 2, a1 = a0 + step - gap;
      const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r);
      const [ix0, iy0] = pt(a0, 10), [ix1, iy1] = pt(a1, 10);
      s += `<path class="petal" data-zone="${z.key}" style="animation-delay:${i * 60}ms" d="M${ix0.toFixed(1)} ${iy0.toFixed(1)} L${x0.toFixed(1)} ${y0.toFixed(1)} A${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)} L${ix1.toFixed(1)} ${iy1.toFixed(1)} A10 10 0 0 0 ${ix0.toFixed(1)} ${iy0.toFixed(1)}Z" fill="${COLOR[st]}" fill-opacity="${z.key === main ? 1 : 0.85}"/>`;
      if (!opts.noLabels) {
        const am = a0 + (step - gap) / 2;
        const [lx, ly] = pt(am, R + 16);
        const c = Math.cos(am * Math.PI / 180);
        const anchor = c > 0.3 ? 'start' : c < -0.3 ? 'end' : 'middle';
        const dy = Math.sin(am * Math.PI / 180) > 0.5 ? 10 : Math.sin(am * Math.PI / 180) < -0.5 ? -2 : 4;
        s += `<text x="${lx.toFixed(1)}" y="${(ly + dy).toFixed(1)}" text-anchor="${anchor}" class="${z.key === main ? 'main' : ''}">${esc(z.short)}</text>`;
      }
    });
    s += `<circle cx="${cx}" cy="${cy}" r="9" fill="var(--card)"/>`;
    return `<div class="wheel"><svg viewBox="-20 30 380 275" role="img" aria-label="Карта 7 зон бизнеса">${s}</svg></div>`;
  }

  function ring(total, max = 20) {
    const r = 36, L = 2 * Math.PI * r, off = L * (1 - total / max);
    return `<div class="ring"><svg viewBox="0 0 84 84"><defs><linearGradient id="ringGrad" x1="0" x2="1"><stop offset="0" stop-color="#4AB1FE"/><stop offset="1" stop-color="#07EBFE"/></linearGradient></defs>
      <circle class="track" cx="42" cy="42" r="${r}" fill="none" stroke-width="8"/>
      <circle class="val" cx="42" cy="42" r="${r}" fill="none" stroke-width="8" stroke-dasharray="${L.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg>
      <div class="v num"><div><b>${total}</b><small>из ${max}</small></div></div></div>`;
  }

  function funnel(r) {
    const first = r.steps[0][1];
    return `<div class="funnel">${r.steps.map(([name, v], i) => {
      const w = Math.max(24, Math.sqrt(v / first) * 100);
      const pct = i ? Math.round((v / r.steps[i - 1][1]) * 100) + '%' : '';
      return `<div class="f-row"><span class="fl">${esc(name)}</span><div class="f-bar num ${i === r.weak ? 'weak' : ''}" style="width:${w}%;animation-delay:${i * 90}ms"><span>${fmt(v)}</span><span class="pct">${pct}</span></div></div>`;
    }).join('')}</div>`;
  }

  function gauge(c) {
    const max = Math.max(c.cap * 1.6, c.cac * 1.2);
    const now = Math.min(100, (c.cac / max) * 100), cap = (c.cap / max) * 100;
    const cl = (x) => Math.min(84, Math.max(16, x));
    let lNow = cl(now), lCap = cl(cap);
    if (Math.abs(lNow - lCap) < 32) {
      if (now >= cap) { lCap = cl(lNow - 32); lNow = Math.max(lNow, lCap + 32); } else { lNow = cl(lCap - 32); lCap = Math.max(lCap, lNow + 32); }
    }
    return `<div class="gauge" style="--now:${now}%;--cap:${cap}%">
      <div class="g-track"><div class="g-fill"></div><div class="g-cap"></div></div>
      <div class="g-labels num"><span style="left:${lNow}%"><b>${money(c.cac)} ₽</b>платишь</span><span style="left:${lCap}%"><b>до ${money(c.cap)} ₽</b>можно</span></div>
    </div>`;
  }

  /* ---------- экраны ---------- */
  function protoBar() {
    if (!DEMO_ON) return '';
    const b = (k, t) => `<button data-demo="${k}" class="${demoKey === k ? 'on' : ''}">${t}</button>`;
    return `<div class="proto"><b>Демо</b><span>показать как:</span><span class="seg">${b('new', 'Новичок')}${b('test', 'После теста')}${b('full', 'Всё пройдено')}</span></div>`;
  }

  const skeleton = (h = 150) => `<div class="card skel" data-loading style="height:${h}px"><i></i><i></i><i></i></div>`;
  const mainOf = (T) => C.mainZones[T.main] || C.mainZones.nodata;

  function nextCard() {
    if (loadState === 'loading') return skeleton(190);
    const k = nextKey(D);
    if (k === 'test') {
      return `<div class="card next"><div class="label">Твой первый шаг</div><h3>Начни с экспресс-теста</h3>
        <p>15 коротких вопросов. Покажу, какая из 7 зон бизнеса сильнее всего тормозит рост, и что с этим сделать на этой неделе.</p>
        <div class="meta"><span class="chip blue">3 минуты</span><span class="chip">15 вопросов</span><span class="chip">7 зон</span></div>
        <div class="btn-row"><button class="btn" data-bot="test" data-label="Экспресс-тест">Пройти тест <span class="arr">→</span></button></div></div>`;
    }
    if (k === 'diag') {
      return `<div class="card next"><div class="label">Следующий шаг</div><h3>Картина по трём зонам готова 👏</h3>
        <p>Цифры собраны. Дальше самое ценное: вместе найти одно главное ограничение и решить, что менять первым.</p>
        <div class="btn-row"><button class="btn" data-act="diag">Разобрать с Егором</button></div>
        <div class="btn-row" style="margin-top:8px"><button class="btn ghost" data-tab="result">Мой результат</button></div></div>`;
    }
    const t = TEST[k];
    const z = ZONE[D.test.main];
    const why = { rychag: (z ? `Главное узкое место у тебя: <b>${esc(z.name.toLowerCase())}</b>. ` : '') + 'РЫЧАГ покажет, на каком шаге теряются клиенты и сколько это в деньгах.',
      cena: 'Узнаешь, сколько можно платить за одного клиента и не уйти в минус. Пригодится, когда решаешь бюджет на рекламу.',
      rol: 'Посчитаем, сколько часов в месяц съедают согласования, и я дам готовое сообщение команде.' }[k];
    return `<div class="card next"><div class="label">Следующий шаг</div><h3>Посчитай ${esc(t.acc)}</h3><p>${why}</p>
      <div class="meta"><span class="chip blue">${esc(t.time)}</span><span class="chip">${esc(t.qty)}</span></div>
      <div class="btn-row"><button class="btn" data-bot="${k}" data-label="${esc(t.title)}">Посчитать ${esc(t.acc)} <span class="arr">→</span></button></div>
      <div class="btn-row" style="margin-top:8px"><button class="btn ghost" data-tab="result">Мой результат</button></div></div>`;
  }

  function pictureCard() {
    if (loadState === 'loading') return skeleton(150);
    const n = doneCount(D);
    const items = [['test', 'Экспресс-тест'], ['rychag', 'РЫЧАГ'], ['cena', 'ЦЕНА'], ['rol', 'РОЛЬ']];
    return `<div class="card"><div class="picture-head"><h3>Картина бизнеса</h3><span class="num">${n} из 4</span></div>
      <div class="pbar">${items.map(([k], i) => `<i class="${D[k] ? 'on' : ''}" style="animation-delay:${i * 120}ms"></i>`).join('')}</div>
      <div class="plist">${items.map(([k, t]) => `<button class="pitem ${D[k] ? 'done' : ''}" data-open-test="${k}"><span class="dot">${D[k] ? '✓' : ''}</span>${t}</button>`).join('')}</div></div>`;
  }

  function statusCard() {
    if (loadState === 'outside') {
      return `<div class="card notice" style="margin-top:12px"><b>Открой приложение в Telegram</b><p class="small">В браузере не видно твоих результатов. В Telegram приложение покажет их автоматически.</p>
        <div class="btn-row"><button class="btn" data-url="${C.appLink}">Открыть в Telegram</button></div></div>`;
    }
    if (loadState === 'error' && !doneCount(D)) {
      return `<div class="card notice" style="margin-top:12px"><b>Не получилось загрузить результаты</b><p class="small">Проверь интернет и попробуй ещё раз.</p>
        <div class="btn-row"><button class="btn line" data-act="reload">Обновить</button></div></div>`;
    }
    return '';
  }

  function renderHome() {
    const hello = userName ? `Привет, ${esc(userName)} 👋` : 'Привет 👋';
    return `${protoBar()}
      <div class="hero">
        <div class="hero-top"><div class="avatar photo" role="img" aria-label="Егор Уватенко" style="background-image:url(img/egor-avatar.jpg)"></div>
          <div><div class="hero-name">Егор Уватенко</div><div class="hero-role">предприниматель, основатель Webolution</div></div></div>
        <div class="hero-word">Рост<br><span>в кайф</span></div>
        <p class="hero-text">Помогаю собственникам найти, что тормозит рост, и расти без надрыва.</p>
      </div>
      <div class="hello">${hello}</div>
      ${statusCard()}
      <div style="margin-top:12px">${nextCard()}</div>
      <div class="section-title">Твой прогресс</div>
      ${pictureCard()}
      <div class="section-title">Разбор с Егором</div>
      <div class="card diag-card"><div class="label">Диагностика</div><h3>90 минут, одно главное ограничение</h3>
        <p>Разбираем твои цифры и находим 1-3 решения, которые быстрее всего дадут деньги или время.</p>
        <button class="btn light" data-act="diag-info">Как это проходит</button></div>
      <div class="section-title">Читать и смотреть</div>
      <div class="tiles">
        <button class="tile" data-url="${C.links.channel}"><span class="ico">${I.tgm}</span>Канал</button>
        <button class="tile" data-url="${C.links.youtube}"><span class="ico">${I.yt}</span>YouTube</button>
        <button class="tile" data-url="${C.links.instagram}"><span class="ico">${I.ig}</span>Instagram</button>
      </div>`;
  }

  function testPreview(k) {
    if (k === 'test') return wheel({ econ: 'y', prod: 'g', mkt: 'y', sales: 'r', team: 'g', mgmt: 'y', owner: 'r' }, 'sales', { noLabels: false });
    if (k === 'rychag') return funnel({ steps: [['Заявки', 100], ['Целевые', 50], ['Разговор', 20], ['Оплата', 5]], weak: 3 });
    if (k === 'cena') return gauge({ cac: 5000, cap: 13000 });
    return `<div class="big-num num"><b>16 ч</b><span class="muted">в месяц на согласования</span></div>`;
  }

  function testCard(t, reco) {
    const done = !!D[t.key];
    const status = done ? '<span class="chip g">✓ Пройден</span>' : (t.badge ? `<span class="chip blue">${esc(t.badge)}</span>` : '');
    const actions = done
      ? `<div class="btn-row"><button class="btn" data-goto-result="${t.key}">Мой результат</button><button class="btn line" data-bot="${t.key}" data-label="${esc(t.title)}">Пересчитать</button></div>`
      : `<div class="btn-row"><button class="btn" data-bot="${t.key}" data-label="${esc(t.title)}">Пройти в боте <span class="arr">→</span></button></div>`;
    return `<div class="card test ${reco ? 'reco' : ''}" id="t-${t.key}">
      <button class="test-head" data-toggle-test="${t.key}">
        <span class="test-ico ti-${t.key}">${I[t.key]}</span>
        <span style="flex:1;min-width:0"><span class="test-title"><b>${esc(t.title)}</b>${status}${reco && !done ? '<span class="chip blue">Рекомендую</span>' : ''}</span>
          <span class="test-promise" style="display:block">${esc(t.promise)}</span>
          <span class="meta" style="margin-top:8px"><span class="chip">${esc(t.time)}</span><span class="chip">${esc(t.qty)}</span></span></span>
        <span class="test-chev">${I.chev}</span>
      </button>
      <div class="test-body"><div><div class="test-inner">
        <div class="preview"><div class="preview-label">Так выглядит результат</div>${testPreview(t.key)}</div>
        <div class="cols"><h4>Что посчитаем</h4><ul class="ticks dots">${t.what.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
          <h4>Что получишь</h4><ul class="ticks">${t.get.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
        <div class="who">💡 ${esc(t.who)}</div>
        ${actions}
      </div></div></div>
    </div>`;
  }

  function renderTests() {
    const reco = nextKey(D);
    return `${protoBar()}
      <h1 class="h1">Тесты для бизнеса</h1>
      <p class="lead">Короткие проверки по 1-3 минуты. Можно отвечать примерно или жать «Не знаю»: это тоже результат.</p>
      <div class="card row-link" style="margin-top:16px" role="button" data-act="pick">
        <span class="ico">${I.diag}</span><span><span class="t">Не знаешь, с чего начать?</span><span class="s" style="display:block">Подберу тест под твою ситуацию</span></span><span class="go">›</span></div>
      <div class="section-title">Все тесты</div>
      ${C.tests.map((t) => testCard(t, t.key === reco)).join('')}`;
  }

  function rychagSteps(r) { return [['Заявки', r.a], ['Целевые', r.b], ['Разговор', r.c], ['Оплата', r.d]]; }

  function magnetBlock(k) {
    const t = TEST[k];
    const head = (sub) => `<div class="mag-head"><span class="test-ico ti-${k}">${I[k]}</span><div><b>${esc(t.title)}</b><div class="s">${sub}</div></div></div>`;
    const redo = (txt) => `<div class="btn-row"><button class="btn line" data-bot="${k}">${txt || 'Пересчитать'}</button></div>`;
    if (!D[k]) {
      return `<div class="card mag ghost" id="m-${k}">${head(esc(t.promise))}
        <div class="btn-row"><button class="btn ghost" data-bot="${k}">Посчитать за ${esc(t.time.replace(' мин', ' минуты').replace('1 минуты', '1 минуту'))}</button></div></div>`;
    }
    if (k === 'rychag') {
      const r = D.rychag;
      const sub = 'где теряются клиенты, за 2 месяца';
      if (r.sc === 'A' || r.sc === 'OK') {
        const weak = r.sc === 'A' ? { qual: 1, talk: 2, paid: 3 }[r.stage] : -1;
        const txt = r.sc === 'OK'
          ? 'Все этапы выше ориентиров 👍 Продажи сейчас не главное ограничение: смотри на экономику и роль собственника.'
          : (r.money ? esc(r.money) : `Больше всего теряешь на этапе <b>«${esc(r.stage_name)}»</b>.`);
        return `<div class="card mag" id="m-rychag">${head(sub)}${funnel({ steps: rychagSteps(r), weak })}
          <div class="money ${r.sc === 'OK' ? 'ok' : ''}">${r.sc === 'OK' ? '✅' : '💸'}<span>${r.sc === 'A' && r.stage_name ? `Слабое место: <b>«${esc(r.stage_name)}»</b>. ` : ''}${txt}</span></div></div>`;
      }
      const steps = rychagSteps(r);
      const known = steps.filter((x) => x[1] !== null && x[1] !== undefined).length;
      const msg = {
        BOX: `Известно ${known} из 4 цифр. Посчитай недостающие, и я покажу, на каком шаге теряются деньги.`,
        BLIND: 'Цифры воронки пока не считаются. Это и есть первое ограничение: без них не видно, где теряются клиенты.',
        ZERO: 'За 2 месяца заявок не было. Сначала нужен поток клиентов: начни с маркетинга.',
        BAD: 'Цифры не сходятся: на следующем шаге людей больше, чем на предыдущем. Проверь и пересчитай.',
      }[r.sc] || 'Посчитай воронку ещё раз.';
      const list = r.sc === 'BOX' ? `<div class="facts">${steps.map(([n, v]) => `<div class="fact">${esc(n)}<b class="num">${v === null || v === undefined ? '?' : fmt(v)}</b></div>`).join('')}</div>` : '';
      return `<div class="card mag" id="m-rychag">${head(sub)}${list}<p class="small" style="margin-top:10px">${msg}</p>${redo(r.sc === 'BAD' ? 'Пересчитать' : 'Досчитать')}</div>`;
    }
    if (k === 'cena') {
      const c = D.cena;
      const sub = c.chk ? `средний чек ${money(c.chk)} ₽` : 'сколько можно платить за клиента';
      const v = {
        UNDER: `Ты платишь за клиента <b>${money(c.cac)} ₽</b>, а можешь до <b>${money(c.cap)} ₽</b>. Похоже, <b>недовкладываешь в рекламу</b>: есть запас, чтобы брать больше клиентов.`,
        OK: `Клиент стоит <b>${money(c.cac)} ₽</b> при потолке <b>${money(c.cap)} ₽</b>. <b>Реклама окупается</b>, запас есть.`,
        OVER: `Ты переплачиваешь за клиента: он стоит <b>${money(c.cac)} ₽</b>, а безопасный потолок <b>${money(c.cap)} ₽</b>. Клиент ещё окупается, но запаса почти нет.`,
        MINUS: `Каждый новый клиент в минус: он стоит <b>${money(c.cac)} ₽</b>, а приносит после прямых затрат около <b>${money(c.profit)} ₽</b>.`,
        NOCAC: `Можно платить за клиента до <b>${money(c.cap)} ₽</b>. Сколько платишь сейчас, неизвестно: посчитай, и сравним.`,
        BLIND: 'Не хватило среднего чека или доли прибыли, чтобы посчитать потолок.',
      }[c.sc] || '';
      const g = c.cac && c.cap ? gauge(c) : c.cap ? `<div class="money ok num">💰<span>Потолок цены клиента: <b>до ${money(c.cap)} ₽</b></span></div>` : '';
      const extra = c.sc === 'NOCAC' || c.sc === 'BLIND' ? redo('Досчитать') : '';
      return `<div class="card mag" id="m-cena">${head(esc(sub))}${g}<p class="small" style="margin-top:6px">${v}</p>${extra}</div>`;
    }
    const r = D.rol, R = C.rol;
    const a = R.asks[r.asks];
    const big = a ? `<div class="big-num num"><b>${a[1]} ч</b><span class="muted">в месяц уходит на «можно?»</span></div>`
      : '<div class="big-num num"><b>? ч</b><span class="muted">в месяц на «можно?»: пока не посчитано</span></div>';
    return `<div class="card mag" id="m-rol">${head('сколько стоят согласования')}${big}
      <div class="facts"><div class="fact">Спрашивают<b>${esc(a ? a[0] : 'не считал')}</b></div><div class="fact">Чаще всего<b>${esc(R.topic[r.topic] || '-')}</b></div>
        <div class="fact">Решить без тебя может<b>${esc(R.who[r.who] || '-')}</b></div><div class="fact ${r.away === 'stop' ? 'alert' : ''}">Без тебя 2 недели<b>бизнес ${esc(R.away[r.away] || '-')}</b></div></div>
      ${R.verdict[r.sc] ? `<p class="small" style="margin-top:10px">${esc(R.verdict[r.sc])}</p>` : ''}</div>`;
  }

  const planKey = (i) => `plan_${(D.test && D.test.main) || 'x'}_w${i}`;
  async function getPlanDone() {
    const keys = [0, 1, 2, 3].map(planKey);
    if (ver('6.9')) {
      return new Promise((res) => { try { tg.CloudStorage.getItems(keys, (err, v) => res(err ? {} : v || {})); } catch (e) { res({}); } });
    }
    const out = {};
    try { keys.forEach((k) => { out[k] = localStorage.getItem('rvk_' + k) || ''; }); } catch (e) { /* хранилище недоступно */ }
    return out;
  }
  function setPlanDone(i, val) {
    const k = planKey(i);
    if (ver('6.9')) { try { tg.CloudStorage.setItem(k, val ? '1' : ''); } catch (e) { /* */ } return; }
    try { localStorage.setItem('rvk_' + k, val ? '1' : ''); } catch (e) { /* */ }
  }

  function emptyResult() {
    if (loadState === 'loading') return skeleton(320);
    if (loadState === 'outside') return statusCard();
    const err = loadState === 'error'
      ? `<div class="card notice"><b>Не получилось загрузить результаты</b><p class="small">Проверь интернет и попробуй ещё раз.</p><div class="btn-row"><button class="btn line" data-act="reload">Обновить</button></div></div>` : '';
    return `${err}<div class="card empty">
        <svg class="ill" viewBox="0 0 120 120">${[0, 1, 2, 3, 4, 5, 6].map((i) => { const a = (-90 + i * 51.4 + 3) * Math.PI / 180, b = (-90 + i * 51.4 + 48) * Math.PI / 180, r = 30 + (i % 3) * 12; return `<path d="M60 60 L${60 + r * Math.cos(a)} ${60 + r * Math.sin(a)} A${r} ${r} 0 0 1 ${60 + r * Math.cos(b)} ${60 + r * Math.sin(b)}Z" fill="var(--card-2)"/>`; }).join('')}<circle cx="60" cy="60" r="7" fill="var(--primary)"/></svg>
        <h3>Здесь будет карта твоего бизнеса</h3>
        <p>Пройди экспресс-тест: покажу 7 зон в цветах светофора, главное узкое место и план на месяц.</p>
        <button class="btn" data-bot="test">Пройти тест за 3 минуты</button>
        <button class="linkish" data-bot="result">Уже проходил тесты в боте? Подтянуть результаты</button></div>`;
  }

  function renderResult() {
    const mags = ['rychag', 'cena', 'rol'];
    const md = mags.filter((k) => D[k]).length;
    if (!D.test && !md) return `${protoBar()}<h1 class="h1">Мой результат</h1><div style="margin-top:14px">${emptyResult()}</div>`;
    const T = D.test;
    let top = '';
    if (T) {
      const mz = mainOf(T);
      const isZone = !!ZONE[T.main];
      const zl = C.zones.map((z) => { const s = T.zones[z.key] || 'n'; return `<button class="zone" data-zone="${z.key}"><span class="zdot" style="background:${COLOR[s]}"></span><span class="zn">${esc(z.name)}</span><span class="chip ${ST[s][0]}">${ST[s][1]}</span><span class="go">›</span></button>`; }).join('');
      const head = mz.headline || mz.title;
      const text = T.main === 'team' && T.role ? `${mz.text} Сейчас не хватает людей ${T.role}.` : mz.text;
      top = `<div class="card" style="margin-top:14px"><div class="score">${ring(T.total)}<div><div class="small muted">Экспресс-тест «Рост в кайф»</div><div style="font-weight:800;font-size:17px;margin-top:4px;line-height:1.25">${esc(T.level)}</div></div></div>
          ${T.phrase ? `<p class="small" style="margin-top:10px">${esc(T.phrase)}</p>` : ''}
          ${wheel(T.zones, isZone ? T.main : '')}
          <div class="legend"><span><i style="background:var(--green)"></i>норма</span><span><i style="background:var(--yellow)"></i>риски</span><span><i style="background:var(--red)"></i>тормозит</span></div>
          <div class="zones">${zl}</div>
          <div class="btn-row"><button class="btn line" data-bot="test">Пройти тест заново</button></div></div>
        <div class="card main-zone"><div class="label">${T.main === 'system' ? 'Следующий шаг' : 'Главное узкое место'}</div><h3>${esc(head.charAt(0).toUpperCase() + head.slice(1))}</h3><p>${esc(text)}</p>
          <div class="week"><b>✅ Что сделать на этой неделе</b><p style="margin-top:6px">${esc(mz.week)}</p></div></div>
        ${T.plan.length ? `<div class="section-title">План на месяц</div>
        <div class="card plan" id="plan"><div class="picture-head"><h3>🗓 4 недели: ${esc(mz.plan)}</h3></div>
          <div class="plan-progress"><i style="width:0"></i></div>
          <div style="margin-top:6px">${T.plan.map((p, i) => `<button class="week-row" data-week="${i}"><span class="check"></span><span><span class="wk">Неделя ${i + 1}</span><span class="wt" style="display:block">${esc(p)}</span></span></button>`).join('')}</div>
          <p class="small muted" style="margin-top:8px">Отмечай сделанное: галочки сохранятся, даже если откроешь приложение с другого устройства.</p></div>` : ''}`;
    } else {
      top = `<div class="card next" style="margin-top:14px"><div class="label">Экспресс-тест</div><h3>Карта 7 зон ещё не собрана</h3>
        <p>15 коротких вопросов: покажу, какая зона бизнеса сильнее всего тормозит рост, и дам план на месяц.</p>
        <div class="btn-row"><button class="btn" data-bot="test">Пройти тест <span class="arr">→</span></button></div></div>`;
    }
    return `${protoBar()}
      <h1 class="h1">Мой результат</h1>
      ${top}
      <div class="section-title">Картина складывается · ${md} из 3</div>
      ${mags.map(magnetBlock).join('')}
      <div class="section-title">Дальше</div>
      <div class="card diag-card"><div class="label">Разбор с Егором</div><h3>Соберём это в план</h3>
        <p>На диагностике разбираем твои цифры, находим одно главное ограничение и 1-3 решения с эффектом и сроком.</p>
        <button class="btn light" data-act="diag-info">Подробнее о диагностике</button></div>
      <button class="linkish" style="margin-top:14px" data-bot="result">Не видишь свежий результат? Обновить из бота</button>`;
  }

  function renderEgor() {
    const A = C.about;
    return `${protoBar()}
      <div class="stage" role="img" aria-label="Егор Уватенко выступает на конференции" style="background-image:url(img/egor-stage.jpg)"><div class="stage-cap"><b>Егор Уватенко</b><span>предприниматель и маркетолог</span></div></div>
      <div class="card"><div class="prose">${A.text.map((p) => `<p>${esc(p)}</p>`).join('')}</div>
        <p style="margin-top:12px;font-weight:700">Мне близка идея роста в кайф:</p>
        <div class="rk"><div><b>Рост</b>${esc(A.rost)}</div><div><b>Кайф</b>${esc(A.kaif)}</div></div></div>
      <div class="section-title">Где я пишу</div>
      <div class="card"><button class="row-link" data-url="${C.links.channel}"><span class="ico">${I.tgm}</span><span><span class="t">Telegram-канал</span><span class="s" style="display:block">Опыт, решения и эксперименты в бизнесе и AI</span></span><span class="go">›</span></button></div>
      <div class="card"><button class="row-link" data-url="${C.links.youtube}"><span class="ico">${I.yt}</span><span><span class="t">YouTube</span><span class="s" style="display:block">Разборы и видео</span></span><span class="go">›</span></button></div>
      <div class="card"><button class="row-link" data-url="${C.links.instagram}"><span class="ico">${I.ig}</span><span><span class="t">Instagram</span><span class="s" style="display:block">@uvatenko</span></span><span class="go">›</span></button></div>
      <div class="section-title">Работать вместе</div>
      <div class="card"><button class="row-link" data-act="diag-info"><span class="ico">${I.diag}</span><span><span class="t">Диагностика бизнеса</span><span class="s" style="display:block">90 минут со мной, одно главное ограничение</span></span><span class="go">›</span></button></div>
      <div class="card"><div class="row-link"><span class="ico">${I.team}</span><span><span class="t">Команда <span class="wordmark">WEBOLUTION</span></span><span class="s" style="display:block">маркетинг и поток заявок под ключ</span></span></div>
        <p style="margin-top:12px;font-size:15px">${esc(C.team.text)}</p>
        <div class="stats">${C.team.stats.map(([a, b]) => `<div class="stat num"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join('')}</div>
        <div class="btn-row"><button class="btn ghost" data-act="team">Оставить заявку команде</button></div></div>
      <div class="card"><button class="row-link" data-bot="ask" data-label="Задать вопрос"><span class="ico">${I.chat}</span><span><span class="t">Задать вопрос Егору</span><span class="s" style="display:block">Отвечу лично в чате</span></span><span class="go">›</span></button></div>`;
  }

  /* ---------- шторки ---------- */
  let sheetOpen = false;
  function openSheet(html) {
    $('#sheet-body').innerHTML = html;
    $('#sheet').scrollTop = 0;
    $('#sheet-wrap').classList.add('on');
    sheetOpen = true;
    haptic();
    if (ver('6.1')) { try { tg.BackButton.show(); } catch (e) { /* */ } }
    bind($('#sheet-body'));
  }
  function closeSheet() {
    $('#sheet-wrap').classList.remove('on');
    sheetOpen = false;
    if (ver('6.1')) { try { tg.BackButton.hide(); } catch (e) { /* */ } }
  }
  if (tg && tg.BackButton && tg.BackButton.onClick) { try { tg.BackButton.onClick(() => { if (sheetOpen) closeSheet(); }); } catch (e) { /* */ } }

  function diagSheet() {
    const G = C.diag;
    openSheet(`<h2>${esc(G.title)}</h2>
      <div class="card"><div class="fact-list">${G.facts.map(([e, b, p]) => `<div class="fl-item"><span class="e">${e}</span><div><b>${esc(b)}</b><p>${esc(p)}</p></div></div>`).join('')}</div></div>
      <div class="card"><b>📄 Что останется у тебя</b><p class="small muted" style="margin-top:4px">Через 2 дня пришлю документ:</p>
        <ul class="ticks">${G.doc.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <p class="small muted" style="margin-top:8px">Через месяц созвонимся минут на 20: что получилось, что мешает.</p></div>
      <div class="price">💰<span><b>Диагностика платная.</b> Стоимость зависит от задачи и масштаба бизнеса, назову её лично до встречи, без обязательств.</span></div>
      <div class="section-title">Частые вопросы</div>
      <div class="card" style="padding-top:4px;padding-bottom:4px">${G.faq.map(([q, a]) => `<div class="faq"><button class="faq-q" data-faq>${esc(q)}<span class="pl">+</span></button><div class="faq-a"><div><p>${esc(a)}</p></div></div></div>`).join('')}</div>
      <div class="btn-row" style="margin-top:16px"><button class="btn" data-act="diag">Записаться на диагностику</button></div>`);
  }

  function zoneSheet(key) {
    const z = ZONE[key], s = (D.test && D.test.zones[key]) || 'n', main = D.test && D.test.main === key;
    const tips = {
      g: 'Здесь всё в порядке. Не трать на эту зону силы сейчас: рост в другом месте.',
      y: 'Есть риски. Это не пожар, но стоит держать в поле зрения и вернуться после главной зоны.',
      r: 'Эта зона сейчас тормозит рост. Начни с неё: так быстрее всего появятся деньги или время.',
      n: 'Не хватило данных. Часто «не знаю» и есть первое ограничение.',
    }[s];
    const link = { sales: 'rychag', mkt: 'rychag', econ: 'cena', prod: 'cena', team: 'rol', mgmt: 'rol', owner: 'rol' }[key];
    openSheet(`<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px"><span class="zdot" style="width:14px;height:14px;border-radius:50%;background:${COLOR[s]}"></span><h2 style="margin:0">${esc(z.name)}</h2><span class="chip ${ST[s][0]}">${ST[s][1]}</span></div>
      <div class="card"><p class="small muted">Что проверяет зона</p><p style="margin-top:4px">${esc(z.about)}</p></div>
      <div class="card"><p class="small muted">Что это значит для тебя</p><p style="margin-top:4px">${esc(tips)}</p>
        ${main ? `<div class="week" style="margin-top:12px;background:var(--primary-soft);border-radius:12px;padding:12px"><b>✅ На этой неделе</b><p style="margin-top:6px">${esc(mainOf(D.test).week)}</p></div>` : ''}</div>
      ${!D[link] ? `<div class="card"><p class="small muted">Копнуть глубже</p><p style="margin-top:4px"><b>${esc(TEST[link].title)}</b>: ${esc(TEST[link].promise.toLowerCase())}.</p>
        <div class="btn-row"><button class="btn" data-bot="${link}">Посчитать ${esc(TEST[link].acc)}</button></div></div>` : ''}`);
  }

  /* ---------- события ---------- */
  function bind(root) {
    $$('[data-tab]', root).forEach((el) => el.addEventListener('click', () => go(el.dataset.tab)));
    $$('[data-bot]', root).forEach((el) => el.addEventListener('click', (e) => { e.stopPropagation(); goBot(el.dataset.bot); }));
    $$('[data-url]', root).forEach((el) => el.addEventListener('click', () => openUrl(el.dataset.url)));
    $$('[data-demo]', root).forEach((el) => el.addEventListener('click', () => { demoKey = el.dataset.demo; D = model(window.DEMO[demoKey]); haptic(); render(); }));
    $$('[data-act]', root).forEach((el) => el.addEventListener('click', () => {
      const a = el.dataset.act;
      if (a === 'diag') { closeSheet(); signupDiag(); }
      if (a === 'diag-info') diagSheet();
      if (a === 'team') signupTeam();
      if (a === 'pick') pickTest();
      if (a === 'reload') { haptic(); loadState = 'loading'; render(); loadProfile(); }
    }));
    $$('[data-toggle-test]', root).forEach((el) => el.addEventListener('click', () => { haptic(); el.closest('.test').classList.toggle('open'); }));
    $$('[data-open-test]', root).forEach((el) => el.addEventListener('click', () => { const k = el.dataset.openTest; if (D[k]) gotoResult(k); else openTest(k); }));
    $$('[data-goto-result]', root).forEach((el) => el.addEventListener('click', () => gotoResult(el.dataset.gotoResult)));
    $$('[data-zone]', root).forEach((el) => el.addEventListener('click', () => zoneSheet(el.dataset.zone)));
    $$('[data-faq]', root).forEach((el) => el.addEventListener('click', () => { haptic(); el.parentElement.classList.toggle('open'); }));
    $$('[data-week]', root).forEach((el) => el.addEventListener('click', () => {
      el.classList.toggle('done'); setPlanDone(+el.dataset.week, el.classList.contains('done'));
      if (el.classList.contains('done')) hapticOk(); else haptic();
      planProgress();
    }));
  }

  function planProgress() {
    const rows = $$('.week-row'); if (!rows.length) return;
    const n = rows.filter((r) => r.classList.contains('done')).length;
    const bar = $('.plan-progress i'); if (bar) bar.style.width = (n / rows.length * 100) + '%';
  }

  function openTest(k) {
    go('tests');
    requestAnimationFrame(() => {
      const el = $('#t-' + k); if (!el) return;
      el.classList.add('open', 'pulse'); setTimeout(() => el.classList.remove('pulse'), 2500);
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }
  function gotoResult(k) {
    go('result');
    requestAnimationFrame(() => { const el = k === 'test' ? $('.score') : $('#m-' + k); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  }
  function pickTest() {
    const k = nextKey(D);
    if (k === 'diag') { popup({ title: 'Все тесты пройдены 👏', message: 'Картина по всем зонам готова. Следующий шаг: разобрать её вместе с Егором на диагностике.' }); return; }
    openTest(k);
  }

  function go(t) {
    if (t === tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    tab = t; haptic(); render(); window.scrollTo(0, 0); track('tab_' + t, true);
  }

  async function render() {
    const html = { home: renderHome, tests: renderTests, result: renderResult, egor: renderEgor }[tab]();
    const scr = $('#screen'); scr.innerHTML = `<div class="screen on">${html}</div>`;
    $$('.tab').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    bind(scr);
    if (tab === 'result' && D.test) {
      const v = await getPlanDone();
      $$('.week-row').forEach((r) => { if (v[planKey(+r.dataset.week)] === '1') r.classList.add('done'); });
      planProgress();
    }
  }

  /* ---------- старт ---------- */
  $('#tabbar').innerHTML = [['home', 'Главная'], ['tests', 'Тесты'], ['result', 'Результат'], ['egor', 'Егор']]
    .map(([k, t]) => `<button class="tab" data-t="${k}">${I[k]}<span>${t}</span></button>`).join('');
  $$('.tab').forEach((b) => b.addEventListener('click', () => go(b.dataset.t)));
  $('#sheet-wrap .backdrop').addEventListener('click', closeSheet);
  $('#sheet-x').addEventListener('click', closeSheet);
  render();
  loadProfile(); // событие open уходит вместе с запросом результатов
})();
