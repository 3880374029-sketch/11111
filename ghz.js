// ============================================================
//  GHZ —— 古惑仔玩法数据层（金币 / 小结巴 / 角色 / 云存档）
//  survivor.html 与 shop.html 共用；不含任何游戏渲染逻辑
//
//  安全设计：
//  · 云存档仅在「已登录」时同步：JWT 取自 Supabase 会话，仅发送到官方端点
//  · 服务端 RLS 按 auth.uid() 隔离（见 schema.sql），改 localStorage 不能改云端他人存档
//  · 云端回载全部字段白名单校验 + 数值钳制，异常数据一律丢弃
//  · 未登录 / 无网络 / 请求失败：静默降级 localStorage，游戏照常
// ============================================================
window.GHZ = (function () {
  'use strict';

  // ---------- 常量与经济 ----------
  const PRICE = 800;                    // 小结巴兑换价
  const ECON = {                        // 打怪金币（获取难度）
    KILL: 3,        // 普通怪
    ELITE_BONUS: 4, // 精英加成
    THUG_BONUS: 2,  // 乌鸦帮打手加成
    TANK_BONUS: 4,  // 坦克加成
    BOSS: 60        // BOSS 乌鸦
  };
  const CHAR_IDS = ['zero', 'nine', 'trump', 'pro', 'chen', 'shan'];
  const SAVE_KEY = 'ghz_survivor_save';
  const COIN_MAX = 999999;

  // Supabase 配置（config.js 已加载则用之）
  const CLOUD_URL = (window.SUPABASE_URL && !window.SUPABASE_URL.includes('YOUR-PROJECT'))
    ? window.SUPABASE_URL : 'https://zkkqdeqylpkkjdajzsms.supabase.co';
  const CLOUD_KEY = (window.SUPABASE_ANON_KEY && !window.SUPABASE_ANON_KEY.includes('YOUR-ANON-KEY'))
    ? window.SUPABASE_ANON_KEY : 'sb_publishable_Ev7jUpBHaXoPCxeEzGcSpw_vk6Jfx42';
  const SESSION_PREFIX = 'sb-zkkqdeqylpkkjdajzsms-auth-token';

  // ---------- 本地存档 ----------
  function _sanitize(raw) {
    const out = { coins: 0, hasBa: false, char: 'zero' };
    if (raw && typeof raw === 'object') {
      const c = Math.floor(Number(raw.coins));
      if (Number.isFinite(c)) out.coins = Math.max(0, Math.min(COIN_MAX, c));
      out.hasBa = raw.hasBa === true;
      if (CHAR_IDS.indexOf(raw.char) >= 0) out.char = raw.char;
    }
    return out;
  }
  let _raw = {};
  try { _raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') || {}; } catch (e) { _raw = {}; }
  const save = _sanitize(_raw);

  let _cloudTimer = 0;
  let _onChange = null;

  function persist() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
    clearTimeout(_cloudTimer);
    _cloudTimer = setTimeout(function () { cloudSave(); }, 400);
    if (typeof _onChange === 'function') { try { _onChange(save); } catch (e) {} }
  }

  function addCoins(n) {
    const v = Math.floor(Number(n));
    if (!Number.isFinite(v)) return;
    save.coins = Math.max(0, Math.min(COIN_MAX, save.coins + v));
    persist();
  }

  // 兑换小结巴：'ok' | 'owned' | 'short'
  function buyBa() {
    if (save.hasBa) return 'owned';
    if (save.coins < PRICE) return 'short';
    save.coins = Math.max(0, save.coins - PRICE);
    save.hasBa = true;
    persist();
    return 'ok';
  }

  function setChar(id) {
    if (CHAR_IDS.indexOf(id) >= 0) { save.char = id; persist(); }
  }

  // ---------- 登录会话（只读 Supabase 官方持久化结构，不注入任何第三方） ----------
  function session() {
    try {
      const s = JSON.parse(localStorage.getItem(SESSION_PREFIX) || 'null');
      if (s && typeof s.access_token === 'string' && /^[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+$/.test(s.access_token)
        && s.user && typeof s.user.id === 'string' && /^[0-9a-f\-]{36}$/i.test(s.user.id)) {
        return s;
      }
    } catch (e) {}
    return null;
  }

  // ---------- 云存档（RLS：auth.uid() = user_id） ----------
  function _headers(token) {
    return {
      apikey: CLOUD_KEY,
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json'
    };
  }
  function cloudSave() {
    const s = session();
    if (!s) return;
    const body = JSON.stringify({
      user_id: s.user.id,
      coins: save.coins,
      has_ba: save.hasBa,
      char_id: save.char,
      updated_at: new Date().toISOString()
    });
    try {
      fetch(CLOUD_URL + '/rest/v1/ghz_progress', {
        method: 'POST',
        headers: Object.assign(_headers(s.access_token), { Prefer: 'resolution=merge-duplicates' }),
        body: body
      }).catch(function () {});
    } catch (e) {}
  }
  function cloudLoad(done) {
    const s = session();
    if (!s) { if (done) done(false); return; }
    try {
      fetch(CLOUD_URL + '/rest/v1/ghz_progress?user_id=eq.' + s.user.id + '&select=coins,has_ba,char_id', {
        headers: _headers(s.access_token)
      })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (rows) {
          const row = rows && rows[0];
          if (row) {
            const remote = _sanitize({ coins: row.coins, hasBa: row.has_ba === true, char: row.char_id });
            // 保守合并：金币取大、小结巴取或、角色以云端为准
            save.coins = Math.max(save.coins, remote.coins);
            save.hasBa = save.hasBa || remote.hasBa;
            if (remote.char !== 'zero' || save.char === 'zero') save.char = remote.char;
            try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {}
            if (typeof _onChange === 'function') { try { _onChange(save); } catch (e) {} }
            if (done) done(true);
          } else if (done) done(false);
        })
        .catch(function () { if (done) done(false); });
    } catch (e) { if (done) done(false); }
  }

  return {
    PRICE: PRICE,
    ECON: ECON,
    CHAR_IDS: CHAR_IDS,
    save: save,
    persist: persist,
    addCoins: addCoins,
    buyBa: buyBa,
    setChar: setChar,
    session: session,
    cloudSave: cloudSave,
    cloudLoad: cloudLoad,
    onChange: function (fn) { _onChange = fn; }
  };
})();
