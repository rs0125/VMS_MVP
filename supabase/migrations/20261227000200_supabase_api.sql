-- Local or dedicated Supabase only. Shared WAG databases use the private core alone.
alter table vms_mvp."VMS_MVP_memberships" add foreign key (user_id) references auth.users;

-- PostgREST callers cannot choose their identity or claim another user's email.
create function public.vms_mvp_account(op text,d jsonb) returns jsonb
language sql security definer set search_path=pg_catalog,pg_temp as $$
 select vms_mvp.account(op,d,auth.uid(),
   (select email from auth.users where id=auth.uid() and email_confirmed_at is not null))
$$;
create function public.vms_mvp_visits(op text,d jsonb) returns jsonb
language sql security definer set search_path=pg_catalog,pg_temp as $$
 select vms_mvp.visits(op,d,auth.uid())
$$;
create function public.vms_mvp_history(op text,d jsonb) returns jsonb
language sql security definer set search_path=pg_catalog,pg_temp as $$
 select vms_mvp.history(op,d,auth.uid())
$$;
create function public.vms_mvp_passes(op text,d jsonb) returns jsonb
language sql security definer set search_path=pg_catalog,pg_temp as $$
 select vms_mvp.passes(op,d,auth.uid())
$$;
create function public.vms_mvp_public(op text,d jsonb) returns jsonb
language sql security definer set search_path=pg_catalog,pg_temp as $$
 select vms_mvp.visitor(op,d)
$$;

revoke all on function public.vms_mvp_account(text,jsonb), public.vms_mvp_history(text,jsonb),
 public.vms_mvp_visits(text,jsonb), public.vms_mvp_passes(text,jsonb), public.vms_mvp_public(text,jsonb)
 from public, anon, authenticated, service_role;
grant execute on function public.vms_mvp_account(text,jsonb), public.vms_mvp_history(text,jsonb),
 public.vms_mvp_visits(text,jsonb), public.vms_mvp_passes(text,jsonb) to authenticated;
grant execute on function public.vms_mvp_public(text,jsonb) to service_role;

-- A client already joined to a topic can outlive the permission check at join.
-- Give remaining staff a new channel after removal. The prior channel gets
-- one final empty notification so clients can immediately recheck access.
create function vms_mvp.can_listen(topic text) returns boolean language sql stable security definer
set search_path=pg_catalog,vms_mvp,pg_temp as $$
 select exists(
   select 1 from "VMS_MVP_memberships" m join "VMS_MVP_workspaces" w on w.id=m.workspace_id
   where m.user_id=auth.uid() and topic='VMS_MVP:'||w.channel_id::text
 )
$$;
revoke all on function vms_mvp.can_listen(text) from public,anon,authenticated,service_role;
grant execute on function vms_mvp.can_listen(text) to authenticated;
create policy vms_mvp_receive on realtime.messages for select to authenticated
using(extension='broadcast' and vms_mvp.can_listen((select realtime.topic())));
create function vms_mvp.notify_change() returns trigger language plpgsql security definer
set search_path=pg_catalog,vms_mvp,pg_temp as $$
declare
  w uuid:=coalesce(new.workspace_id,old.workspace_id);
  channel uuid;
begin
  if tg_table_name='VMS_MVP_memberships' and tg_op='DELETE' then
    select channel_id into channel from "VMS_MVP_workspaces" where id=w for update;
    update "VMS_MVP_workspaces" set channel_id=gen_random_uuid() where id=w;
  else
    select channel_id into channel from "VMS_MVP_workspaces" where id=w for share;
  end if;
  perform realtime.send('{}'::jsonb,'changed','VMS_MVP:'||channel::text,true);
  return null;
end $$;
revoke all on function vms_mvp.notify_change() from public,anon,authenticated,service_role;
create trigger visits_changed after insert or update on vms_mvp."VMS_MVP_visits" for each row execute function vms_mvp.notify_change();
create trigger staff_changed after update or delete on vms_mvp."VMS_MVP_memberships" for each row execute function vms_mvp.notify_change();
