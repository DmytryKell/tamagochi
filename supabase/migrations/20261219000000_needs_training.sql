-- =========================================================
-- Needs affect training. Run after 20261218000000_stat_points.sql.
-- Numbers must match src/lib/condition.ts.
--
--   energy   < 10 : no training (clicks are lost)
--   energy   < 40 : tired — shop upgrades and super bonuses don't work
--   fullness < 10 : no training
--   fullness < 25 : hungry — XP x0.5
--   mood     < 10 : no coin drops
--   mood     < 25 : sad — coin drop chance halved
--   Training is tiring: -1 energy per 25 clicks, -1 fullness per 50 clicks.
-- =========================================================

-- Current needs with time decay applied (same formula as care_pet()).
create or replace function public.pet_current_needs(
  p_pet_id uuid, out fullness integer, out mood integer, out energy integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_pet public.pets;
  v_hours numeric;
begin
  select * into v_pet from public.pets where id = p_pet_id;
  v_hours := greatest(0, extract(epoch from (now() - v_pet.stats_updated_at)) / 3600.0);
  fullness := greatest(0, round(v_pet.fullness - 4 * v_hours));
  mood     := greatest(0, round(v_pet.mood     - 3 * v_hours));
  energy   := greatest(0, round(v_pet.energy   - 2 * v_hours));
end;
$$;
revoke execute on function public.pet_current_needs(uuid) from public, anon, authenticated;

-- pet_click now returns {progress, needs}, so it has to be dropped first.
drop function public.pet_click(uuid, integer);

create function public.pet_click(p_pet_id uuid, p_clicks integer)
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
  v_manual   integer := 0;
  v_allowed  integer;
  v_auto     integer := 0;
  v_auto_x5  integer := 0;
  v_man_x5   integer := 0;
  v_counted  integer;
  v_power    integer;
  v_mult     bigint;
  v_bonus    integer;
  v_chance   numeric;
  v_gain     bigint;
  v_old_total bigint;
  v_de integer; v_df integer;
  a0 timestamptz; a1 timestamptz; b0 timestamptz; b1 timestamptz;
  i integer;
begin
  r := public.pet_progress_lock(p_pet_id);
  -- Lock the pet too: clicks change its needs.
  select * into v_pet from public.pets where id = p_pet_id for update;
  select * into n from public.pet_current_needs(p_pet_id);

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
      if r.boost_until is not null then
        b0 := greatest(a0, r.boost_until - interval '60 seconds');
        b1 := least(r.auto_credited_until, r.boost_until);
        if b1 > b0 then
          v_auto_x5 := least(v_auto, floor(extract(epoch from b1 - b0) * 10)::int);
        end if;
      end if;
    end if;
  end if;

  -- Exhausted or starving: the clicks (and autoclick time) are lost.
  if n.energy < 10 or n.fullness < 10 then
    update public.pet_progress set
      last_click_at = r.last_click_at, auto_credited_until = r.auto_credited_until, updated_at = v_now
    where pet_id = p_pet_id
    returning * into r;
    return jsonb_build_object('progress', to_jsonb(r), 'needs', jsonb_build_object(
      'fullness', v_pet.fullness, 'mood', v_pet.mood, 'energy', v_pet.energy,
      'stats_updated_at', v_pet.stats_updated_at));
  end if;

  -- Tired: no upgrades, no x5.
  if n.energy < 40 then
    v_power := 1; v_mult := 1; v_bonus := 0;
    v_man_x5 := 0; v_auto_x5 := 0;
  else
    v_power := r.click_power; v_mult := (2 ^ r.xp_mult)::bigint; v_bonus := r.coin_bonus;
  end if;

  v_counted := v_manual + v_auto + 4 * (v_man_x5 + v_auto_x5);
  if v_counted = 0 then
    return jsonb_build_object('progress', to_jsonb(r), 'needs', jsonb_build_object(
      'fullness', v_pet.fullness, 'mood', v_pet.mood, 'energy', v_pet.energy,
      'stats_updated_at', v_pet.stats_updated_at));
  end if;

  v_gain := v_counted::bigint * v_power * v_mult;
  if n.fullness < 25 then
    v_gain := v_gain / 2;  -- hungry
  end if;
  r.xp := r.xp + v_gain;

  v_chance := case when n.mood < 10 then 0 when n.mood < 25 then 0.075 else 0.15 end;
  if v_chance > 0 then
    for i in 1..v_counted loop
      if random() < v_chance then
        r.coins := r.coins + 1 + floor(random() * 5)::int + v_bonus;
      end if;
    end loop;
  end if;

  while r.xp >= 10::bigint * r.level * r.level loop
    r.xp := r.xp - 10::bigint * r.level * r.level;
    r.level := r.level + 1;
  end loop;

  v_old_total := r.total_clicks;
  r.total_clicks := r.total_clicks + v_manual + v_auto;

  update public.pet_progress set
    level = r.level, xp = r.xp, coins = r.coins, total_clicks = r.total_clicks,
    last_click_at = r.last_click_at, auto_credited_until = r.auto_credited_until,
    updated_at = v_now
  where pet_id = p_pet_id
  returning * into r;

  -- Training is tiring. Store the decayed needs minus the cost, like care_pet().
  v_de := floor(r.total_clicks / 25.0) - floor(v_old_total / 25.0);
  v_df := floor(r.total_clicks / 50.0) - floor(v_old_total / 50.0);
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

revoke execute on function public.pet_click(uuid, integer) from public, anon;
grant execute on function public.pet_click(uuid, integer) to authenticated;

-- Super bonuses can't be started while tired.
create or replace function public.pet_super(p_pet_id uuid, p_kind text)
returns public.pet_progress
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.pet_progress;
  n record;
  v_now timestamptz := now();
begin
  r := public.pet_progress_lock(p_pet_id);
  select * into n from public.pet_current_needs(p_pet_id);
  if n.energy < 40 then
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
