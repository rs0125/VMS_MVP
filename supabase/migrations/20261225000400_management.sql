create function public.gate_passes(op text,d jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,gate,pg_temp as $$
declare
 m memberships:=actor(case when op in ('use_pass','check_pass') then 'guard' else 'manager' end);
 w uuid:=m.workspace_id; p vendor_passes; v visits; today date;
begin
 select (now() at time zone timezone)::date into today from workspaces where id=w;
 case op
 when 'passes' then
   return coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from vendor_passes t where workspace_id=w),'[]');
 when 'issue_pass' then
   insert into vendor_passes(workspace_id,name,company,vehicle,starts,ends,issuer)
   values(w,trim(d->>'name'),trim(d->>'company'),trim(d->>'vehicle'),(d->>'starts')::date,(d->>'ends')::date,m.email)
   returning * into p;
 when 'revoke_pass' then
   update vendor_passes set revoked_at=now() where workspace_id=w and id=(d->>'id')::uuid and revoked_at is null returning * into p;
   if not found then raise exception 'invalid_pass'; end if;
   with cancelled as (
    update visits set status='cancelled',closed_at=now(),version=version+1
    where workspace_id=w and pass_id=p.id and status='approved' returning id
   )
   insert into visit_events(workspace_id,visit_id,action,actor,actor_id,note)
   select w,id,'cancel',m.email,m.user_id,'Pass revoked' from cancelled;
 when 'check_pass','use_pass' then
   select * into p from vendor_passes where workspace_id=w and code=d->>'code'
    and revoked_at is null and today between starts and ends for update;
   if not found then raise exception 'invalid_pass'; end if;
   if op='check_pass' then
     if exists(select 1 from visits where workspace_id=w and pass_id=p.id and closed_at is null)
      then raise exception 'invalid_pass'; end if;
     return to_jsonb(p)-'issuer';
   end if;
   v:=register(w,jsonb_build_object('key',d->>'key','name',p.name,'company',p.company,'vehicle',p.vehicle,
     'purpose','contractor','reason','Recurring vendor'),m,p,null);
   return jsonb_build_object('reference',v.reference);
 else raise exception 'invalid';
 end case;
 insert into audit_events(workspace_id,actor,action,detail) values(w,m.user_id,op,p.id::text);
 return to_jsonb(p);
end $$;

create function public.gate_history(op text,d jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,gate,pg_temp as $$
declare
 m memberships:=actor('manager'); w uuid:=m.workspace_id; zone text; property_name text;
 first_day date; last_day date; needle text:=lower(trim(coalesce(d->>'search','')));
 offset_rows bigint:=greatest(0,(d->>'page')::bigint-1)*20; result jsonb;
begin
 select name,timezone into property_name,zone from workspaces where id=w;
 if op='events' then
  return coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at,e.id)
   from visit_events e where workspace_id=w and visit_id=(d->>'id')::uuid),'[]');
 end if;
 if op not in ('history','export') then raise exception 'invalid'; end if;
 first_day:=coalesce(nullif(d->>'from','')::date,(now() at time zone zone)::date);
 last_day:=coalesce(nullif(d->>'to','')::date,first_day);
 if first_day>last_day then raise exception 'invalid'; end if;
 with matching as (
  select v.* from visits v where workspace_id=w and closed_at is not null
  and requested_at>=first_day::timestamp at time zone zone
  and requested_at<(last_day+1)::timestamp at time zone zone
  and (coalesce(d->>'outcome','')='' or status=d->>'outcome')
  and (coalesce(d->>'purpose','')='' or purpose=d->>'purpose')
  and (needle='' or strpos(lower(concat_ws(' ',name,company,vehicle,reference)),needle)>0)
 ), page as (
  select * from matching order by requested_at desc,id desc
   limit (case when op='history' then 20 end) offset (case when op='history' then offset_rows else 0 end)
 )
 select jsonb_build_object('total',(select count(*) from matching),'property',property_name,'timezone',zone,
 'rows',coalesce((select jsonb_agg(to_jsonb(t)-'request_key'-'receipt_digest' order by requested_at desc,id desc) from page t),'[]'))
 into result;
 if op='export' then
   insert into audit_events(workspace_id,actor,action,detail) values(w,m.user_id,op,result->>'total');
 end if;
 return result;
end $$;

create function gate.cleanup() returns void language plpgsql security definer
set search_path=pg_catalog,gate,pg_temp as $$
begin
 delete from visits v using workspaces w where v.workspace_id=w.id and v.closed_at < now()-make_interval(days=>w.retention);
 update visits set receipt_digest=null where receipt_digest is not null and closed_at<=now()-interval '15 minutes';
 delete from invites where expires_at<=now();
 delete from rate_limits where minute<now()-interval '2 minutes';
end $$;
revoke all on function gate.cleanup(), public.gate_passes(text,jsonb),public.gate_history(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.gate_passes(text,jsonb),public.gate_history(text,jsonb) to authenticated;
