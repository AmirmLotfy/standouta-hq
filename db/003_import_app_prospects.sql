-- Copy the researched prospects from the earlier prospecting app (schema app) into HQ.
-- Read-only on app.prospects. Safe to run more than once: existing domains are skipped.
set search_path to hq, public;

insert into prospects (company, website, domain, industry, city, country, emails, whatsapp, suggested_services, main_pain, legacy_notes,
                       consent, do_not_contact, stage, source, source_id, created_at)
select
  coalesce(nullif(data->>'company',''), company_key),
  nullif(data->>'website',''),
  lower(company_key),
  nullif(data->>'industry',''),
  nullif(data->>'city',''),
  'SA',
  case when coalesce(data->>'email','') ~ '@' then array[lower(data->>'email')] else '{}' end,
  nullif(data->>'whatsapp',''),
  array(select case r when 'websites' then 'Website design & development' when 'marketing-consulting' then 'Marketing strategy' else r end
        from jsonb_array_elements_text(coalesce(data->'recommendations','[]')) r),
  nullif(data->>'mainPain',''),
  nullif(data->>'notes',''),
  coalesce(nullif(data->>'consent',''), 'unknown'),
  stopped,
  case when stopped is not null then 'lost' else 'new' end,
  'earlier-app',
  id::text,
  created_at
from app.prospects
on conflict (domain) do nothing;

insert into contacts (prospect_id, name, title, email, is_primary)
select p.id, a.data->>'contactName', nullif(a.data->>'contactRole',''), nullif(lower(a.data->>'email'),''), true
from app.prospects a join prospects p on p.source = 'earlier-app' and p.source_id = a.id::text
where coalesce(a.data->>'contactName','') <> ''
  and not exists (select 1 from contacts c where c.prospect_id = p.id);
