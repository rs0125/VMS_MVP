-- Private data, callable only through the explicitly granted API functions.
create schema gate;
revoke all on schema gate from public, anon, authenticated, service_role;

create table gate.workspaces (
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
create table gate.memberships (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references gate.workspaces,
 user_id uuid not null unique references auth.users,
 email text not null, role text not null check(role in ('owner','manager','guard')),
 created_at timestamptz not null default now(), unique(workspace_id,id)
);
create unique index sole_owner on gate.memberships(workspace_id) where role='owner';
create table gate.invites (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references gate.workspaces, email text not null,
 role text not null check(role in ('manager','guard')), digest text not null unique,
 created_at timestamptz not null default now(), expires_at timestamptz not null default now()+interval '48 hours',
 unique(workspace_id,email)
);
create table gate.gate_codes (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null unique references gate.workspaces,
 code text not null unique default replace(gen_random_uuid()::text,'-',''),
 created_at timestamptz not null default now()
);
create table gate.audit_events (
 id uuid primary key default gen_random_uuid(), workspace_id uuid not null references gate.workspaces,
 actor uuid not null, action text not null, detail text, created_at timestamptz not null default now()
);
alter table gate.workspaces enable row level security;
alter table gate.memberships enable row level security;
alter table gate.invites enable row level security;
alter table gate.gate_codes enable row level security;
alter table gate.audit_events enable row level security;

create function gate.digest(value text) returns text language sql immutable strict
as $$ select encode(sha256(convert_to(value,'UTF8')),'hex') $$;

create function gate.actor(minimum text default 'guard') returns gate.memberships
language plpgsql set search_path=pg_catalog,gate,pg_temp as $$
declare m memberships;
begin
 select * into m from memberships where user_id=auth.uid() for share;
 if not found or (minimum='owner' and m.role<>'owner') or (minimum='manager' and m.role='guard')
 then raise exception 'forbidden'; end if;
 return m;
end $$;

create function public.gate_account(op text, d jsonb) returns jsonb language plpgsql security definer
set search_path=pg_catalog,gate,pg_temp as $$
declare
 u uuid:=auth.uid(); mail text; m memberships; w uuid; inv invites; token text; changed uuid;
begin
 select lower(email) into mail from auth.users where id=u and email_confirmed_at is not null;
 if mail is null then raise exception 'unverified'; end if;
 if op in ('setup','accept') then
   -- Concurrent setup and acceptance requests serialize per authenticated user.
   perform pg_advisory_xact_lock(hashtextextended(u::text,0));
 end if;
 select * into m from memberships where user_id=u;
 w:=m.workspace_id;
 if op in ('session','setup') and (op='session' or w is not null) then
   return jsonb_build_object('email',mail,'role',m.role,'workspace',
     (select to_jsonb(p)||jsonb_build_object('code',case when m.role='owner' then c.code end)
      from workspaces p join gate_codes c on c.workspace_id=p.id where p.id=w));
 end if;
 if op in ('setup','property') then
   if not exists(select 1 from pg_timezone_names where name=d->>'timezone' and name like '%/%')
     then raise exception 'invalid'; end if;
   if op='setup' then
     insert into workspaces(name,street,city,state,zip,timezone,instructions)
     values(trim(d->>'name'),trim(d->>'street'),trim(d->>'city'),d->>'state',d->>'zip',d->>'timezone',trim(d->>'instructions'))
     returning id into w;
     insert into memberships(workspace_id,user_id,email,role) values(w,u,mail,'owner');
     insert into gate_codes(workspace_id) values(w);
   else
     m:=actor('owner');
     update workspaces set name=trim(d->>'name'),street=trim(d->>'street'),city=trim(d->>'city'),
       state=d->>'state',zip=d->>'zip',timezone=d->>'timezone',instructions=trim(d->>'instructions') where id=m.workspace_id;
   end if;
 elsif op='accept' then
   if w is not null then raise exception 'already_member'; end if;
   delete from invites where email=mail and expires_at>now() and digest=digest(d->>'token') returning * into inv;
   if not found then raise exception 'bad_invite'; end if;
   w:=inv.workspace_id;
   insert into memberships(workspace_id,user_id,email,role) values(w,u,mail,inv.role);
 else
   m:=actor('owner');
   w:=m.workspace_id;
   case op
   when 'team' then
     return jsonb_build_object(
       'members',coalesce((select jsonb_agg(jsonb_build_object('id',id,'email',email,'role',role) order by created_at) from memberships where workspace_id=w),'[]'),
       'invites',coalesce((select jsonb_agg(to_jsonb(i)-'digest') from invites i where workspace_id=w and expires_at>now()),'[]'));
   when 'rotate' then
     update gate_codes set code=replace(gen_random_uuid()::text,'-',''),created_at=now() where workspace_id=w;
   when 'retention' then
     update workspaces set retention=(d->>'days')::int where id=w;
   when 'invite' then
     token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
     if length(d->>'email')>254 or d->>'email' not like '%_@_%._%' then raise exception 'invalid'; end if;
     insert into invites(workspace_id,email,role,digest)
     values(w,lower(trim(d->>'email')),d->>'role',digest(token))
     on conflict(workspace_id,email) do update set role=excluded.role,digest=excluded.digest,created_at=now(),expires_at=excluded.expires_at;
   when 'uninvite' then
     delete from invites where workspace_id=w and id=(d->>'id')::uuid returning id into changed;
   when 'role' then
     if (d->>'role') not in ('manager','guard') then raise exception 'invalid'; end if;
     update memberships set role=d->>'role' where workspace_id=w and id=(d->>'id')::uuid and role<>'owner' returning id into changed;
   when 'remove' then
     delete from memberships where workspace_id=w and id=(d->>'id')::uuid and role<>'owner' returning id into changed;
   else raise exception 'invalid';
   end case;
   if op in ('uninvite','role','remove') and changed is null then raise exception 'forbidden'; end if;
 end if;
 insert into audit_events(workspace_id,actor,action,detail) values(w,u,op,changed::text);
 if op='invite' then return jsonb_build_object('token',token); end if;
 return public.gate_account('session','{}');
end $$;
revoke all on function public.gate_account(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.gate_account(text,jsonb) to authenticated;
revoke execute on all functions in schema gate from public,anon,authenticated,service_role;
