-- Private data, callable only through the explicitly granted API functions.
create schema vms_mvp;
revoke all on schema vms_mvp from public, anon, authenticated, service_role;

create table vms_mvp."VMS_MVP_workspaces" (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 1 and 100),
 street text not null check(length(street) between 1 and 160),
 city text not null check(length(city) between 1 and 80),
 state text not null check(state ~ '^[A-Z]{2}$'),
 zip text not null check(zip ~ '^[0-9]{5}(-[0-9]{4})?$'),
 timezone text not null, instructions text not null check(length(instructions)<=240),
 retention int not null default 90 check(retention in (30,90,180)),
 created_at timestamptz not null default now()
);
create table vms_mvp."VMS_MVP_memberships" (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references vms_mvp."VMS_MVP_workspaces",
 user_id uuid not null unique,
 email text not null, role text not null check(role in ('owner','manager','guard')),
 created_at timestamptz not null default now(), unique(workspace_id,id)
);
create unique index sole_owner on vms_mvp."VMS_MVP_memberships"(workspace_id) where role='owner';
create table vms_mvp."VMS_MVP_invites" (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references vms_mvp."VMS_MVP_workspaces", email text not null,
 role text not null check(role in ('manager','guard')), digest text not null unique,
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '48 hours',
 unique(workspace_id,email)
);
create table vms_mvp."VMS_MVP_gate_codes" (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null unique references vms_mvp."VMS_MVP_workspaces",
 code text not null unique default replace(gen_random_uuid()::text,'-',''),
 created_at timestamptz not null default now()
);
create table vms_mvp."VMS_MVP_audit_events" (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references vms_mvp."VMS_MVP_workspaces",
 actor uuid not null, action text not null, detail text, created_at timestamptz not null default now()
);
alter table vms_mvp."VMS_MVP_workspaces" enable row level security;
alter table vms_mvp."VMS_MVP_memberships" enable row level security;
alter table vms_mvp."VMS_MVP_invites" enable row level security;
alter table vms_mvp."VMS_MVP_gate_codes" enable row level security;
alter table vms_mvp."VMS_MVP_audit_events" enable row level security;

create table vms_mvp."VMS_MVP_vendor_passes" (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references vms_mvp."VMS_MVP_workspaces",
 name text not null check(length(name) between 1 and 100), company text not null check(length(company) between 1 and 100),
 vehicle text not null default '' check(length(vehicle)<=30),
 starts date not null, ends date not null check(ends>=starts),
 code text unique not null default replace(gen_random_uuid()::text,'-',''),
 issuer text not null, created_at timestamptz not null default now(), revoked_at timestamptz,
 unique(workspace_id,id)
);
create table vms_mvp."VMS_MVP_visits" (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references vms_mvp."VMS_MVP_workspaces",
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
 foreign key(workspace_id,pass_id) references vms_mvp."VMS_MVP_vendor_passes"(workspace_id,id)
);
create index live_queue on vms_mvp."VMS_MVP_visits"(workspace_id,status,requested_at);
create index history on vms_mvp."VMS_MVP_visits"(workspace_id,requested_at desc) where closed_at is not null;
create unique index one_active_pass on vms_mvp."VMS_MVP_visits"(workspace_id,pass_id) where pass_id is not null and closed_at is null;
create table vms_mvp."VMS_MVP_visit_events" (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null, visit_id uuid not null,
 action text not null, actor text, actor_id uuid, note text check(length(note)<=500), instruction text,
 created_at timestamptz not null default now(),
 foreign key(workspace_id,visit_id) references vms_mvp."VMS_MVP_visits"(workspace_id,id) on delete cascade
);
create index trail on vms_mvp."VMS_MVP_visit_events"(workspace_id,visit_id,created_at);
create table vms_mvp."VMS_MVP_rate_limits" (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references vms_mvp."VMS_MVP_workspaces",
 bucket text not null, minute timestamptz not null, hits int not null default 1,
 unique(workspace_id,bucket,minute)
);
alter table vms_mvp."VMS_MVP_vendor_passes" enable row level security;
alter table vms_mvp."VMS_MVP_visits" enable row level security;
alter table vms_mvp."VMS_MVP_visit_events" enable row level security;
alter table vms_mvp."VMS_MVP_rate_limits" enable row level security;

