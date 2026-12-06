-- RLS / Security Checklist SQL Tests
-- Run these against the database to verify security model

-- 1. Verify ysf schema exists and has correct extensions
SELECT schema_name FROM information_schema.schemata WHERE schema_name = 'ysf';

-- 2. Verify extensions are installed
SELECT extname FROM pg_extension WHERE extname IN ('postgis', 'pg_trgm', 'vector', 'pgcrypto', 'pg_cron', 'pg_net');

-- 3. Verify tables exist in ysf schema
SELECT table_name FROM information_schema.tables WHERE table_schema = 'ysf' AND table_type = 'BASE TABLE';

-- 4. Verify RLS is enabled on all ysf tables
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'ysf';

-- 5. Verify RLS policies exist
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'ysf';

-- 6. Verify anon/auth cannot access contacts
SET ROLE anon;
SELECT * FROM ysf.contacts LIMIT 1; -- Should error: permission denied
RESET ROLE;

SET ROLE authenticated;
SELECT * FROM ysf.contacts LIMIT 1; -- Should error: permission denied
RESET ROLE;

-- 7. Verify anon/auth can SELECT active listings only
SET ROLE anon;
SELECT count(*) FROM ysf.listings WHERE status = 'active'; -- Should work
SELECT count(*) FROM ysf.listings WHERE status = 'closed'; -- Should return 0 (RLS filters)
RESET ROLE;

-- 8. Verify anon/auth can SELECT categories/regions
SET ROLE anon;
SELECT count(*) FROM ysf.categories; -- Should work
SELECT count(*) FROM ysf.regions; -- Should work
RESET ROLE;

-- 9. Verify deals RLS: users only see own deals
-- (Requires two test users - run manually)
-- SET ROLE authenticated; -- as user1
-- INSERT INTO ysf.deals (demand_id, owner_id) VALUES ('...', auth.uid()); -- Should work
-- SELECT * FROM ysf.deals; -- Should only show user1's deals
-- RESET ROLE;

-- 10. Verify push_subscriptions RLS: users only see own subscriptions
-- SET ROLE authenticated; -- as user1
-- INSERT INTO ysf.push_subscriptions (endpoint, keys, user_id) VALUES ('...', '{}', auth.uid()); -- Should work
-- SELECT * FROM ysf.push_subscriptions; -- Should only show user1's subscriptions
-- RESET ROLE;

-- 11. Verify service_role has full access
SET ROLE service_role;
SELECT * FROM ysf.contacts LIMIT 1; -- Should work
SELECT * FROM ysf.fetch_queue LIMIT 1; -- Should work
SELECT * FROM ysf.fetch_log LIMIT 1; -- Should work
SELECT * FROM ysf.source_state LIMIT 1; -- Should work
SELECT * FROM ysf.app_settings LIMIT 1; -- Should work
RESET ROLE;

-- 12. Verify PostgREST exposes ysf schema
SELECT setting FROM pg_settings WHERE name = 'pgrst.db_schemas';

-- 13. Verify unique constraints on deals
-- (Should allow one deal per demand without supply)
-- (Should allow one deal per demand+supply pair)

-- 14. Verify indexes exist
SELECT indexname, tablename FROM pg_indexes WHERE schemaname = 'ysf';

-- 15. Verify no public views exist for ysf tables
SELECT viewname FROM pg_views WHERE schemaname = 'public' AND definition LIKE '%ysf.%';

-- 16. Verify contacts are not accessible via public schema
SELECT * FROM information_schema.tables WHERE table_schema = 'public' AND table_name LIKE '%contact%';

-- 17. Verify function security definer for RPCs
SELECT proname, prosecdef FROM pg_proc WHERE pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'ysf');

-- Expected results summary:
-- All tables in ysf have RLS enabled (rowsecurity = true)
-- anon/auth have SELECT on categories, regions, listings(active only)
-- anon/auth have NO policies on contacts, fetch_queue, fetch_log, source_state, app_settings, push_send_log
-- authenticated has ALL on deals, push_subscriptions with owner_id/user_id = auth.uid()
-- service_role has ALL on all ysf objects
-- pgrst.db_schemas includes 'ysf'
-- No public views exposing ysf data