# YSF Router — центр спроса

![YSF Router](public/brand/logo-lockup.svg)

Бренд-система: [BRAND.md](BRAND.md).

Внутренний PWA-инструмент для одного пользователя: собирает спрос, показывает лиды с контактами и геолокацией. Публичной доски, формы и регистрации нет. Frontend — Next.js App Router (static export), backend — выделенный Supabase-проект.

Главный экран `/` — защищённый кабинет лидов. Контакты доступны только после входа; anon их не видит.

## Стек

- Next.js 16, React 19, TypeScript, Tailwind v4
- Supabase Postgres + PostGIS + pgvector + pg_cron + pg_net
- Supabase Auth (email OTP), Edge Functions (Deno)
- Web Push (VAPID) + service worker
- Деплой: любой static hosting (GitHub Pages) + Supabase

## Быстрый старт

```bash
npm install
cp .env.example .env.local
```

Заполните в `.env.local`:

```env
NEXT_PUBLIC_SUPABASE_URL=https://rwomyxijfhvuresbbfwj.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key>
NEXT_PUBLIC_VAPID_PUBLIC_KEY=<public VAPID key>
NEXT_PUBLIC_BASE_PATH=
```

`VAPID_PRIVATE_KEY`, `CRON_SECRET`, `APP_ORIGIN`, `APP_BASE_PATH` и `ALLOWED_EMAILS` — только серверные секреты. Не добавляйте их в `.env.local` фронтенда.

```bash
npm run dev
```

## База данных

Проект использует схему `ysf`, а не `public`. Публичных `ysf_*` views нет.

```bash
supabase link --project-ref rwomyxijfhvuresbbfwj
supabase db push
```

Опционально загрузите демо-данные:

```bash
supabase db query --linked --file supabase/seed.sql
```

Проверки RLS/безопасности: `supabase/tests/rls_security_checklist.sql`.

## Cron

Миграция `supabase/migrations/20240102000000_cron.sql` создаёт задания `ysf-orchestrator`, `ysf-geocode`, `ysf-categorize`, `ysf-send-push`. Секрет для cron хранится в Supabase Vault:

```sql
select vault.create_secret('<CRON_SECRET>', 'ysf_cron_secret', 'YSF cron shared secret');
```

После создания секрета примените миграцию cron. Функции сравнивают заголовок `Authorization: Bearer <CRON_SECRET>` с Edge Function secret `CRON_SECRET` — значения должны совпадать.

## Edge Functions

```bash
supabase secrets set --project-ref rwomyxijfhvuresbbfwj \
  CRON_SECRET=<secret> \
  VAPID_PUBLIC_KEY=<public> \
  VAPID_PRIVATE_KEY=<private> \
  APP_ORIGIN=https://<your-origin> \
  APP_BASE_PATH= \
  ALLOWED_EMAILS=owner@example.com

supabase functions deploy --project-ref rwomyxijfhvuresbbfwj
```

Функции: `orchestrator`, `fetch_lalafo`, `fetch_olx`, `geocode`, `categorize`, `send_push`, `reveal_contacts`, `telegram_config`, `telegram_test`.

Lalafo блокирует IP Supabase Edge Functions (`403`), но публичный feed доступен с обычного/residential IP при обязательных заголовках:

```text
country-id: 12
device: web_android
language: ru_RU
```

Рабочий способ — локальный/residential-воркер. Он забирает `https://lalafo.kg/api/search/v3/feed` с этими заголовками и пишет в Supabase через service role:

```bash
cp .env.worker.example .env.worker.local
# заполните SUPABASE_SERVICE_ROLE_KEY
npm run parse:lalafo
```

`.env.worker.local` не коммитится. Для 24/7 запускайте воркер на машине с residential IP, VPS с резидентным прокси или через официальный/платный API (ReefAPI, ScraperAPI, Apify); Edge Function оставлена как retry-обёртка, но с IP Supabase источник отвечает `403`. OLX намеренно возвращает `501`, пока не реализован.

`APP_ORIGIN` обязателен для CORS и должен совпадать с origin фронтенда. `ALLOWED_EMAILS` ограничивает доступ к контактам; при пустом значении доступен любому аутентифицированному пользователю.

## Auth

- Включите email OTP в Supabase Auth.
- Укажите Site URL и Redirect URLs для production-домена.
- После создания владельца отключите публичные регистрации.
- `ALLOWED_EMAILS` должен содержать email владельца.