alter table vms_mvp."VMS_MVP_workspaces" add column channel_id uuid not null unique default gen_random_uuid();

-- Enforce required fields even on direct calls.
alter table vms_mvp."VMS_MVP_visit_events" add constraint required_staff_note
 check (action not in ('cancel','correct') or coalesce(note,'') ~ '[^[:space:]]');
alter table vms_mvp."VMS_MVP_visits" add constraint required_arrival_details
 check (name ~ '[^[:space:]]'
    and (purpose not in ('delivery','pickup','contractor') or company ~ '[^[:space:]]')
    and (purpose not in ('delivery','pickup') or vehicle ~ '[^[:space:]]')
    and (purpose not in ('meeting','other') or reason ~ '[^[:space:]]'));
alter table vms_mvp."VMS_MVP_vendor_passes" add constraint valid_vendor_details
 check (name ~ '[^[:space:]]' and company ~ '[^[:space:]]'
    and isfinite(starts) and isfinite(ends));
alter table vms_mvp."VMS_MVP_workspaces" add constraint required_property_details
 check (name ~ '[^[:space:]]' and city ~ '[^[:space:]]' and street ~ '[^[:space:]]');

create function vms_mvp.digest(value text) returns text language sql immutable strict set search_path=pg_catalog,pg_temp
as $$ select encode(sha256(convert_to(value,'UTF8')),'hex') $$;

create function vms_mvp.actor(u uuid, minimum text default 'guard') returns vms_mvp."VMS_MVP_memberships"
language plpgsql set search_path=pg_catalog,vms_mvp,pg_temp as $$
declare m "VMS_MVP_memberships";
begin
 select * into m from "VMS_MVP_memberships" where user_id=u for share;
 if not found or (minimum='owner' and m.role<>'owner') or (minimum='manager' and m.role='guard')
 then raise exception 'forbidden'; end if;
 return m;
end $$;

create function vms_mvp.account(op text, d jsonb, u uuid, mail text) returns jsonb language plpgsql security definer
set search_path=pg_catalog,vms_mvp,pg_temp as $$
declare
 m "VMS_MVP_memberships"; w uuid; inv "VMS_MVP_invites"; token text; changed uuid;
