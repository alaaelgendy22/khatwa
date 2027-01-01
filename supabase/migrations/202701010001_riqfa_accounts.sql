-- Riqfa phase 1: private identity, consent-by-invite friendship, private groups.
-- Apply only to a dedicated Khatwa Supabase project after review. No personal journals are uploaded.
begin;

-- Privileged implementations live outside the exposed API schema.
create schema riqfa_private;
revoke all on schema riqfa_private from public, anon, authenticated;
grant usage on schema riqfa_private to authenticated;

create table public.riqfa_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  created_at timestamptz not null default now()
);
create table public.riqfa_friendships (
  first_id uuid not null references public.riqfa_profiles(id) on delete cascade,
  second_id uuid not null references public.riqfa_profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(first_id,second_id),
  check(first_id < second_id)
);
create table public.riqfa_groups (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.riqfa_profiles(id) on delete cascade,
  name text not null check(char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
create table public.riqfa_members (
  group_id uuid not null references public.riqfa_groups(id) on delete cascade,
  user_id uuid not null references public.riqfa_profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key(group_id,user_id)
);
create table public.riqfa_invites (
  code uuid primary key default gen_random_uuid(),
  issuer uuid not null references public.riqfa_profiles(id) on delete cascade,
  group_id uuid references public.riqfa_groups(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '48 hours',
  redeemed_at timestamptz,
  redeemed_by uuid references public.riqfa_profiles(id) on delete set null,
  revoked_at timestamptz
);

create index riqfa_friendships_second_idx on public.riqfa_friendships(second_id);
create index riqfa_members_user_idx on public.riqfa_members(user_id);
create index riqfa_invites_issuer_idx on public.riqfa_invites(issuer);
create index riqfa_groups_owner_idx on public.riqfa_groups(owner_id);

-- No direct client reads/writes. Authenticated clients use the scoped functions below.
alter table public.riqfa_profiles enable row level security;
alter table public.riqfa_friendships enable row level security;
alter table public.riqfa_groups enable row level security;
alter table public.riqfa_members enable row level security;
alter table public.riqfa_invites enable row level security;

revoke all on public.riqfa_profiles,public.riqfa_friendships,public.riqfa_groups,public.riqfa_members,public.riqfa_invites from public,anon,authenticated;

create function riqfa_private.riqfa_set_profile(p_name text)
returns text language plpgsql security definer set search_path='' as $$
declare me uuid := auth.uid(); clean_name text := btrim(p_name);
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Authentication required'; end if;
 if clean_name is null or char_length(clean_name) not between 1 and 60 then raise exception 'Invalid display name'; end if;
 insert into public.riqfa_profiles(id,display_name) values(me,clean_name)
 on conflict(id) do update set display_name=excluded.display_name;
 return clean_name;
end $$;

create function riqfa_private.riqfa_create_group(p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); gid uuid; clean_name text:=btrim(p_name);
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or not exists(select 1 from public.riqfa_profiles where id=me) then raise exception 'Profile required'; end if;
 if clean_name is null or char_length(clean_name) not between 1 and 80 then raise exception 'Invalid group name'; end if;
 -- Serialize changes for this owner.
 perform 1 from public.riqfa_profiles where id=me for update;
 if (select count(*) from public.riqfa_groups where owner_id=me)>=10 then raise exception 'Group limit reached'; end if;
 insert into public.riqfa_groups(owner_id,name) values(me,clean_name) returning id into gid;
 insert into public.riqfa_members(group_id,user_id) values(gid,me);
 return gid;
end $$;

create function riqfa_private.riqfa_make_invite(p_group_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); token uuid;
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or not exists(select 1 from public.riqfa_profiles where id=me) then raise exception 'Profile required'; end if;
 if p_group_id is not null and not exists(select 1 from public.riqfa_groups where id=p_group_id and owner_id=me) then raise exception 'Group owner required'; end if;
 perform 1 from public.riqfa_profiles where id=me for update;
 if (select count(*) from public.riqfa_invites where issuer=me and created_at>now()-interval '1 hour')>=20 then raise exception 'Invite rate limit'; end if;
 insert into public.riqfa_invites(issuer,group_id) values(me,p_group_id) returning code into token;
 return token;
end $$;

create function riqfa_private.riqfa_redeem_invite(p_code uuid)
returns text language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid(); iv public.riqfa_invites%rowtype;
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or not exists(select 1 from public.riqfa_profiles where id=me) then raise exception 'Profile required'; end if;
 select * into iv from public.riqfa_invites where code=p_code for update;
 if not found or iv.expires_at<=now() or iv.redeemed_at is not null or iv.revoked_at is not null then raise exception 'Invite unavailable'; end if;
 if iv.issuer=me then raise exception 'Cannot accept own invite'; end if;
 if iv.group_id is null then
   -- UUID ordering ensures one connection per pair, regardless of direction.
   insert into public.riqfa_friendships(first_id,second_id) values(least(me,iv.issuer),greatest(me,iv.issuer)) on conflict do nothing;
 else
   perform 1 from public.riqfa_groups where id=iv.group_id for update;
   if not found then raise exception 'Group unavailable'; end if;
   if (select count(*) from public.riqfa_members where group_id=iv.group_id)>=100 then raise exception 'Group full'; end if;
   insert into public.riqfa_members(group_id,user_id) values(iv.group_id,me) on conflict do nothing;
 end if;
 update public.riqfa_invites set redeemed_at=now(),redeemed_by=me where code=p_code;
 return case when iv.group_id is null then 'friend' else 'group' end;
end $$;

create function riqfa_private.riqfa_revoke_invite(p_code uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Authentication required'; end if;
 update public.riqfa_invites set revoked_at=now()
 where code=p_code and issuer=auth.uid() and redeemed_at is null and revoked_at is null;
 return found;
end $$;

create function riqfa_private.riqfa_remove_friend(p_friend_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Authentication required'; end if;
 delete from public.riqfa_friendships where first_id=least(me,p_friend_id) and second_id=greatest(me,p_friend_id);
 return found;
end $$;

create function riqfa_private.riqfa_leave_group(p_group_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Authentication required'; end if;
 if exists(select 1 from public.riqfa_groups where id=p_group_id and owner_id=me) then raise exception 'Group owner cannot leave'; end if;
 delete from public.riqfa_members where group_id=p_group_id and user_id=me;
 return found;
end $$;

create function riqfa_private.riqfa_remove_member(p_group_id uuid,p_user_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare me uuid:=auth.uid();
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or not exists(select 1 from public.riqfa_groups where id=p_group_id and owner_id=me) then raise exception 'Group owner required'; end if;
 if p_user_id=me then raise exception 'Owner cannot be removed'; end if;
 delete from public.riqfa_members where group_id=p_group_id and user_id=p_user_id;
 return found;
end $$;

create function riqfa_private.riqfa_network()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=auth.uid(); profile_name text;
begin
 if me is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'Authentication required'; end if;
 select display_name into profile_name from public.riqfa_profiles where id=me;
 return jsonb_build_object(
   'profile_name',profile_name,
   'friends',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name) order by p.display_name)
    from public.riqfa_friendships f join public.riqfa_profiles p on p.id=case when f.first_id=me then f.second_id else f.first_id end
    where me in(f.first_id,f.second_id)),'[]'::jsonb),
   'groups',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'name',g.name,'owner',g.owner_id=me,'members',
     coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'owner',p.id=g.owner_id) order by p.display_name)
     from public.riqfa_members m2 join public.riqfa_profiles p on p.id=m2.user_id where m2.group_id=g.id),'[]'::jsonb)) order by g.created_at)
     from public.riqfa_groups g join public.riqfa_members m on m.group_id=g.id and m.user_id=me),'[]'::jsonb),
   'invites',coalesce((select jsonb_agg(jsonb_build_object('code',i.code,'group_id',i.group_id,'expires_at',i.expires_at) order by i.created_at desc)
     from public.riqfa_invites i where i.issuer=me and i.redeemed_at is null and i.revoked_at is null and i.expires_at>now()),'[]'::jsonb));
