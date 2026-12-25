-- Authorize receive only. Clients cannot publish through this policy.
create function gate.can_listen(topic text) returns boolean language sql stable security definer
set search_path=pg_catalog,gate,pg_temp as $$
 select exists(select 1 from memberships where user_id=auth.uid() and topic='gate:'||workspace_id::text)
$$;
revoke all on function gate.can_listen(text) from public,anon,authenticated,service_role;
grant execute on function gate.can_listen(text) to authenticated;
create policy gate_receive on realtime.messages for select to authenticated
using(extension='broadcast' and gate.can_listen((select realtime.topic())));

create function gate.notify_change() returns trigger language plpgsql security definer
set search_path=pg_catalog,gate,pg_temp as $$
begin
 perform realtime.send('{}'::jsonb,'changed','gate:'||coalesce(new.workspace_id,old.workspace_id)::text,true);
 return null;
end $$;
revoke all on function gate.notify_change() from public,anon,authenticated,service_role;
create trigger visits_changed after insert or update on gate.visits for each row execute function gate.notify_change();
create trigger staff_changed after update or delete on gate.memberships for each row execute function gate.notify_change();
