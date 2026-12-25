-- Enforce required fields on direct staff RPCs too. Existing audit entries stay intact.
alter table gate.visit_events add constraint required_staff_note
 check (action not in ('cancel','correct') or coalesce(note,'') ~ '[^[:space:]]') not valid;
alter table gate.visits add constraint required_arrival_details
 check (name ~ '[^[:space:]]'
    and (purpose not in ('delivery','pickup','contractor') or company ~ '[^[:space:]]')
    and (purpose not in ('delivery','pickup') or vehicle ~ '[^[:space:]]')
    and (purpose not in ('meeting','other') or reason ~ '[^[:space:]]')) not valid;
alter table gate.vendor_passes add constraint valid_vendor_details
 check (name ~ '[^[:space:]]' and company ~ '[^[:space:]]'
    and isfinite(starts) and isfinite(ends)) not valid;
alter table gate.workspaces add constraint required_property_details
 check (name ~ '[^[:space:]]' and city ~ '[^[:space:]]' and street ~ '[^[:space:]]') not valid;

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
 -- Serialize concurrent submissions with the same key before charging the shared
 -- buckets. Only an exact credential pair can recover an existing request.
 -- register still checks the original fields, source, and receipt expiry.
 perform pg_advisory_xact_lock(hashtextextended(w.id::text||(d->>'key')::uuid::text,0));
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

