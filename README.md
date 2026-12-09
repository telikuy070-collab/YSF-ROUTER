# YSF Router — центр спроса

![YSF Router](public/brand/logo-lockup.svg)

Бренд-система: [BRAND.md](BRAND.md).

Внутренний PWA-инструмент для одного пользователя: радар спроса на цифровые услуги в СНГ. Собирает demand-лиды с контактами, бюджетом и источником. Публичной доски, формы и регистрации нет. Frontend — Next.js App Router (static export), backend — выделенный Supabase-проект.

## Production

- PWA: https://telikuy070-collab.github.io/YSF-ROUTER/
- Repo: https://github.com/telikuy070-collab/YSF-ROUTER
- Supabase Auth: email + password, публичная регистрация отключена.

## Telegram

Бот: `@Chsvrouterbot`.

Команды: `/status`, `/stats [all|web|telegram]`, `/leads`, `/last [N]`, `/find текст`, `/digest`, `/countries`, `/categories`, `/sources`, `/queue`, `/pause`, `/resume`, `/id`.
Кнопки под сообщениями: лента спроса, свежие, дайджест, статистика, источники, очередь, чаты, добавить чат, открыть кабинет, контакты/скрыть лид, категории.

Команды чатов: `/chats`, `/addchat ссылка|@ник|ID`, `/removechat ...`. Можно просто отправить боту ссылку `t.me/...`, `@username` или `-100...` — чат добавится автоматически. Управление также доступно на странице `/telegram`.

## Telegram userbot

Бот @Chsvrouterbot используется для уведомлений и команд. Для чтения групп/каналов без админ-прав используется MTProto userbot:

```bash
cp .env.telegram.example .env.telegram.local   # или укажи TELEGRAM_ENV_FILE вне репозитория
npm run telegram:login   # API ID/hash, телефон, код, 2FA
npm run telegram:watch   # слушает чаты из БД
```

Секреты можно держать вне проекта: `TELEGRAM_ENV_FILE=%USERPROFILE%\.ysf\telegram.env`. Login поддерживает неинтерактивный режим (`TELEGRAM_PHONE`, `TELEGRAM_CODE_FILE`), а userbot сам находит внешний env-файл.

Userbot работает от твоего аккаунта, должен быть участником чатов. Админ-права не нужны. Чаты добавляются в `/telegram` или ботом (ссылкой, `@username`, ID); userbot подхватывает их в течение 30 секунд. Приватные invite-ссылки работают, если аккаунт уже состоит в чате. Лиды пишутся с `source=telegram` и проходят цифровую классификацию.

## Источники

Рабочие: Telegram userbot и локальный FL.ru worker (residential IP). Kwork, Habr Freelance, Weblancer, Freelancehunt и hh.ru отключены с реальными ошибками 403/без публичных карточек. Управление — `/sources`, добавление Telegram-чатов — `/telegram` или бот.

## Управление парсером

В настройках: пауза, количество страниц, все категории, дополнительные запросы, запрос внеочередного запуска, сброс курсоров и последние запуски. В кабинете есть CSV-экспорт лидов.


