create table gate.vendor_passes (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references gate.workspaces,
 name text not null check(length(name) between 1 and 100), company text not null check(length(company) between 1 and 100),
 vehicle text not null default '' check(length(vehicle)<=30),
 starts date not null, ends date not null check(ends>=starts),
 code text unique not null default replace(gen_random_uuid()::text,'-',''),
 issuer text not null, created_at timestamptz not null default now(), revoked_at timestamptz,
 unique(workspace_id,id)
);
create table gate.visits (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references gate.workspaces,
 reference text not null default upper(left(gen_random_uuid()::text,8)),
 request_key uuid not null, receipt_digest text unique, version int not null default 1,
 name text not null check(length(name) between 1 and 100),
 purpose text not null check(purpose in ('delivery','pickup','contractor','meeting','other')),
 company text not null check(length(company)<=100), vehicle text not null check(length(vehicle)<=30),
 reason text not null check(length(reason)<=120), source text not null check(source in ('gate','staff','pass')),
 pass_id uuid, creator uuid, status text not null default 'waiting'
 check(status in ('waiting','approved','on_site','declined','cancelled','checked_out')),
 instruction text check(length(instruction)<=160), withdrawn boolean not null default false,
 requested_at timestamptz not null default now(), approved_at timestamptz, entered_at timestamptz,
 exited_at timestamptz, closed_at timestamptz,
 approver text, entry_staff text, exit_staff text,
 check(purpose not in ('delivery','pickup','contractor') or company<>''),
 check(purpose not in ('delivery','pickup') or vehicle<>''),
 check(purpose not in ('meeting','other') or reason<>''),
 check((status in ('declined','cancelled','checked_out'))=(closed_at is not null)),
 unique(workspace_id,reference), unique(workspace_id,request_key), unique(workspace_id,id),
 foreign key(workspace_id,pass_id) references gate.vendor_passes(workspace_id,id)
);
create index live_queue on gate.visits(workspace_id,status,requested_at);
create index history on gate.visits(workspace_id,requested_at desc) where closed_at is not null;
create unique index one_active_pass on gate.visits(workspace_id,pass_id) where pass_id is not null and closed_at is null;
create table gate.visit_events (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null, visit_id uuid not null,
 action text not null, actor text, actor_id uuid, note text check(length(note)<=500), instruction text,
 created_at timestamptz not null default now(),
 foreign key(workspace_id,visit_id) references gate.visits(workspace_id,id) on delete cascade
);
create index trail on gate.visit_events(workspace_id,visit_id,created_at);
create table gate.rate_limits (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references gate.workspaces,
 bucket text not null, minute timestamptz not null, hits int not null default 1,
 unique(workspace_id,bucket,minute)
);
alter table gate.vendor_passes enable row level security;
alter table gate.visits enable row level security;
alter table gate.visit_events enable row level security;
alter table gate.rate_limits enable row level security;

create function gate.register(w uuid,d jsonb,staff gate.memberships,pass gate.vendor_passes,receipt text)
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
     or v.receipt_digest is distinct from receipt then raise exception 'invalid'; end if;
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
create function public.gate_public(op text,d jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,gate,pg_temp as $$
declare w workspaces; v visits; hits_count int; bucket_key text; secret text:=d->>'receipt';
begin
 if op='status' then
   select * into v from visits where receipt_digest=secret and (closed_at is null or closed_at>now()-interval '15 minutes');
   if not found then raise exception 'missing_receipt'; end if;
   return jsonb_build_object('property',(select name from workspaces where id=v.workspace_id),
    'reference',v.reference,'status',v.status,'withdrawn',v.withdrawn,
    'instruction',case when v.status='approved' then v.instruction end);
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

create function public.gate_visits(op text,d jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,gate,pg_temp as $$
declare
 m memberships:=actor(); w uuid:=m.workspace_id; v visits; next_status text; note text:=nullif(trim(d->>'note'),'');
 msg text:=nullif(trim(d->>'instruction'),'');
begin
 if op='queue' then
   return coalesce((select jsonb_agg(to_jsonb(q)-'receipt_digest'-'request_key' order by requested_at,id)
    from visits q where workspace_id=w and closed_at is null),'[]');
 elsif op='manual' then
   v:=register(w,d,m,null,null);
   return jsonb_build_object('reference',v.reference);
 end if;
 if op in ('approve','decline','revoke','correct') and m.role='guard' then raise exception 'forbidden'; end if;
 select * into v from visits where workspace_id=w and id=(d->>'id')::uuid for update;
 if not found then raise exception 'forbidden'; end if;
 if op='correct' then
   if note is null then raise exception 'invalid'; end if;
   insert into visit_events(workspace_id,visit_id,action,actor,actor_id,note) values(w,v.id,op,m.email,m.user_id,note);
   return '{}'::jsonb;
 end if;
 if v.version is distinct from (d->>'version')::int or v.status is distinct from d->>'status' then raise exception 'conflict'; end if;
 next_status:=case
   when op='approve' and v.status='waiting' then 'approved'
   when op='decline' and v.status='waiting' then 'declined'
   when op='revoke' and v.status='approved' then 'declined'
   when op='cancel' and v.status in ('waiting','approved') and note is not null then 'cancelled'
   when op='enter' and v.status='approved' then 'on_site'
   when op='checkout' and v.status='on_site' then 'checked_out'
 end;
 if next_status is null then raise exception 'invalid'; end if;
 update visits set status=next_status,version=version+1,
   withdrawn=op='revoke', instruction=case when op='approve' then msg else instruction end,
   approved_at=case when op='approve' then now() else approved_at end,
   approver=case when op='approve' then m.email else approver end,
   entered_at=case when op='enter' then now() else entered_at end,
   entry_staff=case when op='enter' then m.email else entry_staff end,
   exited_at=case when op='checkout' then now() end,
   exit_staff=case when op='checkout' then m.email end,
   closed_at=case when next_status in ('declined','checked_out','cancelled') then now() end
 where workspace_id=w and id=v.id;
 insert into visit_events(workspace_id,visit_id,action,actor,actor_id,note,instruction)
 values(w,v.id,op,m.email,m.user_id,note,case when op='approve' then msg end);
 return jsonb_build_object('status',next_status);
end $$;
revoke all on function public.gate_public(text,jsonb), public.gate_visits(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.gate_public(text,jsonb) to service_role;
grant execute on function public.gate_visits(text,jsonb) to authenticated;
revoke execute on all functions in schema gate from public,anon,authenticated,service_role;