## Push

Сгенерируйте ключи:

```bash
npx web-push generate-vapid-keys
```

Публичный ключ — в `NEXT_PUBLIC_VAPID_PUBLIC_KEY`; оба ключа — в Edge Function secrets. Подписки хранятся в `ysf.push_subscriptions` только для аутентифицированного владельца.

## Lead engine (Step 1)

Добавлены слои:

- `raw_items` — неизменяемое сырьё источника;
- `leads` — нормализованные лиды с intent/confidence/geo;
- `lead_contacts` — контакты лида;
- `lead_labels` — golden set, закрыт service role;
- `crawl_runs` — метрики запусков.

Кабинет читает `leads`/`lead_contacts`. Legacy `listings` остаётся для карты и старых маршрутов; воркер обновляет его параллельно.

```bash
npm run eval:export
npm run eval:import -- eval/golden.local.csv
npm run eval:metrics
```

Правила разметки — `eval/README.md`. Локальный golden CSV содержит персональные данные и не коммитится.

### Enrichment

`npm run enrich:leads` проставляет `category_id`, `region_id`, `category_confidence`, `geo_confidence`, score и `score_breakdown`. Кабинет сортируется по score. LLM-адаптер: `npm run classify:llm` (нужны `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_MODEL`).

### Разметка

Скрытый раздел `/eval` (ссылка в настройках) даёт очередь неразмеченных лидов, фильтр низкой уверенности, необязательную категорию и горячие клавиши: `1` demand, `2` supply, `3` spam, `4` ambiguous, `S` пропуск, `R` обновить. Разметка пишется в `lead_labels` через RPC, доступна только владельцу.

### Дедуп

`dedupe_leads()` — exact text + общий телефон. `dedupe_similar()` — similarity по pg_trgm с blocking по городу/категории/дню. Воркер вызывает оба автоматически.

### Запросы

Матрица запросов лежит в `scripts/queries.lalafo.json`: города, категории и поисковые фразы. Воркер передаёт `q`, `city_id`, `category_id` и ведёт отдельный курсор для каждой комбинации.

### Расписание

```bash
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/install-worker-task.ps1 -Minutes 30
```

Создаёт задачу Windows `YSF Lalafo Worker`: воркер + enrichment каждые 30 минут. Логи — `logs/worker.log`.

### Lalafo v2

Воркер пишет `raw_items → leads → lead_contacts`, ведёт `crawl_runs`, курсоры по каждому запросу в `source_cursors`, поддерживает пагинацию, дедуп по `source_id` + exact/phone-дедуп (`dedupe_leads`), source-категории и параллельную обработку. Все категории включаются через `LALAFO_ALL_CATEGORIES=1`; запросная матрица — через `LALAFO_QUERIES`. Повторный запуск инкрементальный.

Текущий baseline: 3132 лида, 101 demand, phone coverage 95.4%, location coverage 100%, detected duplicate share 1.3%, labeled 17, label accuracy 82.4%, demand recall 100%, demand precision 100% (на малом golden set). Это подтверждает: правила классификатора нужно заменять на гибрид rules + LLM и наращивать golden set до 300–500.

## Безопасность

- `anon`/`authenticated`: SELECT активных `listings`, `categories`, `regions`.
- `contacts`: только service role + Edge Function `reveal_contacts` (allowlist + rate limit).
- `deals`: только owner (`auth.uid()`), включая partial unique index на demand без supply.
- `push_subscriptions`: только owner.
- `fetch_queue`, `fetch_log`, `source_state`, `app_settings`, `push_send_log`: service role only.
- Схема `ysf` добавлена в PostgREST; права на функции отозваны у `public/anon/authenticated`, кроме `listings_nearby`.
- Telegram bot token не отдаётся клиенту и не хранится в localStorage.

## Команды

```bash
npm run dev
npm run lint
npm run typecheck
npm run test
npm run build
```

Static export кладётся в `out/`. Для GitHub Pages включён `trailingSlash`; при деплое в подпапку задайте `NEXT_PUBLIC_BASE_PATH` на этапе сборки. Детальная страница — клиентский маршрут `/demand?id=<uuid>`, поэтому новые объявления не требуют пересборки.

## CI

`.github/workflows/ci.yml` запускает install, lint, typecheck, test и build без доступа к production-базе.
