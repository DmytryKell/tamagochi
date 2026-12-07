-- =========================================================
-- Tamagochi social network — initial schema
-- Run in Supabase SQL editor or with `supabase db push`.
-- =========================================================

-- ---------- PROFILES ----------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text not null unique
              check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text,
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Profiles are public"
  on public.profiles for select using (true);

create policy "Users update own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Create a profile automatically after sign up.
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
  values (new.id, base || '_' || substr(md5(new.id::text), 1, 5), split_part(new.email, '@', 1));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- PETS ----------
create table public.pets (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references public.profiles (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  race        text not null check (char_length(race) between 1 and 40),   -- раса (може бути вигаданою)
  species     text not null check (char_length(species) between 1 and 40),-- вид
  age         integer not null check (age between 0 and 100000),          -- вік, роки
  height_cm   numeric(8,1) not null check (height_cm > 0 and height_cm < 100000),
  weight_kg   numeric(8,1) not null check (weight_kg > 0 and weight_kg < 1000000),
  bio         text check (char_length(bio) <= 500),
  color       text not null default '#a78bfa' check (color ~ '^#[0-9a-fA-F]{6}$'),
  -- потреби 0..100 (100 = все добре)
  fullness    smallint not null default 80 check (fullness between 0 and 100),
  mood        smallint not null default 80 check (mood between 0 and 100),
  energy      smallint not null default 80 check (energy between 0 and 100),
  stats_updated_at timestamptz not null default now(),
  created_at  timestamptz not null default now()
);

create index pets_owner_idx on public.pets (owner_id);
create index pets_created_idx on public.pets (created_at desc);

alter table public.pets enable row level security;

create policy "Pets are public"
  on public.pets for select using (true);
create policy "Owners create pets"
  on public.pets for insert to authenticated
  with check ((select auth.uid()) = owner_id);
create policy "Owners update pets"
  on public.pets for update to authenticated
  using ((select auth.uid()) = owner_id) with check ((select auth.uid()) = owner_id);
create policy "Owners delete pets"
  on public.pets for delete to authenticated
  using ((select auth.uid()) = owner_id);

-- Stats can only be changed through care_pet(): restrict column privileges.
revoke insert, update on public.pets from anon, authenticated;
grant insert (owner_id, name, race, species, age, height_cm, weight_kg, bio, color)
  on public.pets to authenticated;
grant update (name, race, species, age, height_cm, weight_kg, bio, color)
  on public.pets to authenticated;

-- ---------- LIKES ----------
create table public.likes (
  pet_id     uuid not null references public.pets (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (pet_id, user_id)
);
create index likes_user_idx on public.likes (user_id);

alter table public.likes enable row level security;
create policy "Likes are public" on public.likes for select using (true);
create policy "Users like as themselves" on public.likes for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users remove own likes" on public.likes for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------- COMMENTS ----------
create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  pet_id     uuid not null references public.pets (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default now()
);
create index comments_pet_idx on public.comments (pet_id, created_at desc);
create index comments_user_idx on public.comments (user_id);

alter table public.comments enable row level security;
create policy "Comments are public" on public.comments for select using (true);
create policy "Users comment as themselves" on public.comments for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users delete own comments" on public.comments for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------- CARE LOG (догляд, у т.ч. за чужими) ----------
create table public.care_log (
  id         bigint generated always as identity primary key,
  pet_id     uuid not null references public.pets (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  action     text not null check (action in ('feed', 'play', 'sleep')),
  created_at timestamptz not null default now()
);
create index care_log_pet_idx on public.care_log (pet_id, created_at desc);
create index care_log_user_idx on public.care_log (user_id, pet_id, action, created_at desc);

alter table public.care_log enable row level security;
create policy "Care log is public" on public.care_log for select using (true);
-- No insert policy: rows are written only by care_pet() (security definer).

-- ---------- CARE FUNCTION ----------
-- Decay per hour — keep in sync with src/lib/pet-stats.ts
create or replace function public.care_pet(p_pet_id uuid, p_action text)
returns public.pets
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_pet   public.pets;
  v_hours numeric;
  v_f int; v_m int; v_e int;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '28000';
  end if;
  if p_action not in ('feed', 'play', 'sleep') then
    raise exception 'Unknown action %', p_action using errcode = '22023';
  end if;

  -- Cooldown: same user, same pet, same action — once per 10 minutes.
  if exists (
    select 1 from public.care_log
    where user_id = v_uid and pet_id = p_pet_id and action = p_action
      and created_at > now() - interval '10 minutes'
  ) then
    raise exception 'COOLDOWN' using errcode = 'P0001';
  end if;

  select * into v_pet from public.pets where id = p_pet_id for update;
  if not found then
    raise exception 'Pet not found' using errcode = 'P0002';
  end if;

  -- Apply time decay first.
  v_hours := extract(epoch from (now() - v_pet.stats_updated_at)) / 3600.0;
  v_f := greatest(0, round(v_pet.fullness - 4 * v_hours));
  v_m := greatest(0, round(v_pet.mood     - 3 * v_hours));
  v_e := greatest(0, round(v_pet.energy   - 2 * v_hours));

  -- Apply action.
  if p_action = 'feed' then
    v_f := v_f + 25; v_m := v_m + 5;
  elsif p_action = 'play' then
    v_m := v_m + 20; v_e := v_e - 10; v_f := v_f - 5;
  elsif p_action = 'sleep' then
    v_e := v_e + 30; v_f := v_f - 5;
  end if;

  update public.pets set
    fullness = least(100, greatest(0, v_f)),
    mood     = least(100, greatest(0, v_m)),
    energy   = least(100, greatest(0, v_e)),
    stats_updated_at = now()
  where id = p_pet_id
  returning * into v_pet;

  insert into public.care_log (pet_id, user_id, action) values (p_pet_id, v_uid, p_action);

  return v_pet;
end;
$$;

revoke execute on function public.care_pet(uuid, text) from public, anon;
grant execute on function public.care_pet(uuid, text) to authenticated;

-- ---------- FEED VIEW (counts) ----------
create or replace view public.pet_feed
with (security_invoker = true)
as
select
  p.*,
  pr.username     as owner_username,
  pr.display_name as owner_display_name,
  (select count(*) from public.likes l where l.pet_id = p.id)::int    as likes_count,
  (select count(*) from public.comments c where c.pet_id = p.id)::int as comments_count
from public.pets p
join public.profiles pr on pr.id = p.owner_id;

grant select on public.pet_feed to anon, authenticated;
