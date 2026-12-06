# Golden set и метрики парсера

Цель — измерять качество движка, а не «на глаз». Golden set — локальный CSV с ручной разметкой; в git его не коммитим (там персональные данные).

## Правила разметки

`label_intent`:

- `demand` — человек ищет услугу/товар/исполнителя: «ищу электрика», «нужен сантехник», «требуется мастер», «куплю», «найму».
- `supply` — предлагает услугу/товар или ищет работу: «предлагаю», «оказываю», «продаю», «сдаю», «ищу работу», «ищу подработку».
- `spam` — дубль, реклама без сути, мусор.
- `ambiguous` — непонятно без контекста.

`label_phone` — в объявлении есть реальный контактный телефон (а не цена/год).
`label_location` — есть город/район/координаты, достаточные для выезда.
`duplicate_of` — UUID лида-оригинала, если это репост/дубль.

## Команды

```bash
# выгрузить до 300 неразмеченных лидов в локальный CSV
npm run eval:export

# залить разметку
npm run eval:import -- eval/golden.local.csv

# текущие метрики
npm run eval:metrics
```

Экспорт и импорт используют `.env.worker.local` и service role, потому что golden set и labels закрыты RLS.

## Целевые метрики

- precision demand ≥ 0.90;
- recall demand ≥ 0.80;
- phone coverage ≥ 0.70;
- location coverage ≥ 0.80;
- duplicate rate < 2%;
- доля `needs_review` — контролируемая, не «свалка».

Пока labeled = 0, quality-метрики равны null; coverage-метрики уже считаются.

## Baseline на 2026-12-05

- 3132 лида, из них 101 demand;
- phone coverage 0.954, location coverage 1.0, detected duplicate share 0.013;
- размечено 17 bootstrap-примеров (нужна ручная проверка);
- label accuracy 0.824, demand recall 1.0, demand precision 1.0 на малой выборке.

Вывод: текущие регулярки плохо отличают demand от supply и «ищу работу». Исправление — Step 2 adapter + Step 3 гибридный классификатор, а не расширение объёма «как есть».
