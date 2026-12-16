-- =========================================================
-- Clicker levelling: XP from clicks, coin drops, shop upgrades, daily super bonuses.
-- Run in Supabase SQL editor after 20261216000000_eggs_profiles.sql.
-- Numbers here must match src/lib/clicker.ts.
--
--   XP per click     = click_power * 2^xp_mult * (5 while the boost is on)
--   Coin drop        = 15% per counted click, 1..5 coins + coin_bonus
--   XP for next level = 10 * level^2
--   Autoclick        = 10 clicks/s for 60 s, once per 24 h
--   Boost x5         = 60 s, once per 24 h
-- =========================================================

create table public.pet_progress (
  pet_id              uuid primary key references public.pets (id) on delete cascade,
  level               integer not null default 1 check (level >= 1),
  xp                  bigint  not null default 0 check (xp >= 0),
  coins               bigint  not null default 0 check (coins >= 0),
  click_power         integer not null default 1 check (click_power between 1 and 100),
  coin_bonus          integer not null default 0 check (coin_bonus between 0 and 50),
  xp_mult             integer not null default 0 check (xp_mult between 0 and 5),
  total_clicks        bigint  not null default 0,
  last_click_at       timestamptz,
  autoclick_used_at   timestamptz,
  autoclick_until     timestamptz,
  auto_credited_until timestamptz,
  boost_used_at       timestamptz,
  boost_until         timestamptz,
  updated_at          timestamptz not null default now()
);

alter table public.pet_progress enable row level security;
create policy "Progress is public" on public.pet_progress for select using (true);
-- No write policies: rows change only through the functions below.
revoke insert, update, delete on public.pet_progress from anon, authenticated;

-- ---------- internal: checks + locked row ----------
create or replace function public.pet_progress_lock(p_pet_id uuid)
returns public.pet_progress
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pet public.pets;
  r public.pet_progress;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  select * into v_pet from public.pets where id = p_pet_id;
  if not found then
    raise exception 'Pet not found' using errcode = 'P0002';
  end if;
  if v_pet.owner_id <> auth.uid() then
    raise exception 'NOT_OWNER' using errcode = '42501';
  end if;
  if v_pet.hatch_at > now() then
    raise exception 'EGG' using errcode = 'P0001';
  end if;

  insert into public.pet_progress (pet_id) values (p_pet_id) on conflict do nothing;
  select * into r from public.pet_progress where pet_id = p_pet_id for update;
  return r;
end;
$$;
revoke execute on function public.pet_progress_lock(uuid) from public, anon, authenticated;

-- ---------- clicks (manual batch + pending autoclicks) ----------
create or replace function public.pet_click(p_pet_id uuid, p_clicks integer)
returns public.pet_progress
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now      timestamptz := now();
  r          public.pet_progress;
  v_manual   integer := 0;
  v_allowed  integer;
  v_auto     integer := 0;
  v_auto_x5  integer := 0;
  v_man_x5   integer := 0;
  v_counted  integer;
  a0 timestamptz; a1 timestamptz; b0 timestamptz; b1 timestamptz;
  i integer;
begin
  r := public.pet_progress_lock(p_pet_id);

  -- Manual clicks: at most 20 per second since the last batch (max 40 per call).
  if coalesce(p_clicks, 0) > 0 then
    v_allowed := least(40, greatest(1, ceil(
      extract(epoch from v_now - coalesce(r.last_click_at, v_now - interval '10 seconds')) * 20
    )))::int;
    v_manual := least(p_clicks, v_allowed);
    r.last_click_at := v_now;
    if r.boost_until is not null and v_now < r.boost_until then
      v_man_x5 := v_manual;
    end if;
  end if;

  -- Autoclicks not yet credited: 10 per second inside the autoclick window.
  if r.autoclick_until is not null then
    a0 := greatest(coalesce(r.auto_credited_until, r.autoclick_until - interval '60 seconds'),
                   r.autoclick_until - interval '60 seconds');
    a1 := least(v_now, r.autoclick_until);
    if a1 > a0 then
      v_auto := floor(extract(epoch from a1 - a0) * 10);
      r.auto_credited_until := a0 + make_interval(secs => v_auto / 10.0);
      -- Part of that time covered by the x5 boost.
      if r.boost_until is not null then
        b0 := greatest(a0, r.boost_until - interval '60 seconds');
        b1 := least(r.auto_credited_until, r.boost_until);
        if b1 > b0 then
          v_auto_x5 := least(v_auto, floor(extract(epoch from b1 - b0) * 10)::int);
        end if;
      end if;
    end if;
  end if;

  -- A boosted click counts as five.
  v_counted := v_manual + v_auto + 4 * (v_man_x5 + v_auto_x5);
  if v_counted = 0 then
    return r;
  end if;

  r.total_clicks := r.total_clicks + v_manual + v_auto;
  r.xp := r.xp + v_counted::bigint * r.click_power * (2 ^ r.xp_mult)::bigint;

  for i in 1..v_counted loop
    if random() < 0.15 then
      r.coins := r.coins + 1 + floor(random() * 5)::int + r.coin_bonus;
    end if;
  end loop;

  while r.xp >= 10::bigint * r.level * r.level loop
    r.xp := r.xp - 10::bigint * r.level * r.level;
    r.level := r.level + 1;
  end loop;

  update public.pet_progress set
    level = r.level, xp = r.xp, coins = r.coins, total_clicks = r.total_clicks,
    last_click_at = r.last_click_at, auto_credited_until = r.auto_credited_until,
    updated_at = v_now
  where pet_id = p_pet_id
  returning * into r;
  return r;
