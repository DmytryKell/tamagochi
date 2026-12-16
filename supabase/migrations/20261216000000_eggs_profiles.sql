-- =========================================================
-- Eggs, combat stats, profile avatars.
-- Run in Supabase SQL editor (after the init migration) or with `supabase db push`.
-- =========================================================

-- ---------- PETS: egg + combat stats ----------
-- Existing pets stay alive: their hatch time is their creation time.
alter table public.pets add column hatch_at timestamptz;
update public.pets set hatch_at = created_at where hatch_at is null;
alter table public.pets alter column hatch_at set not null;

-- Random combat stats (10..100). A volatile default is evaluated per row,
-- so existing pets get their own random values too.
alter table public.pets
  add column hp      smallint not null default (10 + floor(random() * 91))::smallint check (hp      between 1 and 100),
  add column defense smallint not null default (10 + floor(random() * 91))::smallint check (defense between 1 and 100),
  add column resist  smallint not null default (10 + floor(random() * 91))::smallint check (resist  between 1 and 100),
  add column attack  smallint not null default (10 + floor(random() * 91))::smallint check (attack  between 1 and 100),
  add column speed   smallint not null default (10 + floor(random() * 91))::smallint check (speed   between 1 and 100),
  add column agility smallint not null default (10 + floor(random() * 91))::smallint check (agility between 1 and 100);

-- New pets always start as an egg that hatches in one day, aged 0, with random
-- stats. Done in a trigger so a client cannot pick its own values.
create or replace function public.pets_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  new.hatch_at := now() + interval '1 day';
  -- Needs start decaying only after hatching.
  new.stats_updated_at := new.hatch_at;
  new.fullness := 80; new.mood := 80; new.energy := 80;
  new.age := 0;
  new.hp      := 10 + floor(random() * 91);
  new.defense := 10 + floor(random() * 91);
  new.resist  := 10 + floor(random() * 91);
  new.attack  := 10 + floor(random() * 91);
  new.speed   := 10 + floor(random() * 91);
  new.agility := 10 + floor(random() * 91);
  return new;
end;
$$;

create trigger pets_before_insert
  before insert on public.pets
  for each row execute function public.pets_before_insert();

-- Race, species and body are fixed at creation; only name and colour can change.
revoke update on public.pets from anon, authenticated;
grant update (name, color) on public.pets to authenticated;

-- ---------- CARE: no care for eggs ----------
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
  if v_pet.hatch_at > now() then
    raise exception 'EGG' using errcode = 'P0001';
  end if;

  -- Decay per hour — keep in sync with src/lib/pet-stats.ts
  v_hours := greatest(0, extract(epoch from (now() - v_pet.stats_updated_at)) / 3600.0);
  v_f := greatest(0, round(v_pet.fullness - 4 * v_hours));
  v_m := greatest(0, round(v_pet.mood     - 3 * v_hours));
  v_e := greatest(0, round(v_pet.energy   - 2 * v_hours));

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

-- ---------- PROFILES: avatar ----------
-- Path inside the "avatars" bucket, always in the owner's own folder.
alter table public.profiles
  add column avatar_path text
  check (avatar_path ~ ('^' || id::text || '/avatar-[0-9]{1,16}\.(png|jpg|webp|gif)$'));

-- NOT VALID: old names (taken from the e-mail) may be longer; only new changes are checked.
alter table public.profiles
  add constraint profiles_display_name_len check (char_length(display_name) <= 40) not valid;

revoke update on public.profiles from anon, authenticated;
grant update (username, display_name, avatar_path) on public.profiles to authenticated;

-- ---------- STORAGE: avatars bucket ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2 * 1024 * 1024,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "Users upload own avatar"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users update own avatar"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Users delete own avatar"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
-- Listing own folder (to clean up old avatars). Public bucket files are served without this.
create policy "Users list own avatars"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------- FEED VIEW ----------
-- p.* is expanded when the view is created, so recreate it to pick up new columns.
drop view public.pet_feed;
create view public.pet_feed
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
