-- Run in Supabase SQL editor AFTER 20261222000000_skip_egg.sql and 20261223000000_skip_level_cap.sql.
--
-- 1. Create two users first: Authentication -> Users -> Add user -> Create new user,
--    "Auto Confirm User" on:
--      student1@tamagochi.test
--      student2@tamagochi.test
-- 2. Then run this script. It renames the profiles, turns on skip_egg and skip_level_cap (no level limit) and gives
--    each student a level-5 pet (12 unspent stat points). Safe to run twice.

do $$
declare
  r record;
  v_id uuid;
  v_pet uuid;
begin
  for r in select * from (values
    ('student1@tamagochi.test', 'student_one', 'Іскрик',  'Дракончик', 'Вогняний', '#f97316'),
    ('student2@tamagochi.test', 'student_two', 'Желейка', 'Слизик',    'Желейний', '#f472b6')
  ) as t(email, uname, pname, race, species, color)
  loop
    select id into v_id from auth.users where email = r.email;
    if v_id is null then
      raise exception 'User % not found: create it in Authentication -> Users first', r.email;
    end if;

    update public.profiles
    set username = r.uname, display_name = r.uname, skip_egg = true, skip_level_cap = true
    where id = v_id;

    if not exists (select 1 from public.pets where owner_id = v_id) then
      -- height/weight/bio are overwritten by the pets_before_insert trigger
      insert into public.pets (owner_id, name, race, species, age, height_cm, weight_kg, bio, color)
      values (v_id, r.pname, r.race, r.species, 0, 1, 1, null, r.color)
      returning id into v_pet;

      insert into public.pet_progress (pet_id, level, xp, stat_points)
      values (v_pet, 5, 0, 12);
    end if;
  end loop;
end $$;

select p.username, u.email, p.skip_egg, p.skip_level_cap, pt.name as pet, pg.level, pg.stat_points
from public.profiles p
join auth.users u on u.id = p.id
left join public.pets pt on pt.owner_id = p.id
left join public.pet_progress pg on pg.pet_id = pt.id
where u.email like 'student%@tamagochi.test';
