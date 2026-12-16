-- =========================================================
-- Profiles that skip the egg. Run after 20261221000000_review_fixes.sql.
--
-- profiles.skip_egg = true: new pets of that user are born already hatched
-- (hatch_at = now, needs start at once). Used for classroom/test accounts.
-- The flag cannot be changed from the client: the update grant on profiles
-- covers only username, display_name and avatar_path. Set it in the SQL editor:
--   update public.profiles set skip_egg = true where username = '...';
-- =========================================================

alter table public.profiles
  add column skip_egg boolean not null default false;

-- Copy of the 20261221 version; only the egg timer changed (marked below).
create or replace function public.pets_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  s public.pet_species;
  v_bio text;
  v_skip boolean;
begin
  select skip_egg into v_skip from public.profiles where id = new.owner_id;

  new.created_at := now();
  -- Egg: hatches in a day, needs decay only after that. Skip-egg: already hatched.
  new.hatch_at := case when coalesce(v_skip, false) then now() else now() + interval '1 day' end;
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
  v_bio := replace(s.bio, '{name}', coalesce(nullif(btrim(new.name), ''), 'Малюк'));
  new.bio := upper(left(v_bio, 1)) || substr(v_bio, 2);
  return new;
end;
$$;
