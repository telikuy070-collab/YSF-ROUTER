-- The project is single-user and the lead cabinet is auth-only.
-- Contacts remain inaccessible to anon; authenticated users can read them
-- only through the cabinet. Disable public signups after creating the owner.
grant select on ysf.contacts to authenticated;

create policy "authenticated_read_contacts"
on ysf.contacts
for select
to authenticated
using (true);
