-- =========================================================
-- "Маневр" (agility) becomes "Інтелект" (intellect); stats give training skills.
-- Run after 20261219000000_needs_training.sql.
-- Formulas must match src/lib/skills.ts and src/lib/condition.ts.
--
--   hp       : clicks per 1 energy   = 25 + floor(hp / 4)
--   defense  : clicks per 1 fullness = 50 + floor(defense / 2)
--   resist   : tired/hungry/sad thresholds lowered by least(15, floor(resist / 10))
--   attack   : + floor(attack / 50) XP per click            (off while tired)
--   speed    : autoclick rate = 10 + floor(speed / 20) per s (off while tired)
--   intellect: XP x (1 + intellect / 400)                   (off while tired)
--
-- Age limits training (src/lib/evolution.ts levelCap):
--   max level = 5 + 5 * age_in_days for the first 6 days, no limit from day 7.
--   At the limit clicks don't count until the pet is a day older.
-- =========================================================

alter table public.pets rename column agility to intellect;
alter table public.pets rename constraint pets_agility_check to pets_intellect_check;

-- ---------- new pets ----------
create or replace function public.pets_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  new.hatch_at := now() + interval '1 day';
  new.stats_updated_at := new.hatch_at;
  new.fullness := 80; new.mood := 80; new.energy := 80;
  new.age := 0;
  new.hp        := 10 + floor(random() * 91);
  new.defense   := 10 + floor(random() * 91);
  new.resist    := 10 + floor(random() * 91);
  new.attack    := 10 + floor(random() * 91);
  new.speed     := 10 + floor(random() * 91);
  new.intellect := 10 + floor(random() * 91);
  return new;
end;
$$;

