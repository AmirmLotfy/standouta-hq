-- Bring over what the earlier app had prepared for each prospect (app.prospect_workspaces):
-- the English and Arabic first-email drafts, and the proposed scope note. Read-only on the app schema.
-- Safe to run more than once.
set search_path to hq, public;

insert into research (prospect_id, notes, language)
select p.id, nullif(w.data->>'proposedScope', ''), 'en'
from app.prospect_workspaces w join prospects p on p.source = 'earlier-app' and p.source_id = w.prospect_id::text
where coalesce(w.data->>'proposedScope', '') <> ''
on conflict (prospect_id) do update set notes = coalesce(research.notes, excluded.notes);

insert into emails (prospect_id, direction, subject, body, status, step, ai_model, created_at)
select p.id, 'out', d.value->>'subject', d.value->>'body', 'draft', 0, 'earlier-app:' || d.key, w.updated_at
from app.prospect_workspaces w
join prospects p on p.source = 'earlier-app' and p.source_id = w.prospect_id::text
cross join lateral jsonb_each(coalesce(w.data->'drafts', '{}')) d
where coalesce(d.value->>'body', '') <> ''
  and not exists (select 1 from emails e where e.prospect_id = p.id and e.ai_model = 'earlier-app:' || d.key);
