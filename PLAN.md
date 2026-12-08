# YSF Router — План реализации (MVP)

## 1. Цель
PWA для одного пользователя (посредник-«мост»). Парсит открытые объявления КР (спрос/предложение), структурирует по категории/области/городу/району/времени, показывает «рядом» и «на выезд», приоритет — спрос. Исполнитель подбирается вторым шагом. Контакты — через Edge Function. Push о новом спросе.

## 2. Стек (2026)
- Frontend: Next.js 16 (App Router, static export) + TypeScript + Tailwind v4 + shadcn/Radix + TanStack Query/Virtual + Leaflet (OSM/CARTO) + next-themes + Serwist (PWA).
- Backend: Supabase Postgres + PostGIS + pgvector + Realtime + Edge Functions (Deno) + pg_cron/pg_net.
- Push: Web Push API (VAPID) + service worker.
- Deploy: GitHub Pages (front) + Supabase (back).

## 3. Источники (MVP)
- Telegram userbot (MTProto) — основной источник цифрового спроса из групп/каналов.
- FL.ru — локальный residential worker; Kwork/Habr/Weblancer/Freelancehunt/hh.ru отключены при 403 или отсутствии публичных карточек.
- Приоритет: цифровые услуги СНГ (сайты, боты, ИИ/автоматизация, CRM, дизайн, маркетинг, SEO, контент, аналитика, no-code, DevOps/QA).

## 4. Схема БД
- `regions(id, parent_id, name, type[region/city/district], geom geography(Point,4326), path)` + GIST/GIN.
- `categories(id, parent_id, name, slug unique, path text)` + GIN(path).
- `listings(id uuid, type[demand/supply], source, url unique, content_hash, raw_text, category_id, category_vec vector(1536), region_id, city, district, geom geography(Point,4326), is_nearby bool, is_remote bool, published_at timestamptz, time_source, status, version, raw jsonb, created_at, updated_at)` + индексы (GIN trgm, GIST, ivfflat, btree).
- `contacts(id, listing_id FK, kind[phone/telegram/whatsapp/email], value, verified)` — не отдаётся anon.
- `deals(id, demand_id, supply_id, match_score, status, created_at)` unique(demand,supply).
- `fetch_queue(source,url,status,attempts,next_run_at,priority)`, `source_state(token_bucket,last_call)`, `fetch_log`.
- `push_subscriptions(endpoint, keys, user_id, created_at)`.
- RLS: anon — SELECT active listings/categories/regions; запись — service_role; сделки/избранное — owner=auth.uid(); контакты — только Edge Function.

## 5. Пайплайн парсера
`pg_cron` → `pg_net` → EF `orchestrator` → `fetch_queue` (FOR UPDATE SKIP LOCKED) → EF `fetch_<source>` → raw_listing + listing. Дедуп UNIQUE(url)+content_hash, ретраи backoff, rate-limit на источник, стоп при 429/блоке.

## 6. Нормализация
- Адрес: справочник regions + fuzzy (pg_trgm) → region/city/district; геокодер Nominatim → lat/lng (нет → NULL).
- Время: парсинг относительных/абсолютных строк → published_at (Asia/Bishkek), time_source.
- Категория: эмбеддинг + pgvector; авто-теги; fallback keyword/trigram.
- Контакты: regex КР (+996/0XXXXXXXXX), @username, email → contacts.

## 7. Экраны (нижняя таб-навигация)
Лента (спрос) · Карта · Категории (поиск+чипы) · Сделки/Избранное · Настройки (фильтры, радиус, push, Telegram-окно, тема). Карточка `/demand?id=` с картой, похожими, «Откликнуться».

## 8. Push
Web Push (VAPID) + SW; cron/realtime-триггер на INSERT спроса → рассылка; обработка 410 Gone, тихие часы, дедуп по demand_id.

## 9. Деплой
GitHub Pages (static export, basePath) + Supabase (db + EF + cron). Секреты только на сервере.

## 10. Этапы
1. Инициализация Next PWA + link Supabase.
2. Миграции БД + RLS + справочники regions.
3. EF orchestrator + source registry + локальный FL.ru worker + дедуп.
4. Геокодинг + pgvector категоризация.
5. UI (лента/карточка/карта/категории/сделки/настройки) + Telegram-окно.
6. Push + контакты через EF.
7. Деплой + проверка.