-- ---------- spend points ----------
create or replace function public.pet_spend_points(p_pet_id uuid, p_alloc jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r       public.pet_progress;
  v_pet   public.pets;
  a       jsonb := coalesce(p_alloc, '{}'::jsonb);
  k       text;
  v       integer;
  v_total integer := 0;
begin
  r := public.pet_progress_lock(p_pet_id);

  if jsonb_typeof(a) <> 'object' then
    raise exception 'BAD_ALLOC' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(a) loop
    if k not in ('hp', 'defense', 'resist', 'attack', 'speed', 'intellect')
       or jsonb_typeof(a -> k) <> 'number' then
      raise exception 'BAD_ALLOC' using errcode = '22023';
    end if;
    v := (a ->> k)::integer;
    if v < 0 then
      raise exception 'BAD_ALLOC' using errcode = '22023';
    end if;
    v_total := v_total + v;
  end loop;

  if v_total = 0 then
    raise exception 'BAD_ALLOC' using errcode = '22023';
  end if;
  if v_total > r.stat_points then
    raise exception 'NO_POINTS' using errcode = 'P0001';
  end if;

  select * into v_pet from public.pets where id = p_pet_id for update;
  if v_pet.hp        + coalesce((a ->> 'hp')::int, 0)        > 999
  or v_pet.defense   + coalesce((a ->> 'defense')::int, 0)   > 999
  or v_pet.resist    + coalesce((a ->> 'resist')::int, 0)    > 999
  or v_pet.attack    + coalesce((a ->> 'attack')::int, 0)    > 999
  or v_pet.speed     + coalesce((a ->> 'speed')::int, 0)     > 999
  or v_pet.intellect + coalesce((a ->> 'intellect')::int, 0) > 999 then
    raise exception 'MAXED' using errcode = 'P0001';
  end if;

  update public.pets set
    hp        = hp        + coalesce((a ->> 'hp')::int, 0),
    defense   = defense   + coalesce((a ->> 'defense')::int, 0),
    resist    = resist    + coalesce((a ->> 'resist')::int, 0),
    attack    = attack    + coalesce((a ->> 'attack')::int, 0),
    speed     = speed     + coalesce((a ->> 'speed')::int, 0),
    intellect = intellect + coalesce((a ->> 'intellect')::int, 0)
  where id = p_pet_id
  returning * into v_pet;

  update public.pet_progress set
    stat_points = stat_points - v_total,
    updated_at = now()
  where pet_id = p_pet_id
  returning * into r;

  return jsonb_build_object(
    'progress', to_jsonb(r),
    'stats', jsonb_build_object(
      'hp', v_pet.hp, 'defense', v_pet.defense, 'resist', v_pet.resist,
      'attack', v_pet.attack, 'speed', v_pet.speed, 'intellect', v_pet.intellect
    )
  );
end;
$$;

-- ---------- clicks with skills ----------
create or replace function public.pet_click(p_pet_id uuid, p_clicks integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now      timestamptz := now();
  r          public.pet_progress;
  n          record;
  v_pet      public.pets;
  v_shift    integer;
  v_rate     integer;
  v_cpe      integer;
  v_cpf      integer;
  v_manual   integer := 0;
  v_allowed  integer;
  v_auto     integer := 0;
  v_auto_x5  integer := 0;
  v_man_x5   integer := 0;
  v_counted  integer;
  v_power    integer;
  v_mult     numeric;
  v_bonus    integer;
  v_chance   numeric;
  v_gain     bigint;
  v_old_total bigint;
  v_de integer; v_df integer;
  v_days     integer;
  v_cap      integer;
  a0 timestamptz; a1 timestamptz; b0 timestamptz; b1 timestamptz;
  i integer;
begin
  r := public.pet_progress_lock(p_pet_id);
  select * into v_pet from public.pets where id = p_pet_id for update;
  select * into n from public.pet_current_needs(p_pet_id);

  v_shift := least(15, floor(v_pet.resist / 10.0))::int;
  v_cpe   := 25 + floor(v_pet.hp / 4.0)::int;
  v_cpf   := 50 + floor(v_pet.defense / 2.0)::int;
  v_days  := floor(extract(epoch from v_now - v_pet.hatch_at) / 86400)::int + v_pet.age * 365;
  v_cap   := case when v_days >= 7 then null else 5 + 5 * greatest(0, v_days) end;
  -- Tired pets lose the speed skill too.
  v_rate  := case when n.energy < 40 - v_shift then 10 else 10 + floor(v_pet.speed / 20.0)::int end;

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

  if r.autoclick_until is not null then
    a0 := greatest(coalesce(r.auto_credited_until, r.autoclick_until - interval '60 seconds'),
                   r.autoclick_until - interval '60 seconds');
    a1 := least(v_now, r.autoclick_until);
    if a1 > a0 then
      v_auto := floor(extract(epoch from a1 - a0) * v_rate);
      r.auto_credited_until := a0 + make_interval(secs => v_auto::numeric / v_rate);
      if r.boost_until is not null then
        b0 := greatest(a0, r.boost_until - interval '60 seconds');
        b1 := least(r.auto_credited_until, r.boost_until);
        if b1 > b0 then
          v_auto_x5 := least(v_auto, floor(extract(epoch from b1 - b0) * v_rate)::int);
        end if;
      end if;
    end if;
  end if;

  -- Exhausted, starving or at today's level limit: clicks and autoclick time are lost.
  if n.energy < 10 or n.fullness < 10 or r.level >= v_cap then
    update public.pet_progress set
      last_click_at = r.last_click_at, auto_credited_until = r.auto_credited_until, updated_at = v_now
    where pet_id = p_pet_id
    returning * into r;
    return jsonb_build_object('progress', to_jsonb(r), 'needs', jsonb_build_object(
      'fullness', v_pet.fullness, 'mood', v_pet.mood, 'energy', v_pet.energy,
      'stats_updated_at', v_pet.stats_updated_at));
  end if;

  if n.energy < 40 - v_shift then
    -- Tired: no upgrades, no x5, no attack/intellect skills.
    v_power := 1; v_mult := 1; v_bonus := 0;
    v_man_x5 := 0; v_auto_x5 := 0;
  else
    v_power := r.click_power + floor(v_pet.attack / 50.0)::int;
    v_mult  := (2 ^ r.xp_mult) * (1 + v_pet.intellect / 400.0);
    v_bonus := r.coin_bonus;
  end if;

  v_counted := v_manual + v_auto + 4 * (v_man_x5 + v_auto_x5);
  if v_counted = 0 then
    return jsonb_build_object('progress', to_jsonb(r), 'needs', jsonb_build_object(
      'fullness', v_pet.fullness, 'mood', v_pet.mood, 'energy', v_pet.energy,
      'stats_updated_at', v_pet.stats_updated_at));
  end if;

  v_gain := floor(v_counted * v_power * v_mult);
  if n.fullness < 25 - v_shift then
    v_gain := v_gain / 2;
  end if;
  r.xp := r.xp + v_gain;

  v_chance := case when n.mood < 10 then 0 when n.mood < 25 - v_shift then 0.075 else 0.15 end;
  if v_chance > 0 then
    for i in 1..v_counted loop
      if random() < v_chance then
        r.coins := r.coins + 1 + floor(random() * 5)::int + v_bonus;
      end if;
    end loop;
  end if;

  while r.xp >= 10::bigint * r.level * r.level and (v_cap is null or r.level < v_cap) loop
    r.xp := r.xp - 10::bigint * r.level * r.level;
    r.level := r.level + 1;
  end loop;
  if r.level >= v_cap then
    r.xp := 0;  -- reached today's limit: nothing carries over
  end if;

  v_old_total := r.total_clicks;
  r.total_clicks := r.total_clicks + v_manual + v_auto;

  update public.pet_progress set
    level = r.level, xp = r.xp, coins = r.coins, total_clicks = r.total_clicks,
    last_click_at = r.last_click_at, auto_credited_until = r.auto_credited_until,
    updated_at = v_now
  where pet_id = p_pet_id
  returning * into r;

  v_de := floor(r.total_clicks::numeric / v_cpe) - floor(v_old_total::numeric / v_cpe);
  v_df := floor(r.total_clicks::numeric / v_cpf) - floor(v_old_total::numeric / v_cpf);
  if v_de > 0 or v_df > 0 then
    update public.pets set
      fullness = greatest(0, n.fullness - v_df),
      mood     = n.mood,
      energy   = greatest(0, n.energy - v_de),
      stats_updated_at = v_now
    where id = p_pet_id
    returning * into v_pet;
  end if;

  return jsonb_build_object('progress', to_jsonb(r), 'needs', jsonb_build_object(
    'fullness', v_pet.fullness, 'mood', v_pet.mood, 'energy', v_pet.energy,
    'stats_updated_at', v_pet.stats_updated_at));
end;
$$;

-- ---------- super bonuses: resist lowers the "tired" line ----------
create or replace function public.pet_super(p_pet_id uuid, p_kind text)
returns public.pet_progress
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.pet_progress;
  n record;
  v_resist integer;
  v_now timestamptz := now();
begin
  r := public.pet_progress_lock(p_pet_id);
  select * into n from public.pet_current_needs(p_pet_id);
  select resist into v_resist from public.pets where id = p_pet_id;
  if n.energy < 40 - least(15, floor(v_resist / 10.0))::int then
    raise exception 'TIRED' using errcode = 'P0001';
  end if;
  if n.fullness < 10 then
    raise exception 'HUNGRY' using errcode = 'P0001';
  end if;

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

-- ---------- feed view: renamed column ----------
-- A view keeps its own column names, so rebuild it to expose "intellect".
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