begin
 mail:=lower(mail);
 if u is null or mail is null then raise exception 'unverified'; end if;
 if op in ('setup','accept') then
   -- Concurrent setup and acceptance requests serialize per authenticated user.
   perform pg_advisory_xact_lock(hashtextextended('VMS_MVP:'||u::text,0));
 end if;
 select * into m from "VMS_MVP_memberships" where user_id=u;
 w:=m.workspace_id;
 if op in ('session','setup') and (op='session' or w is not null) then
   return jsonb_build_object('email',mail,'role',m.role,'workspace',
     (select to_jsonb(p)||jsonb_build_object('code',case when m.role='owner' then c.code end)
      from "VMS_MVP_workspaces" p join "VMS_MVP_gate_codes" c on c.workspace_id=p.id where p.id=w));
 end if;
 if op in ('setup','property') then
   if not exists(select 1 from pg_timezone_names where name=d->>'timezone' and name like '%/%')
     then raise exception 'invalid'; end if;
   if op='setup' then
     insert into "VMS_MVP_workspaces"(name,street,city,state,zip,timezone,instructions)
     values(trim(d->>'name'),trim(d->>'street'),trim(d->>'city'),d->>'state',d->>'zip',d->>'timezone',trim(d->>'instructions'))
     returning id into w;
     insert into "VMS_MVP_memberships"(workspace_id,user_id,email,role) values(w,u,mail,'owner');
     insert into "VMS_MVP_gate_codes"(workspace_id) values(w);
   else
     m:=actor(u,'owner');
     update "VMS_MVP_workspaces" set name=trim(d->>'name'),street=trim(d->>'street'),city=trim(d->>'city'),
       state=d->>'state',zip=d->>'zip',timezone=d->>'timezone',instructions=trim(d->>'instructions') where id=m.workspace_id;
   end if;
 elsif op='accept' then
   if w is not null then raise exception 'already_member'; end if;
   delete from "VMS_MVP_invites" where email=mail and expires_at>now() and digest=digest(d->>'token') returning * into inv;
   if not found then raise exception 'bad_invite'; end if;
   w:=inv.workspace_id;
   insert into "VMS_MVP_memberships"(workspace_id,user_id,email,role) values(w,u,mail,inv.role);
 else
   m:=actor(u,'owner');
   w:=m.workspace_id;
   case op
   when 'team' then
     return jsonb_build_object(
       'members',coalesce((select jsonb_agg(jsonb_build_object('id',id,'email',email,'role',role) order by created_at) from "VMS_MVP_memberships" where workspace_id=w),'[]'),
       'invites',coalesce((select jsonb_agg(to_jsonb(i)-'digest') from "VMS_MVP_invites" i where workspace_id=w and expires_at>now()),'[]'));
   when 'rotate' then
     update "VMS_MVP_gate_codes" set code=replace(gen_random_uuid()::text,'-',''),created_at=now() where workspace_id=w;
   when 'retention' then
     update "VMS_MVP_workspaces" set retention=(d->>'days')::int where id=w;
   when 'invite' then
     token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
     if length(d->>'email')>254 or d->>'email' not like '%_@_%._%' then raise exception 'invalid'; end if;
     insert into "VMS_MVP_invites"(workspace_id,email,role,digest)
     values(w,lower(trim(d->>'email')),d->>'role',digest(token))
     on conflict(workspace_id,email) do update set role=excluded.role,digest=excluded.digest,created_at=now(),expires_at=excluded.expires_at;
   when 'uninvite' then
     delete from "VMS_MVP_invites" where workspace_id=w and id=(d->>'id')::uuid returning id into changed;
   when 'role' then
     if (d->>'role') not in ('manager','guard') then raise exception 'invalid'; end if;
     update "VMS_MVP_memberships" set role=d->>'role' where workspace_id=w and id=(d->>'id')::uuid and role<>'owner' returning id into changed;
   when 'remove' then
     delete from "VMS_MVP_memberships" where workspace_id=w and id=(d->>'id')::uuid and role<>'owner' returning id into changed;
   else raise exception 'invalid';
   end case;
   if op in ('uninvite','role','remove') and changed is null then raise exception 'forbidden'; end if;
 end if;
 insert into "VMS_MVP_audit_events"(workspace_id,actor,action,detail) values(w,u,op,changed::text);
 if op='invite' then return jsonb_build_object('token',token); end if;
 return vms_mvp.account('session','{}',u,mail);
end $$;

create function vms_mvp.check_pending_invite() returns trigger language plpgsql
set search_path=pg_catalog,vms_mvp,pg_temp as $$
begin
  if exists(select 1 from "VMS_MVP_memberships" where workspace_id=new.workspace_id and email=new.email)
    then raise exception 'already_on_team'; end if;
  return null;
end $$;
create trigger check_pending_invite after insert or update on vms_mvp."VMS_MVP_invites"
for each row execute function vms_mvp.check_pending_invite();

create function vms_mvp.register(w uuid,d jsonb,staff vms_mvp."VMS_MVP_memberships",pass vms_mvp."VMS_MVP_vendor_passes",receipt text)
returns vms_mvp."VMS_MVP_visits" language plpgsql set search_path=pg_catalog,vms_mvp,pg_temp as $$
declare
 v "VMS_MVP_visits"; k uuid:=(d->>'key')::uuid;
 src text:=case when pass.id is not null then 'pass' when staff.id is not null then 'staff' else 'gate' end;
