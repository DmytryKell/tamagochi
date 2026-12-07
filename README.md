# Тамагочі Світ

Соціальна мережа, де користувачі створюють власних тамагочі (вигаданих істот) і доглядають за ними, а також за тамагочі інших людей.

**Стек:** Next.js 16 (App Router, Cache Components) · React 19 · Supabase (Auth + Postgres + RLS) · shadcn/ui + Supabase UI · lucide-react · Google Analytics 4.

## Можливості

- Реєстрація та вхід (блок `password-based-auth-nextjs` із Supabase UI).
- Тамагочі: імʼя, раса, вид, вік, ріст, вага, опис, колір.
- Потреби (ситість, настрій, енергія) падають з часом. Дії «Погодувати», «Пограти», «Вкласти спати» доступні всім користувачам, з обмеженням: одна дія раз на 10 хвилин.
- Стрічка, публічні профілі, лайки, коментарі, історія догляду.
- SEO: metadata та OpenGraph, canonical, JSON-LD, `sitemap.xml`, `robots.txt`, OG-зображення.
- Події GA4: `create_pet`, `care_pet`, `like_pet`, `comment_pet`.

## Запуск

1. Створіть проєкт на [supabase.com](https://supabase.com).
2. Відкрийте **SQL Editor** і виконайте вміст файлу `supabase/migrations/20261207000000_init.sql`. Або виконайте `supabase db push`, якщо використовуєте Supabase CLI.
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
| `src/components/uiverse/push-button.tsx` | 3D-кнопка в стилі Uiverse |
| `src/components/pets/pet-card.tsx` | Картка з анімованою рамкою в стилі 21st.dev |
| `src/proxy.ts` | Оновлення сесії Supabase і захист `/me` та `/pets/new` |

## Безпека

- RLS увімкнено на всіх таблицях.
- Потреби тамагочі змінюються лише через функцію `care_pet()` (`security definer`), бо права на запис у ці стовпці відкликано.
