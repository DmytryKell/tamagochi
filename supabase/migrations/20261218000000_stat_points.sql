-- =========================================================
-- Stat points: every level up gives points the owner spends on combat stats.
-- Run in Supabase SQL editor after 20261217000000_clicker.sql.
-- Numbers here must match src/lib/clicker.ts (POINTS_PER_LEVEL, STAT_MAX).
-- =========================================================

alter table public.pet_progress
  add column stat_points integer not null default 0 check (stat_points >= 0);

-- Levels already reached count too.
update public.pet_progress set stat_points = (level - 1) * 3;

-- Stats can now grow past 100 with points.
alter table public.pets
  drop constraint pets_hp_check,
  drop constraint pets_defense_check,
  drop constraint pets_resist_check,
  drop constraint pets_attack_check,
  drop constraint pets_speed_check,
  drop constraint pets_agility_check,
  add constraint pets_hp_check      check (hp      between 1 and 999),
  add constraint pets_defense_check check (defense between 1 and 999),
  add constraint pets_resist_check  check (resist  between 1 and 999),
  add constraint pets_attack_check  check (attack  between 1 and 999),
  add constraint pets_speed_check   check (speed   between 1 and 999),
  add constraint pets_agility_check check (agility between 1 and 999);

-- Grant 3 points for every level gained, whichever function raised the level.
create or replace function public.pet_progress_level_points()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.level > old.level then
    new.stat_points := new.stat_points + (new.level - old.level) * 3;
  end if;
  return new;
end;
$$;

create trigger pet_progress_level_points
  before update of level on public.pet_progress
  for each row execute function public.pet_progress_level_points();

-- Spend points: p_alloc is like {"hp": 2, "attack": 1}.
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
    if k not in ('hp', 'defense', 'resist', 'attack', 'speed', 'agility')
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
  if v_pet.hp      + coalesce((a ->> 'hp')::int, 0)      > 999
  or v_pet.defense + coalesce((a ->> 'defense')::int, 0) > 999
  or v_pet.resist  + coalesce((a ->> 'resist')::int, 0)  > 999
  or v_pet.attack  + coalesce((a ->> 'attack')::int, 0)  > 999
  or v_pet.speed   + coalesce((a ->> 'speed')::int, 0)   > 999
  or v_pet.agility + coalesce((a ->> 'agility')::int, 0) > 999 then
    raise exception 'MAXED' using errcode = 'P0001';
  end if;

  update public.pets set
    hp      = hp      + coalesce((a ->> 'hp')::int, 0),
    defense = defense + coalesce((a ->> 'defense')::int, 0),
    resist  = resist  + coalesce((a ->> 'resist')::int, 0),
    attack  = attack  + coalesce((a ->> 'attack')::int, 0),
    speed   = speed   + coalesce((a ->> 'speed')::int, 0),
    agility = agility + coalesce((a ->> 'agility')::int, 0)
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
      'attack', v_pet.attack, 'speed', v_pet.speed, 'agility', v_pet.agility
    )
  );
end;
$$;

revoke execute on function public.pet_spend_points(uuid, jsonb) from public, anon;
grant execute on function public.pet_spend_points(uuid, jsonb) to authenticated;
