-- Only the visitor routes can call this function. The previous receipt comes
-- from the scoped HttpOnly cookie. A public gate code alone proves no identity.
create or replace function public.gate_public(op text,d jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,gate,pg_temp as $$
declare
 w workspaces; v visits; hits_count int; bucket_key text;
 secret text:=d->>'receipt'; prior text:=d->>'previous';
begin
 if op='status' then
   select * into v from visits where receipt_digest=secret and (closed_at is null or closed_at>now()-interval '15 minutes');
   if not found then raise exception 'missing_receipt'; end if;
   return jsonb_build_object('property',(select name from workspaces where id=v.workspace_id),
    'reference',v.reference,'status',v.status,'withdrawn',v.withdrawn,
    'instruction',case when v.status='approved' then v.instruction end)
    || case when v.closed_at is not null then jsonb_build_object('expires_at',v.closed_at+interval '15 minutes') else '{}'::jsonb end;
 end if;

 if op='resubmit' then
   -- Copy only the original visitor fields. The random visit UUID is the
   -- stable request key for one replacement, including across different tabs.
   select * into v from visits where receipt_digest=prior and source='gate'
     and reference=d->>'reference' and status='declined' and withdrawn
     and closed_at>now()-interval '15 minutes';
   if not found or prior=secret then raise exception 'conflict'; end if;
   select p.* into w from workspaces p join gate_codes c on c.workspace_id=p.id where p.id=v.workspace_id for share of c;
   if not found then raise exception 'invalid_gate'; end if;
   d:=jsonb_build_object('key',v.id,'client',d->>'client','name',v.name,'purpose',v.purpose,
     'company',v.company,'vehicle',v.vehicle,'reason',v.reason);
 elsif op in ('gate','resume','arrive') then
   select p.* into w from workspaces p join gate_codes c on c.workspace_id=p.id where c.code=d->>'code' for share of c;
   if not found then raise exception 'invalid_gate'; end if;
   if op='gate' then
     return jsonb_build_object('name',w.name,'city',w.city,'instructions',w.instructions);
   end if;
   -- Recheck on submission as a second form may predate the first ticket.
   if exists(select 1 from visits where workspace_id=w.id and receipt_digest=prior and source='gate'
       and (closed_at is null or (withdrawn and closed_at>now()-interval '15 minutes'))) then
     return jsonb_build_object('resume',true);
   end if;
   if op='resume' then return jsonb_build_object('resume',false); end if;
 else
   raise exception 'invalid';
 end if;

 if secret is null or secret !~ '^[a-f0-9]{64}$' or d->>'client' is null then raise exception 'invalid'; end if;
 -- All new requests share the gate and network limits. An exact retry is free.
 perform pg_advisory_xact_lock(hashtextextended(w.id::text||(d->>'key')::uuid::text,0));
 if op='resubmit' and exists(select 1 from visits where workspace_id=w.id and request_key=(d->>'key')::uuid
                            and receipt_digest is distinct from secret) then
   raise exception 'conflict';
 end if;
 if not exists(select 1 from visits where workspace_id=w.id and request_key=(d->>'key')::uuid
                and receipt_digest=secret and source='gate') then
  foreach bucket_key in array array['gate','client:'||(d->>'client')] loop
   insert into rate_limits(workspace_id,bucket,minute) values(w.id,bucket_key,date_trunc('minute',now()))
   on conflict(workspace_id,bucket,minute) do update set hits=rate_limits.hits+1 returning hits into hits_count;
   if hits_count > (case when bucket_key='gate' then 120 else 10 end) then raise exception 'limited'; end if;
  end loop;
 end if;
 v:=register(w.id,d,null,null,secret);
 return jsonb_build_object('reference',v.reference);
end $$;