begin
 if k is null then raise exception 'invalid'; end if;
 perform pg_advisory_xact_lock(hashtextextended('VMS_MVP:'||w::text||k::text,0));
 select * into v from "VMS_MVP_visits" where workspace_id=w and request_key=k;
 if found then
   if v.source<>src or v.creator is distinct from staff.user_id or v.pass_id is distinct from pass.id
     or (src='gate' and v.receipt_digest is not null and v.receipt_digest is distinct from receipt) then raise exception 'invalid'; end if;
   if src='gate' and (v.receipt_digest is null or v.closed_at<=now()-interval '15 minutes') then raise exception 'missing_receipt'; end if;
   if (v.name,v.purpose,v.company,v.vehicle,v.reason) is distinct from
      (trim(d->>'name'),d->>'purpose',trim(d->>'company'),trim(d->>'vehicle'),trim(d->>'reason'))
   then raise exception 'request_changed'; end if;
   return v;
 end if;
 if src='pass' and exists(select 1 from "VMS_MVP_visits" where workspace_id=w and pass_id=pass.id and closed_at is null)
 then raise exception 'invalid_pass'; end if;
 insert into "VMS_MVP_visits"(workspace_id,request_key,receipt_digest,source,creator,pass_id,name,company,vehicle,purpose,reason,
                    status,approved_at,approver)
 values(w,k,receipt,src,staff.user_id,pass.id,trim(d->>'name'),trim(d->>'company'),trim(d->>'vehicle'),d->>'purpose',trim(d->>'reason'),
  case when src='pass' then 'approved' else 'waiting' end,case when src='pass' then now() end,
  case when src='pass' then staff.email end) returning * into v;
 insert into "VMS_MVP_visit_events"(workspace_id,visit_id,action,actor,actor_id)
 values(w,v.id,case when src='pass' then 'pass approval' else 'request' end,staff.email,staff.user_id);
 return v;
end $$;

