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

Команды: `/status`, `/stats [all|web|telegram]`, `/top`, `/digest`, `/countries`, `/categories`, `/pause`, `/resume`, `/id`.
Кнопки под сообщениями: статистика, топ лидов, статус, дайджест, пауза/продолжить, чаты, добавить чат, открыть кабинет, контакты лида.

Команды чатов: `/chats`, `/addchat @username`. Добавлять можно также на странице `/telegram`.

## Telegram userbot

Бот @Chsvrouterbot используется для уведомлений и команд. Для чтения групп/каналов без админ-прав используется MTProto userbot:

```bash
cp .env.telegram.example .env.telegram.local
npm run telegram:login   # API ID/hash, телефон, код, 2FA
npm run telegram:watch   # слушает чаты из БД
```

Userbot работает от твоего аккаунта, должен быть участником чатов. Админ-права не нужны. Чаты добавляются в `/telegram` или ботом через `/addchat @username`; userbot подхватывает их автоматически. Лиды пишутся с `source=telegram` и показываются отдельно в разделе `/telegram`.

## Источники

Рабочие: Telegram userbot и локальный FL.ru worker (residential IP). Kwork, Habr Freelance, Weblancer, Freelancehunt и hh.ru отключены с реальными ошибками 403/без публичных карточек. Управление — `/sources`, добавление Telegram-чатов — `/telegram` или бот.

## Управление парсером

В настройках: пауза, количество страниц, все категории, дополнительные запросы, запрос внеочередного запуска, сброс курсоров и последние запуски. В кабинете есть CSV-экспорт лидов.


