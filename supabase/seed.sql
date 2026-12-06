-- Seed YSF Router with the legacy demo data (idempotent by truncating app tables).
truncate table
  ysf.push_send_log,
  ysf.deals,
  ysf.contacts,
  ysf.listings,
  ysf.categories,
  ysf.regions
restart identity cascade;

insert into ysf.categories (id, name, slug, path) values
  (1, 'Авто', 'auto', 'Авто'),
  (2, 'Услуги', 'uslugi', 'Услуги'),
  (3, 'Недвижимость', 'nedvizhimost', 'Недвижимость'),
  (4, 'Перевозки', 'perevozki', 'Перевозки'),
  (5, 'Покупка/продажа', 'pokupka-prodazha', 'Покупка/продажа'),
  (6, 'Ремонт', 'remont', 'Ремонт'),
  (7, 'Строительство', 'stroitelstvo', 'Строительство'),
  (8, 'Красота', 'krasota', 'Красота'),
  (9, 'Образование', 'obrazovanie', 'Образование'),
  (10, 'Медицина', 'meditsina', 'Медицина'),
  (11, 'Техника', 'tekhnika', 'Техника'),
  (12, 'Животные', 'zhivotnye', 'Животные'),
  (13, 'Работа', 'rabota', 'Работа'),
  (14, 'Прочее', 'prochee', 'Прочее')
on conflict (id) do nothing;

insert into ysf.regions (id, parent_id, name, type, path) values
  (1, null, 'Баткенская область', 'region', 'Баткенская область'),
  (2, null, 'Джалал-Абадская область', 'region', 'Джалал-Абадская область'),
  (3, null, 'Иссык-Кульская область', 'region', 'Иссык-Кульская область'),
  (5, null, 'Нарынская область', 'region', 'Нарынская область'),
  (6, null, 'Ошская область', 'region', 'Ошская область'),
  (7, null, 'Таласская область', 'region', 'Таласская область'),
  (8, null, 'Чуйская область', 'region', 'Чуйская область'),
  (9, null, 'Бишкек', 'city', 'Бишкек'),
  (10, null, 'Ош', 'city', 'Ош'),
  (11, 1, 'Баткен', 'city', 'Баткенская область / Баткен'),
  (12, 2, 'Майли-Сай', 'city', 'Джалал-Абадская область / Майли-Сай'),
  (13, 3, 'Балыкчы', 'city', 'Иссык-Кульская область / Балыкчы'),
  (14, 3, 'Каракол', 'city', 'Иссык-Кульская область / Каракол'),
  (15, 5, 'Нарын', 'city', 'Нарынская область / Нарын'),
  (16, 6, 'Узген', 'city', 'Ошская область / Узген'),
  (17, 2, 'Жалал-Абад', 'city', 'Джалал-Абадская область / Жалал-Абад'),
  (18, 7, 'Талас', 'city', 'Таласская область / Талас'),
  (19, 8, 'Кара-Балта', 'city', 'Чуйская область / Кара-Балта'),
  (20, 8, 'Кант', 'city', 'Чуйская область / Кант'),
  (21, 8, 'Токмок', 'city', 'Чуйская область / Токмок'),
  (22, 9, 'Ленинский район', 'district', 'Бишкек / Ленинский район'),
  (23, 9, 'Октябрьский район', 'district', 'Бишкек / Октябрьский район'),
  (24, 9, 'Первомайский район', 'district', 'Бишкек / Первомайский район'),
  (25, 9, 'Свердловский район', 'district', 'Бишкек / Свердловский район'),
  (26, 10, 'Центр', 'district', 'Ош / Центр')
on conflict (id) do nothing;

select setval(pg_get_serial_sequence('ysf.categories', 'id'), (select max(id) from ysf.categories));
select setval(pg_get_serial_sequence('ysf.regions', 'id'), (select max(id) from ysf.regions));

insert into ysf.listings
  (id, type, source, url, content_hash, raw_text, category_id, region_id, city, district,
   is_nearby, is_remote, published_at, time_source, status, version, raw)
values
  ('07a9b8b5-99d7-4a3a-84ae-402c2bd989ba', 'demand', 'lalafo',
   'https://lalafo.kg/ads/12345', 'hash1',
   'Ищу сантехника для замены смесителя. Нужен мастер на завтра, Бишкек, Ленинский район. Цена договорная.',
   2, 9, 'Бишкек', 'Ленинский район', true, false,
   now() - interval '6 hours', 'imported', 'active', 1, '{"mock": true}'::jsonb),
  ('45da67c0-bdf2-4c0e-9faf-52dfbf012f91', 'demand', 'lalafo',
   'https://lalafo.kg/ads/12346', 'hash2',
   'Ищу электрика — прокладка кабеля. Перетянуть кабель в квартире 50м, Ош, Центр. Свои инструменты.',
   2, 10, 'Ош', 'Центр', true, false,
   now() - interval '7 hours', 'imported', 'active', 1, '{"mock": true}'::jsonb),
  ('94a66e54-b3d2-4c42-a229-84a868028ac8', 'supply', 'lalafo',
   'https://lalafo.kg/ads/12347', 'hash3',
   'Продам автомобиль Toyota Camry 2018. Состояние отличное, пробег 80000км, Бишкек. Цена 1.2 млн сом.',
   1, 9, 'Бишкек', 'Октябрьский район', false, true,
   now() - interval '8 hours', 'imported', 'active', 1, '{"mock": true}'::jsonb)
on conflict (id) do nothing;

update ysf.listings set geom = st_setsrid(st_makepoint(74.5698, 42.8746), 4326)::geography
where id = '07a9b8b5-99d7-4a3a-84ae-402c2bd989ba';
update ysf.listings set geom = st_setsrid(st_makepoint(72.7985, 40.5139), 4326)::geography
where id = '45da67c0-bdf2-4c0e-9faf-52dfbf012f91';
update ysf.listings set geom = st_setsrid(st_makepoint(74.5900, 42.8600), 4326)::geography
where id = '94a66e54-b3d2-4c42-a229-84a868028ac8';

insert into ysf.fetch_queue (source, url, status, priority)
values ('lalafo', 'https://lalafo.kg/api/search/v3/feed', 'pending', 10)
on conflict (source, url) do update set status = 'pending', next_run_at = now();

insert into ysf.source_state (source, token_bucket, last_call)
values ('lalafo', 10, now())
on conflict (source) do update set token_bucket = 10, last_call = now();
