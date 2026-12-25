-- ============================================================
-- 排行榜 + GitHub 登录兼容（增量迁移，可重复执行）
-- 项目：zkkqdeqylpkkjdajzsms
-- 用法：Supabase 控制台 → SQL Editor → 粘贴全部 → Run
-- 注意：不要重跑 schema.sql（里面有 drop table game_records）
-- ============================================================

-- ---------- 1. 注册触发器：兼容 GitHub 元数据 ----------
-- GitHub 用户没有 email 时 split_part(email,'@',1) 为 null，
-- 且 GitHub 的昵称在 user_name / preferred_username / full_name / name 里。
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  uname text;
begin
  uname := coalesce(
    nullif(btrim(meta->>'display_name'), ''),
    nullif(btrim(meta->>'user_name'), ''),
    nullif(btrim(meta->>'preferred_username'), ''),
    nullif(btrim(meta->>'full_name'), ''),
    nullif(btrim(meta->>'name'), ''),
    nullif(btrim(meta->>'username'), ''),
    nullif(btrim(split_part(coalesce(new.email, ''), '@', 1)), '')
  );
  uname := left(regexp_replace(coalesce(uname, '玩家'), '[[:cntrl:]]', '', 'g'), 40);
  if uname is null or uname = '' then
    uname := '玩家';
  end if;

  insert into public.profiles (id, display_name)
  values (new.id, uname)
  on conflict (id) do nothing;
  return new;
end;
$$;

-- 触发器只允许由 auth.users 的插入事件触发，不对外开放 RPC 调用
revoke all on function public.handle_new_user() from public;
revoke all on function public.handle_new_user() from anon, authenticated;

-- ---------- 2. 回填：已有 GitHub 用户用 GitHub 昵称 ----------
update public.profiles p
set display_name = left(regexp_replace(coalesce(
      nullif(btrim(u.raw_user_meta_data->>'display_name'), ''),
      nullif(btrim(u.raw_user_meta_data->>'user_name'), ''),
      nullif(btrim(u.raw_user_meta_data->>'preferred_username'), ''),
      nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
      nullif(btrim(u.raw_user_meta_data->>'name'), ''),
      nullif(btrim(p.display_name), ''),
      nullif(btrim(split_part(coalesce(u.email, ''), '@', 1)), ''),
      '玩家'
    ), '[[:cntrl:]]', '', 'g'), 40)
from auth.users u
where u.id = p.id
  and coalesce(u.raw_app_meta_data->>'provider', '') = 'github';

-- 补建缺失的 profile（例如早期触发器失败或 GitHub 用户无邮箱）
insert into public.profiles (id, display_name)
select u.id, left(regexp_replace(coalesce(
      nullif(btrim(u.raw_user_meta_data->>'display_name'), ''),
      nullif(btrim(u.raw_user_meta_data->>'user_name'), ''),
      nullif(btrim(u.raw_user_meta_data->>'preferred_username'), ''),
      nullif(btrim(u.raw_user_meta_data->>'full_name'), ''),
      nullif(btrim(u.raw_user_meta_data->>'name'), ''),
      nullif(btrim(u.raw_user_meta_data->>'username'), ''),
      nullif(btrim(split_part(coalesce(u.email, ''), '@', 1)), ''),
      '玩家'
    ), '[[:cntrl:]]', '', 'g'), 40)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- ---------- 3. 排行榜查询辅助索引 ----------
create index if not exists idx_game_records_leaderboard
  on public.game_records (game, mode, difficulty, score desc, survived_seconds desc);

-- ---------- 4. 公开排行榜 RPC（只暴露安全字段） ----------
-- 返回：名次、显示名、游戏/模式/难度、分数、波次、击杀、存活秒数、更新时间、是否本人
-- 不返回：email、user_id、记录 id、profile id 等任何敏感字段
-- 排序：endless 按存活秒数降序（再看分数），其余按分数降序（再看存活秒数）；
--       再按击杀降序、更新时间升序、记录 id 升序保证名次稳定。
-- 注意：profiles / game_records 的 RLS 保持不变，公开读取只能走本函数。
drop function if exists public.get_leaderboard(text, text, text, integer);
create function public.get_leaderboard(
  p_game text,
  p_mode text,
  p_difficulty text,
  p_limit integer default 50
)
returns table (
  rank_no bigint,
  display_name text,
  game text,
  mode text,
  difficulty text,
  score integer,
  wave integer,
  kills integer,
  survived_seconds integer,
  updated_at timestamptz,
  is_me boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  with base as (
    select
      r.id,
      left(regexp_replace(coalesce(nullif(btrim(p.display_name), ''), '玩家'), '[[:cntrl:]]', '', 'g'), 40) as display_name,
      r.game,
      r.mode,
      r.difficulty,
      r.score,
      r.wave,
      r.kills,
      r.survived_seconds,
      r.updated_at,
      coalesce(r.user_id = auth.uid(), false) as is_me,
      case when p_mode = 'endless' then r.survived_seconds else r.score end as k1,
      case when p_mode = 'endless' then r.score else r.survived_seconds end as k2
    from public.game_records r
    join public.profiles p on p.id = r.user_id
    where r.game = p_game
      and r.mode = p_mode
      and r.difficulty = p_difficulty
  ),
  ranked as (
    select
      row_number() over (order by k1 desc, k2 desc, kills desc, updated_at asc, id asc) as rank_no,
      display_name, game, mode, difficulty, score, wave, kills, survived_seconds, updated_at, is_me
    from base
  )
  select rank_no, display_name, game, mode, difficulty, score, wave, kills, survived_seconds, updated_at, is_me
  from ranked
  order by rank_no
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
$$;

-- 只允许 anon / authenticated 调用，不允许覆盖或删除函数
revoke all on function public.get_leaderboard(text, text, text, integer) from public;
revoke all on function public.get_leaderboard(text, text, text, integer) from anon, authenticated;
grant execute on function public.get_leaderboard(text, text, text, integer) to anon, authenticated;

-- 让 PostgREST 立即发现新函数
notify pgrst, 'reload schema';