end;
$$;

-- ---------- shop ----------
create or replace function public.pet_buy(p_pet_id uuid, p_item text)
returns public.pet_progress
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.pet_progress;
  v_cost bigint;
begin
  r := public.pet_progress_lock(p_pet_id);

  if p_item = 'click' then
    if r.click_power >= 100 then raise exception 'MAXED' using errcode = 'P0001'; end if;
    v_cost := 20 * r.click_power;
  elsif p_item = 'coin' then
    if r.coin_bonus >= 50 then raise exception 'MAXED' using errcode = 'P0001'; end if;
    v_cost := 30 * (r.coin_bonus + 1);
  elsif p_item = 'xp' then
    if r.xp_mult >= 5 then raise exception 'MAXED' using errcode = 'P0001'; end if;
    v_cost := 150 * (4 ^ r.xp_mult)::bigint;
  else
    raise exception 'Unknown item %', p_item using errcode = '22023';
  end if;

  if r.coins < v_cost then
    raise exception 'NO_COINS' using errcode = 'P0001';
  end if;

  update public.pet_progress set
    coins       = coins - v_cost,
    click_power = click_power + (p_item = 'click')::int,
    coin_bonus  = coin_bonus  + (p_item = 'coin')::int,
    xp_mult     = xp_mult     + (p_item = 'xp')::int,
    updated_at  = now()
  where pet_id = p_pet_id
  returning * into r;
  return r;
end;
$$;

-- ---------- daily super bonuses ----------
create or replace function public.pet_super(p_pet_id uuid, p_kind text)
returns public.pet_progress
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.pet_progress;
  v_now timestamptz := now();
begin
  r := public.pet_progress_lock(p_pet_id);

  if p_kind = 'autoclick' then
    if r.autoclick_used_at > v_now - interval '24 hours' then
      raise exception 'COOLDOWN' using errcode = 'P0001';
    end if;
    update public.pet_progress set
      autoclick_used_at = v_now,
      autoclick_until = v_now + interval '60 seconds',
      auto_credited_until = v_now,
      updated_at = v_now
    where pet_id = p_pet_id
    returning * into r;
  elsif p_kind = 'boost' then
    if r.boost_used_at > v_now - interval '24 hours' then
      raise exception 'COOLDOWN' using errcode = 'P0001';
    end if;
    update public.pet_progress set
      boost_used_at = v_now,
      boost_until = v_now + interval '60 seconds',
      updated_at = v_now
    where pet_id = p_pet_id
    returning * into r;
  else
    raise exception 'Unknown bonus %', p_kind using errcode = '22023';
  end if;
  return r;
end;
$$;

revoke execute on function public.pet_click(uuid, integer) from public, anon;
revoke execute on function public.pet_buy(uuid, text) from public, anon;
revoke execute on function public.pet_super(uuid, text) from public, anon;
grant execute on function public.pet_click(uuid, integer) to authenticated;
grant execute on function public.pet_buy(uuid, text) to authenticated;
grant execute on function public.pet_super(uuid, text) to authenticated;

-- ---------- FEED VIEW: add level ----------
drop view public.pet_feed;
create view public.pet_feed
with (security_invoker = true)
as
select
  p.*,
  pr.username     as owner_username,
  pr.display_name as owner_display_name,
  (select count(*) from public.likes l where l.pet_id = p.id)::int    as likes_count,
  (select count(*) from public.comments c where c.pet_id = p.id)::int as comments_count,
  coalesce(pp.level, 1) as level
from public.pets p
join public.profiles pr on pr.id = p.owner_id
left join public.pet_progress pp on pp.pet_id = p.id;

grant select on public.pet_feed to anon, authenticated;
