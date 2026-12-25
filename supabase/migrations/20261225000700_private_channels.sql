-- A client already joined to a topic can outlive the permission check at join.
-- Give remaining staff a new channel after removal. The prior channel gets
-- one final empty notification so clients can immediately recheck access.
alter table gate.workspaces add column channel_id uuid not null unique default gen_random_uuid();

create or replace function gate.can_listen(topic text) returns boolean language sql stable security definer
set search_path=pg_catalog,gate,pg_temp as $$
 select exists(
   select 1 from memberships m join workspaces w on w.id=m.workspace_id
   where m.user_id=auth.uid() and topic='gate:'||w.channel_id::text
 )
$$;

create or replace function gate.notify_change() returns trigger language plpgsql security definer
set search_path=pg_catalog,gate,pg_temp as $$
declare
  w uuid:=coalesce(new.workspace_id,old.workspace_id);
  channel uuid;
begin
  if tg_table_name='memberships' and tg_op='DELETE' then
    select channel_id into channel from workspaces where id=w for update;
    update workspaces set channel_id=gen_random_uuid() where id=w;
  else
    select channel_id into channel from workspaces where id=w for share;
  end if;
  perform realtime.send('{}'::jsonb,'changed','gate:'||channel::text,true);
  return null;
end $$;
