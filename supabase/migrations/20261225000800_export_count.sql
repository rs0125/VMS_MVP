create or replace function public.gate_history(op text,d jsonb) returns jsonb language plpgsql security definer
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
   -- The export and its audit entry must agree with the count reviewed by staff.
   if d ? 'expectedTotal' and d->>'expectedTotal' is distinct from result->>'total'
     then raise exception 'history_changed'; end if;
   insert into audit_events(workspace_id,actor,action,detail) values(w,m.user_id,op,result->>'total');
 end if;
 return result;
end $$;

