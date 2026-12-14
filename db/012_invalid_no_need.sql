-- Two more closing stages for prospects that aren't worth outreach (Amir asked for both on 2026-12-14):
--   invalid = the details we hold are wrong, or the company no longer exists (invalid_reason says which)
--   no_need = the company is doing well already and doesn't need our services
alter table prospects drop constraint if exists prospects_stage_check;
alter table prospects add constraint prospects_stage_check
  check (stage in ('new','researched','contacted','follow_up','replied','meeting','proposal','won','lost','no_reply','invalid','no_need'));
alter table prospects add column if not exists invalid_reason text;
alter table prospects drop constraint if exists prospects_invalid_reason_check;
alter table prospects add constraint prospects_invalid_reason_check check (invalid_reason in ('wrong_data','closed'));
