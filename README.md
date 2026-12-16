# Тамагочі Світ

Соціальна мережа, де користувачі створюють власних тамагочі (вигаданих істот) і доглядають за ними, а також за тамагочі інших людей.

**Стек:** Next.js 16 (App Router, Cache Components) · React 19 · Supabase (Auth + Postgres + RLS) · shadcn/ui + Supabase UI · lucide-react · Google Analytics 4.

## Можливості

- Реєстрація та вхід (блок `password-based-auth-nextjs` із Supabase UI).
- Профіль: нікнейм, імʼя та фото (bucket `avatars` у Supabase Storage).
- Тамагочі: 5 рас × 3 види з каталогу, імʼя та колір. Ріст, вага й опис генеруються з каталогу (у базі — таблиця `pet_species`), характеристики (hp, захист, стійкість, атака, швидкість, інтелект) випадкові.
- Новий тамагочі — яйце, яке тріскається й вилуплюється за 24 години. Далі — піксельний спрайт, що росте з рівнем, отримує аксесуари та показує стан (сонний, голодний, засмучений).
- Потреби (ситість, настрій, енергія) падають з часом. Дії «Погодувати», «Пограти», «Вкласти спати» доступні всім, одна дія раз на 10 хвилин.
- «Прокачка» (лише власник): клікер з досвідом, рівнями й монетами, магазин покращень, автоклік і буст ×5 раз на добу. Кожен рівень дає 3 очки характеристик.
- Характеристики дають навички в клікері, а потреби — штрафи: втомлений, голодний чи засмучений тамагочі тренується гірше, виснажений не тренується зовсім. Тренування витрачає енергію й ситість.
- У перші 6 днів життя рівень обмежений віком (5 + 5 за кожен день).
- Стрічка, публічні профілі, лайки, коментарі, історія догляду.
- SEO: metadata та OpenGraph, canonical, JSON-LD, `sitemap.xml`, `robots.txt`, OG-зображення.
- Події GA4: `create_pet`, `care_pet`, `like_pet`, `comment_pet`.

## Запуск

1. Створіть проєкт на [supabase.com](https://supabase.com).
2. Відкрийте **SQL Editor** і по черзі виконайте файли з `supabase/migrations/` (або `supabase db push`, якщо використовуєте Supabase CLI):
   1. `20261207000000_init.sql` — таблиці, RLS, догляд;
   2. `20261216000000_eggs_profiles.sql` — яйця, характеристики, профілі й аватари;
   3. `20261217000000_clicker.sql` — клікер і магазин;
   4. `20261218000000_stat_points.sql` — очки характеристик;
   5. `20261219000000_needs_training.sql` — вплив потреб на тренування;
   6. `20261220000000_intellect_skills.sql` — інтелект, навички, ліміт рівня за віком;
   7. `20261221000000_review_fixes.sql` — виправлення й каталог видів `pet_species`.
3. Скопіюйте `.env.example` у `.env.local` і заповніть:
   - `NEXT_PUBLIC_SUPABASE_URL` і `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (Project Settings → API);
   - `NEXT_PUBLIC_SITE_URL` — адреса сайту, потрібна для SEO;
   - `NEXT_PUBLIC_GA_ID` — Measurement ID з GA4 (`G-XXXX`). Якщо залишити порожнім, аналітика буде вимкнена.
4. У Supabase → **Authentication → URL Configuration** вкажіть Site URL і додайте `http://localhost:3000/**` до Redirect URLs.
5. У Supabase → **Authentication → Email Templates → Confirm signup** замініть посилання на:
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/me`
6. Запустіть:
   ```bash
   npm install
   npm run dev
   ```

## Структура

| Шлях | Що це |
| --- | --- |
| `src/app/page.tsx` | Головна сторінка: hero і стрічка |
| `src/app/pets/new` | Створення тамагочі |
| `src/app/pets/[id]` | Сторінка тамагочі: потреби, догляд, лайки, коментарі |
| `src/app/u/[username]` | Профіль користувача |
| `src/app/actions.ts` | Server Actions |
| `src/lib/pet-stats.ts` | Розрахунок потреб із часом (має збігатися з SQL-функцією `care_pet`) |
| `src/lib/pet-catalog.ts` | Раси й види (має збігатися з таблицею `pet_species`) |
| `src/lib/clicker.ts`, `skills.ts`, `condition.ts`, `evolution.ts` | Клікер, навички, вплив потреб, ліміт рівня (мають збігатися з SQL-функціями) |
| `src/components/pets/pixel-art.tsx` | Піксельні спрайти та яйце |
| `src/components/uiverse/push-button.tsx` | 3D-кнопка в стилі Uiverse |
| `src/components/pets/pet-card.tsx` | Картка з анімованою рамкою в стилі 21st.dev |
| `src/proxy.ts` | Оновлення сесії Supabase і захист `/me` та `/pets/new` |

## Безпека

- RLS увімкнено на всіх таблицях.
- Потреби, прогрес і характеристики змінюються лише через функції `security definer` (`care_pet`, `pet_click`, `pet_buy`, `pet_super`, `pet_spend_points`), бо права на запис у ці стовпці відкликано.
- Тригер при створенні тамагочі сам ставить вік, яйце, характеристики, ріст, вагу й опис, тож клієнт не може їх підробити.