-- Only the visitor routes can call this function. The previous receipt comes
-- from the scoped HttpOnly cookie. A public gate code alone proves no identity.
create function vms_mvp.visitor(op text,d jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,vms_mvp,pg_temp as $$
declare
 w "VMS_MVP_workspaces"; v "VMS_MVP_visits"; hits_count int; bucket_key text;
 secret text:=d->>'receipt'; prior text:=d->>'previous';
begin
 if op='status' then
   select * into v from "VMS_MVP_visits" where receipt_digest=secret and (closed_at is null or closed_at>now()-interval '15 minutes');
   if not found then raise exception 'missing_receipt'; end if;
   return jsonb_build_object('property',(select name from "VMS_MVP_workspaces" where id=v.workspace_id),
    'reference',v.reference,'status',v.status,'withdrawn',v.withdrawn,
    'instruction',case when v.status='approved' then v.instruction end)
    || case when v.closed_at is not null then jsonb_build_object('expires_at',v.closed_at+interval '15 minutes') else '{}'::jsonb end;
 end if;

 if op='resubmit' then
   -- Copy only the original visitor fields. The random visit UUID is the
   -- stable request key for one replacement, including across different tabs.
   select * into v from "VMS_MVP_visits" where receipt_digest=prior and source='gate'
     and reference=d->>'reference' and status='declined' and withdrawn
     and closed_at>now()-interval '15 minutes';
   if not found or prior=secret then raise exception 'conflict'; end if;
   select p.* into w from "VMS_MVP_workspaces" p join "VMS_MVP_gate_codes" c on c.workspace_id=p.id where p.id=v.workspace_id for share of c;
   if not found then raise exception 'invalid_gate'; end if;
   d:=jsonb_build_object('key',v.id,'client',d->>'client','name',v.name,'purpose',v.purpose,
     'company',v.company,'vehicle',v.vehicle,'reason',v.reason);
 elsif op in ('gate','resume','arrive') then
   select p.* into w from "VMS_MVP_workspaces" p join "VMS_MVP_gate_codes" c on c.workspace_id=p.id where c.code=d->>'code' for share of c;
   if not found then raise exception 'invalid_gate'; end if;
   if op='gate' then
     return jsonb_build_object('name',w.name,'city',w.city,'instructions',w.instructions);
   end if;
   -- Recheck on submission as a second form may predate the first ticket.
   if exists(select 1 from "VMS_MVP_visits" where workspace_id=w.id and receipt_digest=prior and source='gate'
       and (closed_at is null or (withdrawn and closed_at>now()-interval '15 minutes'))) then
     return jsonb_build_object('resume',true);
   end if;
   if op='resume' then return jsonb_build_object('resume',false); end if;
 else
   raise exception 'invalid';
 end if;

 if secret is null or secret !~ '^[a-f0-9]{64}$' or d->>'client' is null then raise exception 'invalid'; end if;
 -- All new requests share the gate and network limits. An exact retry is free.
 perform pg_advisory_xact_lock(hashtextextended('VMS_MVP:'||w.id::text||(d->>'key')::uuid::text,0));
 if op='resubmit' and exists(select 1 from "VMS_MVP_visits" where workspace_id=w.id and request_key=(d->>'key')::uuid
                            and receipt_digest is distinct from secret) then
   raise exception 'conflict';
 end if;
 if not exists(select 1 from "VMS_MVP_visits" where workspace_id=w.id and request_key=(d->>'key')::uuid
                and receipt_digest=secret and source='gate') then
  foreach bucket_key in array array['gate','client:'||(d->>'client')] loop
   insert into "VMS_MVP_rate_limits"(workspace_id,bucket,minute) values(w.id,bucket_key,date_trunc('minute',now()))
   on conflict(workspace_id,bucket,minute) do update set hits="VMS_MVP_rate_limits".hits+1 returning hits into hits_count;
   if hits_count > (case when bucket_key='gate' then 120 else 10 end) then raise exception 'limited'; end if;
  end loop;
 end if;
 v:=register(w.id,d,null,null,secret);
 return jsonb_build_object('reference',v.reference);
end $$;

create function vms_mvp.visits(op text,d jsonb,u uuid) returns jsonb language plpgsql security definer
set search_path=pg_catalog,vms_mvp,pg_temp as $$
declare
 m "VMS_MVP_memberships":=actor(u); w uuid:=m.workspace_id; v "VMS_MVP_visits"; next_status text; note text:=nullif(trim(d->>'note'),'');
 msg text:=nullif(trim(d->>'instruction'),'');
begin
 if op='queue' then
   return coalesce((select jsonb_agg(to_jsonb(q)-'receipt_digest'-'request_key' order by requested_at,id)
    from "VMS_MVP_visits" q where workspace_id=w and closed_at is null),'[]');
 elsif op='manual' then
   v:=register(w,d,m,null,null);
   return jsonb_build_object('reference',v.reference);
 end if;
 if op in ('approve','decline','revoke','correct') and m.role='guard' then raise exception 'forbidden'; end if;
 select * into v from "VMS_MVP_visits" where workspace_id=w and id=(d->>'id')::uuid for update;
 if not found then raise exception 'forbidden'; end if;
 if op='correct' then
   if note is null then raise exception 'invalid'; end if;
   insert into "VMS_MVP_visit_events"(workspace_id,visit_id,action,actor,actor_id,note) values(w,v.id,op,m.email,m.user_id,note);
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
 update "VMS_MVP_visits" set status=next_status,version=version+1,
   withdrawn=op='revoke', instruction=case when op='approve' then msg else instruction end,
   approved_at=case when op='approve' then now() else approved_at end,
   approver=case when op='approve' then m.email else approver end,
   entered_at=case when op='enter' then now() else entered_at end,
   entry_staff=case when op='enter' then m.email else entry_staff end,
   exited_at=case when op='checkout' then now() end,
   exit_staff=case when op='checkout' then m.email end,
   closed_at=case when next_status in ('declined','checked_out','cancelled') then now() end
 where workspace_id=w and id=v.id;
 insert into "VMS_MVP_visit_events"(workspace_id,visit_id,action,actor,actor_id,note,instruction)
 values(w,v.id,op,m.email,m.user_id,note,case when op='approve' then msg end);
 return jsonb_build_object('status',next_status);
end $$;

create function vms_mvp.passes(op text,d jsonb,u uuid) returns jsonb language plpgsql security definer
set search_path=pg_catalog,vms_mvp,pg_temp as $$
declare
 m "VMS_MVP_memberships":=actor(u,case when op in ('use_pass','check_pass') then 'guard' else 'manager' end);
 w uuid:=m.workspace_id; p "VMS_MVP_vendor_passes"; v "VMS_MVP_visits"; today date;
begin
 select (now() at time zone timezone)::date into today from "VMS_MVP_workspaces" where id=w;
 case op
 when 'passes' then
   return coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from "VMS_MVP_vendor_passes" t where workspace_id=w),'[]');
 when 'issue_pass' then
   insert into "VMS_MVP_vendor_passes"(workspace_id,name,company,vehicle,starts,ends,issuer)
   values(w,trim(d->>'name'),trim(d->>'company'),trim(d->>'vehicle'),(d->>'starts')::date,(d->>'ends')::date,m.email)
   returning * into p;
 when 'revoke_pass' then
   update "VMS_MVP_vendor_passes" set revoked_at=now() where workspace_id=w and id=(d->>'id')::uuid and revoked_at is null returning * into p;
   if not found then raise exception 'invalid_pass'; end if;
   with cancelled as (
    update "VMS_MVP_visits" set status='cancelled',closed_at=now(),version=version+1
    where workspace_id=w and pass_id=p.id and status='approved' returning id
   )
   insert into "VMS_MVP_visit_events"(workspace_id,visit_id,action,actor,actor_id,note)
   select w,id,'cancel',m.email,m.user_id,'Pass revoked' from cancelled;
 when 'check_pass','use_pass' then
   select * into p from "VMS_MVP_vendor_passes" where workspace_id=w and code=d->>'code'
    and revoked_at is null and today between starts and ends for update;
   if not found then raise exception 'invalid_pass'; end if;
   if op='check_pass' then
     if exists(select 1 from "VMS_MVP_visits" where workspace_id=w and pass_id=p.id and closed_at is null)
      then raise exception 'invalid_pass'; end if;
     return to_jsonb(p)-'issuer';
   end if;
   v:=register(w,jsonb_build_object('key',d->>'key','name',p.name,'company',p.company,'vehicle',p.vehicle,
     'purpose','contractor','reason','Recurring vendor'),m,p,null);
   return jsonb_build_object('reference',v.reference);
 else raise exception 'invalid';
 end case;
 insert into "VMS_MVP_audit_events"(workspace_id,actor,action,detail) values(w,m.user_id,op,p.id::text);
 return to_jsonb(p);
