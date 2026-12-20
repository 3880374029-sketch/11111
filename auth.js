// ============================================================
//  Auth —— Supabase 认证与成绩同步
//  依赖：先加载 CDN 的 @supabase/supabase-js，再加载 config.js，最后本文件
//  未配置 Supabase 时全部函数安全降级（返回 null），游戏仍可离线玩
// ============================================================

const Auth = (function () {

  let _client = null;

  // 惰性创建客户端，避免 SDK 未加载时报错
  function getClient() {
    if (_client) return _client;
    if (!window.SUPABASE_ENABLED) return null;
    if (!window.supabase || !window.supabase.createClient) return null;
    _client = window.supabase.createClient(
      window.SUPABASE_URL,
      window.SUPABASE_ANON_KEY,
      // PKCE：GitHub 回调回来的是 ?code=...，由 SDK 在本页用本地保存的 verifier 换取会话
      { auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } }
    );
    return _client;
  }

  function isReady() {
    return !!getClient();
  }

  // ---------- 会话 ----------
  async function getSession() {
    const c = getClient();
    if (!c) return null;
    const { data } = await c.auth.getSession();
    return data && data.session ? data.session : null;
  }

  async function getUser() {
    const s = await getSession();
    return s && s.user ? s.user : null;
  }

  // 监听登录态变化（登录/登出/令牌刷新都会触发）
  function onAuthStateChange(cb) {
    const c = getClient();
    if (!c) return () => {};
    const { data } = c.auth.onAuthStateChange((_e, session) => {
      cb(session ? session.user : null);
    });
    return data && data.subscription ? () => data.subscription.unsubscribe() : () => {};
  }

  // ---------- 用户展示信息（兼容邮箱用户与 GitHub 用户） ----------
  function metaOf(user) {
    return (user && user.user_metadata) || {};
  }

  // 显示名优先级：GitHub 登录名 → GitHub 全名 → 注册用户名 → 邮箱前缀
  function getDisplayName(user) {
    if (!user) return "玩家";
    const m = metaOf(user);
    const raw = m.user_name || m.preferred_username || m.full_name || m.name ||
      m.display_name || m.username || (user.email ? String(user.email).split("@")[0] : "") || "玩家";
    return String(raw).slice(0, 40);
  }

  // 头像地址：只接受 http(s) 链接，其他一律忽略
  function getAvatarUrl(user) {
    const m = metaOf(user);
    const raw = m.avatar_url || m.picture || "";
    if (typeof raw !== "string") return "";
    return /^https?:\/\//i.test(raw) ? raw : "";
  }

  // 是否通过 GitHub 登录
  function isGithubUser(user) {
    if (!user) return false;
    const m = metaOf(user);
    const provider = (user.app_metadata && user.app_metadata.provider) || "";
    return provider === "github" || !!m.user_name || !!m.preferred_username;
  }

  // ---------- 注册 ----------
  // 注意：若 Supabase 开启邮箱验证，注册后 session 为 null，需要用户先去邮箱确认
  async function signUp(email, password, username) {
    const c = getClient();
    if (!c) return { user: null, error: new Error("未配置 Supabase"), needConfirm: false };

    const name = (username || "").trim();
    const { data, error } = await c.auth.signUp({
      email,
      password,
      options: { data: { username: name, display_name: name } }
    });
    if (error) return { user: null, error, needConfirm: false };

    const user = data && data.user ? data.user : null;
    const needConfirm = !!(user && !data.session);   // 需要邮箱确认

    // 已登录则把用户名写入 profiles（schema.sql 的触发器已建默认行，这里覆盖）
    if (user && data.session && name) {
      await c.from("profiles")
        .update({ display_name: name })
        .eq("id", user.id);
    }
    return { user, error: null, needConfirm };
  }

  // ---------- 登录 ----------
  async function signIn(email, password) {
    const c = getClient();
    if (!c) return { user: null, error: new Error("未配置 Supabase") };
    const { data, error } = await c.auth.signInWithPassword({ email, password });
    if (error) return { user: null, error };
    return { user: data && data.user ? data.user : null, error: null };
  }

  // ---------- GitHub 登录（OAuth 授权码流程，由 Supabase 托管回调） ----------
  // 成功后 GitHub → Supabase /auth/v1/callback → 本站 login.html#access_token=...
  // 回到 login.html 时 supabase-js 会自动从 URL 里识别会话。
  async function signInWithGithub() {
    const c = getClient();
    if (!c) return { data: null, error: new Error("未配置 Supabase") };
    try {
      const { data, error } = await c.auth.signInWithOAuth({
        provider: "github",
        options: {
          redirectTo: location.origin + "/login.html",
          scopes: "read:user user:email"
        }
      });
      if (error) return { data: null, error };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: err instanceof Error ? err : new Error(String(err)) };
    }
  }

  // ---------- 登出 ----------
  async function signOut() {
    const c = getClient();
    if (!c) return;
    await c.auth.signOut();
  }

  // ---------- 成绩同步 ----------
  // 各模式的主指标：无尽看存活时长，其余看分数
  function primaryValue(mode, r) {
    if (mode === "endless") return r.survived_seconds || 0;
    return r.score || 0;
  }

  // 保存成绩：仅在优于历史记录时写入
  async function saveRecord(game, mode, difficulty, stats) {
    const c = getClient();
    if (!c) return null;
    const user = await getUser();
    if (!user) return null;

    const { data: existing } = await c
      .from("game_records")
      .select("*")
      .eq("user_id", user.id)
      .eq("game", game)
      .eq("mode", mode)
      .eq("difficulty", difficulty)
      .maybeSingle();

    // 不如历史成绩则跳过
    if (existing && primaryValue(mode, stats) <= primaryValue(mode, existing)) {
      return existing;
    }

    const payload = {
      user_id: user.id,
      game, mode, difficulty,
      score: Math.max(stats.score || 0, existing ? existing.score || 0 : 0),
      wave: Math.max(stats.wave || 0, existing ? existing.wave || 0 : 0),
      kills: Math.max(stats.kills || 0, existing ? existing.kills || 0 : 0),
      survived_seconds: Math.max(
        stats.survived_seconds || 0,
        existing ? existing.survived_seconds || 0 : 0
      ),
      updated_at: new Date().toISOString()
    };

    const { data, error } = await c
      .from("game_records")
      .upsert(payload, { onConflict: "user_id,game,mode,difficulty" })
      .select()
      .single();

    return error ? null : data;
  }

  // 读取某游戏的全部成绩
  async function getRecords(game) {
    const c = getClient();
    if (!c) return [];
    const user = await getUser();
    if (!user) return [];
    const { data, error } = await c
      .from("game_records")
      .select("*")
      .eq("user_id", user.id)
      .eq("game", game);
    return error ? [] : (data || []);
  }

  // ---------- 公开排行榜 ----------
  // 调用数据库 RPC get_leaderboard：只返回显示名与成绩，不暴露邮箱 / user_id。
  // 未登录也可以查看；已登录时返回的 is_me 标出当前用户。
  // 返回 { data: 数组, error: Error|null }，页面据此区分「加载失败」与「暂无成绩」。
  async function getLeaderboard(opts) {
    const o = opts || {};
    const c = getClient();
    if (!c) return { data: [], error: new Error("未配置 Supabase") };
    if (!o.game || !o.mode || !o.difficulty) {
      return { data: [], error: new Error("缺少排行榜查询参数") };
    }
    try {
      const { data, error } = await c.rpc("get_leaderboard", {
        p_game: String(o.game),
        p_mode: String(o.mode),
        p_difficulty: String(o.difficulty),
        p_limit: Math.min(Math.max(parseInt(o.limit, 10) || 50, 1), 100)
      });
      if (error) return { data: [], error };
      return { data: Array.isArray(data) ? data : [], error: null };
    } catch (err) {
      return { data: [], error: err instanceof Error ? err : new Error(String(err)) };
    }
  }

  return {
    isReady, getSession, getUser, onAuthStateChange,
    getDisplayName, getAvatarUrl, isGithubUser,
    signUp, signIn, signInWithGithub, signOut,
    saveRecord, getRecords, getLeaderboard
  };
})();

// 同时挂到 window 上，供内联脚本 / 模块脚本通过 window.Auth 访问
window.Auth = Auth;
