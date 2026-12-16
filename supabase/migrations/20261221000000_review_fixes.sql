-- =========================================================
-- Code review fixes. Run after 20261220000000_intellect_skills.sql.
--
--   1. handle_new_user(): display_name is cut to 40 chars, so sign-up with a
--      long e-mail no longer breaks on profiles_display_name_len.
--   2. pet_click(): training only subtracts its cost from the stored needs and
--      does not move stats_updated_at, so needs keep decaying while training.
--   3. pet_click(): XP gain is computed in numeric and floored once.
--   4. pet_species: catalogue of races/species (src/lib/pet-catalog.ts). The
--      insert trigger takes height, weight and bio from it, so a direct insert
--      can no longer set arbitrary values or an unknown species.
-- =========================================================

-- ---------- 1. sign-up with a long e-mail ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
begin
  base := lower(regexp_replace(split_part(new.email, '@', 1), '[^a-zA-Z0-9_]', '', 'g'));
  if length(base) < 3 then base := 'user'; end if;
  base := left(base, 18);
  insert into public.profiles (id, username, display_name)
  values (new.id, base || '_' || substr(md5(new.id::text), 1, 5), left(split_part(new.email, '@', 1), 40));
  return new;
end;
$$;

-- ---------- 2, 3. pet_click: needs keep decaying, XP floored once ----------
-- Copy of the 20261220 version with two changes (marked by comments below).
-- Formulas must match src/lib/clicker.ts, skills.ts, condition.ts and evolution.ts.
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

  -- Computed in numeric and floored once (hungry: x0.5).
  v_gain := floor(v_counted * v_power * v_mult
                  * (case when n.fullness < 25 - v_shift then 0.5 else 1 end));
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
  -- Subtract only the training cost from the STORED values. stats_updated_at
  -- and mood stay untouched, so time decay keeps accumulating (writing rounded
  -- decayed values and moving stats_updated_at every few seconds lost it).
  if v_de > 0 or v_df > 0 then
    update public.pets set
      fullness = greatest(0, fullness - v_df),
      energy   = greatest(0, energy - v_de)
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

-- ---------- 4. species catalogue ----------
-- Must match RACES and bodySize() in src/lib/pet-catalog.ts. Race and species
-- are stored by their Ukrainian names; {name} in bio is the pet's name.
create table public.pet_species (
  race      text not null,
  species   text not null,
  height_cm numeric(8,1) not null,
  weight_kg numeric(8,1) not null,
  bio       text not null,
  primary key (race, species)
);

alter table public.pet_species enable row level security;
create policy "pet_species are readable by everyone"
  on public.pet_species for select using (true);
-- Read only: no write grants for clients.
revoke all on public.pet_species from anon, authenticated;
grant select on public.pet_species to anon, authenticated;

-- height = round(baseHeightCm * size, 1), weight = round(baseWeightKg * size^3, 1)
insert into public.pet_species (race, species, height_cm, weight_kg, bio) values
  ('Дракончик', 'Вогняний', 33.0, 3.3,
   '{name} — вогняний дракончик. Коли радіє, чхає іскрами, а взимку гріє лапки біля свічки.'),
  ('Дракончик', 'Крижаний', 28.5, 2.1,
   '{name} — крижаний дракончик. Дихає сніжинками й обожнює спати на холодному підвіконні.'),
  ('Дракончик', 'Грозовий', 30.0, 2.5,
   '{name} — грозовий дракончик. Під час грози його крила потріскують маленькими блискавками.'),
  ('Слизик', 'Желейний', 15.0, 1.2,
   '{name} — желейний слизик. Пружинить на кожному кроці й пахне малиною.'),
  ('Слизик', 'Медовий', 13.5, 0.9,
   '{name} — медовий слизик. Трохи липкий, дуже солодкий і завжди радий обіймам.'),
  ('Слизик', 'Зоряний', 17.3, 1.8,
   '{name} — зоряний слизик. Вночі світиться зсередини, ніби проковтнув маленьку зірку.'),
  ('Хмаровух', 'Пухнастий', 25.0, 1.8,
   '{name} — пухнастий хмаровух. Такий мʼякий, що на ньому можна заснути, як на подушці.'),
  ('Хмаровух', 'Нічний', 22.5, 1.3,
   '{name} — нічний хмаровух. Прокидається разом з місяцем і рахує зорі замість овечок.'),
  ('Хмаровух', 'Квітковий', 27.5, 2.4,
   '{name} — квітковий хмаровух. За його вухами проростають конюшинки, а гризе він лише пелюстки.'),
  ('Привидик', 'Тихий', 35.0, 0.3,
   '{name} — тихий привидик. Літає навшпиньки й ховається у шафі, коли соромиться.'),
  ('Привидик', 'Ліхтарний', 38.5, 0.4,
   '{name} — ліхтарний привидик. Носить з собою крихітний ліхтарик, щоб нікому не було темно.'),
  ('Привидик', 'Сонний', 29.8, 0.2,
   '{name} — сонний привидик. Позіхає частіше, ніж говорить, і дрімає просто в повітрі.'),
  ('Грибовик', 'Лісовий', 20.0, 0.8,
   '{name} — лісовий грибовик. Знає кожну стежку в лісі й дружить з їжачками.'),
  ('Грибовик', 'Печерний', 18.0, 0.6,
   '{name} — печерний грибовик. Любить прохолоду, тишу й відлуння власного сміху.'),
  ('Грибовик', 'Світлячковий', 22.0, 1.1,
   '{name} — світлячковий грибовик. Його капелюшок мерехтить у темряві, як ліхтарик.');

-- New pets: same as the 20261220 version plus body and bio from the catalogue.
-- The client still sends height/weight/bio (the insert grant is unchanged),
-- but they are overwritten here.
create or replace function public.pets_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  s public.pet_species;
  v_bio text;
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

  select * into s from public.pet_species
  where race = new.race and species = new.species;
  if not found then
    raise exception 'UNKNOWN_SPECIES' using errcode = '22023';
  end if;
  new.height_cm := s.height_cm;
  new.weight_kg := s.weight_kg;
  -- Same as generateBio(): put the name in, capitalise the first letter.
  v_bio := replace(s.bio, '{name}', coalesce(nullif(btrim(new.name), ''), 'Малюк'));
  new.bio := upper(left(v_bio, 1)) || substr(v_bio, 2);
  return new;
end;
$$;
