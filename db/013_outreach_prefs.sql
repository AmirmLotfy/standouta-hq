-- Each person's own settings for writing to prospects and for the prospects list (Settings page).
-- Keys used by the app (lib/outreach.ts prefsOf): email_language, tone, sign_name_ar, sign_title_ar, writer_notes,
-- auto_follow_up, list_view, hide_finished.
alter table members add column if not exists prefs jsonb not null default '{}'::jsonb;

-- Start each person on the language they have used most in first emails so far.
update members m set prefs = m.prefs || jsonb_build_object('email_language', x.lang)
from (
  select e.sender_id,
    case when count(*) filter (where length(regexp_replace(coalesce(e.subject, '') || coalesce(e.body, ''), '[^؀-ۿ]', '', 'g'))
                                    > length(regexp_replace(coalesce(e.subject, '') || coalesce(e.body, ''), '[^A-Za-z]', '', 'g'))) * 2 >= count(*)
         then 'ar' else 'en' end as lang
  from emails e
  where e.step = 0 and e.direction = 'out' and e.status = 'sent' and e.sender_id is not null
  group by e.sender_id
) x
where x.sender_id = m.user_id and not (m.prefs ? 'email_language');

-- Follow-ups used to be written in the research form's language, not the language of the email that went out.
-- Mark the queued ones whose language differs from their first email, so the next sync rewrites them before they go.
alter table emails add column if not exists lang_fix boolean not null default false;

with first as (
  select distinct on (prospect_id) prospect_id,
    case when length(regexp_replace(coalesce(subject, '') || coalesce(body, ''), '[^؀-ۿ]', '', 'g'))
            > length(regexp_replace(coalesce(subject, '') || coalesce(body, ''), '[^A-Za-z]', '', 'g')) then 'ar' else 'en' end as lang
  from emails where step = 0 and direction = 'out' and status = 'sent'
  order by prospect_id, sent_at desc nulls last
)
update emails e set lang_fix = true
from first f
where e.prospect_id = f.prospect_id and e.status = 'scheduled' and e.step > 0
  and f.lang <> case when length(regexp_replace(coalesce(e.body, ''), '[^؀-ۿ]', '', 'g'))
                       > length(regexp_replace(coalesce(e.body, ''), '[^A-Za-z]', '', 'g')) then 'ar' else 'en' end;