end $$;

create function vms_mvp.history(op text,d jsonb,u uuid) returns jsonb language plpgsql security definer
set search_path=pg_catalog,vms_mvp,pg_temp as $$
declare
 m "VMS_MVP_memberships":=actor(u,'manager'); w uuid:=m.workspace_id; zone text; property_name text;
 first_day date; last_day date; needle text:=lower(trim(coalesce(d->>'search','')));
 offset_rows bigint:=greatest(0,(d->>'page')::bigint-1)*20; result jsonb;
begin
 select name,timezone into property_name,zone from "VMS_MVP_workspaces" where id=w;
 if op='events' then
  return coalesce((select jsonb_agg(to_jsonb(e) order by e.created_at,e.id)
   from "VMS_MVP_visit_events" e where workspace_id=w and visit_id=(d->>'id')::uuid),'[]');
 end if;
 if op not in ('history','export') then raise exception 'invalid'; end if;
 first_day:=coalesce(nullif(d->>'from','')::date,(now() at time zone zone)::date);
 last_day:=coalesce(nullif(d->>'to','')::date,first_day);
 if first_day>last_day then raise exception 'invalid'; end if;
 with matching as (
  select v.* from "VMS_MVP_visits" v where workspace_id=w and closed_at is not null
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
   insert into "VMS_MVP_audit_events"(workspace_id,actor,action,detail) values(w,m.user_id,op,result->>'total');
 end if;
 return result;
end $$;

create function vms_mvp.cleanup() returns void language plpgsql security definer
set search_path=pg_catalog,vms_mvp,pg_temp as $$
begin
 delete from "VMS_MVP_visits" v using "VMS_MVP_workspaces" w where v.workspace_id=w.id and v.closed_at < now()-make_interval(days=>w.retention);
 update "VMS_MVP_visits" set receipt_digest=null where receipt_digest is not null and closed_at<=now()-interval '15 minutes';
 delete from "VMS_MVP_invites" where expires_at<=now();
 delete from "VMS_MVP_rate_limits" where minute<now()-interval '2 minutes';
end $$;

revoke all on all tables in schema vms_mvp from public, anon, authenticated, service_role;
revoke all on all functions in schema vms_mvp from public, anon, authenticated, service_role;