end $$;

-- Exposed RPCs are SECURITY INVOKER wrappers, not privileged implementations.
create function public.riqfa_set_profile(p_name text) returns text
language sql security invoker set search_path='' as $$ select riqfa_private.riqfa_set_profile(p_name) $$;
create function public.riqfa_create_group(p_name text) returns uuid
language sql security invoker set search_path='' as $$ select riqfa_private.riqfa_create_group(p_name) $$;
create function public.riqfa_make_invite(p_group_id uuid default null) returns uuid
language sql security invoker set search_path='' as $$ select riqfa_private.riqfa_make_invite(p_group_id) $$;
create function public.riqfa_redeem_invite(p_code uuid) returns text
language sql security invoker set search_path='' as $$ select riqfa_private.riqfa_redeem_invite(p_code) $$;
create function public.riqfa_revoke_invite(p_code uuid) returns boolean
language sql security invoker set search_path='' as $$ select riqfa_private.riqfa_revoke_invite(p_code) $$;
create function public.riqfa_remove_friend(p_friend_id uuid) returns boolean
language sql security invoker set search_path='' as $$ select riqfa_private.riqfa_remove_friend(p_friend_id) $$;
create function public.riqfa_leave_group(p_group_id uuid) returns boolean
language sql security invoker set search_path='' as $$ select riqfa_private.riqfa_leave_group(p_group_id) $$;
create function public.riqfa_remove_member(p_group_id uuid,p_user_id uuid) returns boolean
language sql security invoker set search_path='' as $$ select riqfa_private.riqfa_remove_member(p_group_id,p_user_id) $$;
create function public.riqfa_network() returns jsonb
language sql stable security invoker set search_path='' as $$ select riqfa_private.riqfa_network() $$;

revoke all on all functions in schema riqfa_private from public, anon, authenticated;
grant execute on all functions in schema riqfa_private to authenticated;
revoke all on function public.riqfa_set_profile(text), public.riqfa_create_group(text),public.riqfa_make_invite(uuid),public.riqfa_redeem_invite(uuid),public.riqfa_revoke_invite(uuid),public.riqfa_remove_friend(uuid),public.riqfa_leave_group(uuid),public.riqfa_remove_member(uuid,uuid),public.riqfa_network() from public,anon,authenticated;
grant execute on function public.riqfa_set_profile(text), public.riqfa_create_group(text),public.riqfa_make_invite(uuid),public.riqfa_redeem_invite(uuid),public.riqfa_revoke_invite(uuid),public.riqfa_remove_friend(uuid),public.riqfa_leave_group(uuid),public.riqfa_remove_member(uuid,uuid),public.riqfa_network() to authenticated;
commit;
