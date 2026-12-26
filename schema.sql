-- ============================================================
-- Supabase 云存档 schema（一键执行）
-- 项目：zkkqdeqylpkkjdajzsms
-- 用法：Supabase 控制台 → SQL Editor → New query → 粘贴全部 → Run
--       或在 psql 中执行
-- 作用：创建 profiles + game_records 表、RLS、注册触发器
--       修复当前 100% 静默失效的云同步（表缺失导致 PGRST205）
-- ============================================================

-- ---------- 1. 用户资料表 ----------
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text,
  created_at    timestamptz not null default now()
);

-- 允许登录用户读写自己的 profile
alter table public.profiles enable row level security;

drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert" on public.profiles;
create policy "profiles_insert" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- ---------- 2. 游戏记录表 ----------
-- 列名与 auth.js 的 saveRecord/getRecords 严格一致：
--   game / mode / difficulty / score / wave / kills / survived_seconds / updated_at
-- 旧表（若已按旧版 schema 建过）先 drop 再重建，避免列冲突
drop table if exists public.game_records cascade;
create table public.game_records (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles (id) on delete cascade,
  game              text not null,
  mode              text not null,
  difficulty        text not null default 'normal',
  score             integer not null default 0,
  wave              integer not null default 0,
  kills             integer not null default 0,
  survived_seconds  integer not null default 0,
  updated_at        timestamptz not null default now(),
  unique (user_id, game, mode, difficulty)
);

create index if not exists idx_game_records_user on public.game_records (user_id, game, mode, difficulty);

alter table public.game_records enable row level security;

drop policy if exists "records_select" on public.game_records;
create policy "records_select" on public.game_records
  for select using (auth.uid() = user_id);

drop policy if exists "records_insert" on public.game_records;
create policy "records_insert" on public.game_records
  for insert with check (auth.uid() = user_id);

drop policy if exists "records_update" on public.game_records;
create policy "records_update" on public.game_records
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "records_delete" on public.game_records;
create policy "records_delete" on public.game_records
  for delete using (auth.uid() = user_id);

-- ---------- 3. 注册触发器：新用户自动建 profile ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email,'@',1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- 4. 回填已有用户（防止已有 auth.users 但无 profile） ----------
insert into public.profiles (id, display_name)
select id, coalesce(raw_user_meta_data->>'display_name', split_part(email,'@',1))
from auth.users
where id not in (select id from public.profiles)
on conflict (id) do nothing;

-- ---------- 5. 验证 ----------
-- \dt public.profiles
-- \dt public.game_records
-- select count(*) from public.profiles;

-- ============================================================
--  古惑仔玩法进度（金币 / 小结巴兑换 / 角色）· 云存档（安全版）
--  安全设计：
--    · 主键绑定 auth.users，仅登录用户可写自己的存档
--    · RLS 按 auth.uid() 行级隔离，改 localStorage / 盗用 anon key
--      都无法读写他人存档
--    · CHECK 约束钳制金币范围与角色白名单，脏数据落不了库
--    · 未登录的游戏走 localStorage，不触库
-- ============================================================
drop table if exists public.ghz_progress;

create table public.ghz_progress (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  coins      integer not null default 0 check (coins >= 0 and coins <= 999999),
  has_ba     boolean not null default false,
  char_id    text not null default 'zero'
             check (char_id in ('zero','nine','trump','pro','chen','shan')),
  updated_at timestamptz not null default now()
);

alter table public.ghz_progress enable row level security;

create policy "ghz_progress_select_own" on public.ghz_progress
  for select using (auth.uid() = user_id);

create policy "ghz_progress_insert_own" on public.ghz_progress
  for insert with check (auth.uid() = user_id);

create policy "ghz_progress_update_own" on public.ghz_progress
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "ghz_progress_delete_own" on public.ghz_progress
  for delete using (auth.uid() = user_id);

create index if not exists idx_ghz_progress_updated on public.ghz_progress (updated_at desc);
