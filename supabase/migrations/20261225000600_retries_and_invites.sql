-- Invalidate older pending links for staff who already have access.
delete from gate.invites i using gate.memberships m
where i.workspace_id=m.workspace_id and i.email=m.email;

create function gate.check_pending_invite() returns trigger language plpgsql
set search_path=pg_catalog,gate,pg_temp as $$
begin
  if exists(select 1 from memberships where workspace_id=new.workspace_id and email=new.email)
    then raise exception 'already_on_team'; end if;
  return null;
end $$;
revoke all on function gate.check_pending_invite() from public,anon,authenticated,service_role;
create trigger check_pending_invite after insert or update on gate.invites
for each row execute function gate.check_pending_invite();

create or replace function gate.register(w uuid,d jsonb,staff gate.memberships,pass gate.vendor_passes,receipt text)
returns gate.visits language plpgsql set search_path=pg_catalog,gate,pg_temp as $$
declare
 v visits; k uuid:=(d->>'key')::uuid;
 src text:=case when pass.id is not null then 'pass' when staff.id is not null then 'staff' else 'gate' end;
begin
 if k is null then raise exception 'invalid'; end if;
 perform pg_advisory_xact_lock(hashtextextended(w::text||k::text,0));
 select * into v from visits where workspace_id=w and request_key=k;
 if found then
   if v.source<>src or v.creator is distinct from staff.user_id or v.pass_id is distinct from pass.id
     or (src='gate' and v.receipt_digest is not null and v.receipt_digest is distinct from receipt) then raise exception 'invalid'; end if;
   if src='gate' and (v.receipt_digest is null or v.closed_at<=now()-interval '15 minutes') then raise exception 'missing_receipt'; end if;
   if (v.name,v.purpose,v.company,v.vehicle,v.reason) is distinct from
      (trim(d->>'name'),d->>'purpose',trim(d->>'company'),trim(d->>'vehicle'),trim(d->>'reason'))
   then raise exception 'request_changed'; end if;
   return v;
 end if;
 if src='pass' and exists(select 1 from visits where workspace_id=w and pass_id=pass.id and closed_at is null)
 then raise exception 'invalid_pass'; end if;
 insert into visits(workspace_id,request_key,receipt_digest,source,creator,pass_id,name,company,vehicle,purpose,reason,
                    status,approved_at,approver)
 values(w,k,receipt,src,staff.user_id,pass.id,trim(d->>'name'),trim(d->>'company'),trim(d->>'vehicle'),d->>'purpose',trim(d->>'reason'),
  case when src='pass' then 'approved' else 'waiting' end,case when src='pass' then now() end,
  case when src='pass' then staff.email end) returning * into v;
 insert into visit_events(workspace_id,visit_id,action,actor,actor_id)
 values(w,v.id,case when src='pass' then 'pass approval' else 'request' end,staff.email,staff.user_id);
 return v;
end $$;

-- Only the Next.js visitor routes have this grant. The client never supplies a workspace.
create or replace function public.gate_public(op text,d jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,gate,pg_temp as $$
declare w workspaces; v visits; hits_count int; bucket_key text; secret text:=d->>'receipt';
begin
 if op='status' then
   select * into v from visits where receipt_digest=secret and (closed_at is null or closed_at>now()-interval '15 minutes');
   if not found then raise exception 'missing_receipt'; end if;
   return jsonb_build_object('property',(select name from workspaces where id=v.workspace_id),
    'reference',v.reference,'status',v.status,'withdrawn',v.withdrawn,
    'instruction',case when v.status='approved' then v.instruction end)
    || case when v.closed_at is not null then jsonb_build_object('expires_at',v.closed_at+interval '15 minutes') else '{}'::jsonb end;
 end if;
 select p.* into w from workspaces p join gate_codes c on c.workspace_id=p.id where c.code=d->>'code' for share of c;
 if not found then raise exception 'invalid_gate'; end if;
 if op='gate' then
   return jsonb_build_object('name',w.name,'city',w.city,'instructions',w.instructions);
 end if;
 if op<>'arrive' or secret is null or secret !~ '^[a-f0-9]{64}$' or d->>'client' is null then raise exception 'invalid'; end if;
 foreach bucket_key in array array['gate','client:'||(d->>'client')] loop
  insert into rate_limits(workspace_id,bucket,minute) values(w.id,bucket_key,date_trunc('minute',now()))
  on conflict(workspace_id,bucket,minute) do update set hits=rate_limits.hits+1 returning hits into hits_count;
  if hits_count > (case when bucket_key='gate' then 120 else 10 end) then raise exception 'limited'; end if;
 end loop;
 v:=register(w.id,d,null,null,secret);
 return jsonb_build_object('reference',v.reference);
end $$;

