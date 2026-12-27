-- Only for local or dedicated Supabase. Never replace a pre-existing job.
create extension if not exists pg_cron;
do $$
begin
 if exists (select 1 from cron.job where jobname = 'VMS_MVP_retention') then
   raise exception 'VMS_MVP_retention already exists';
 end if;
 perform cron.schedule('VMS_MVP_retention','15 4 * * *','select vms_mvp.cleanup()');
end $$;
