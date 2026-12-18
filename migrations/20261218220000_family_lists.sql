create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);

create table public.memberships (
  household_id uuid references public.households on delete cascade,
  user_id text references auth."user" (id),
  display_name text not null,
  role text not null check (role in ('admin', 'member')),
  primary key (household_id, user_id)
);
create index memberships_user_idx on public.memberships (user_id, household_id);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  email text not null,
  token_hash bytea not null unique,
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz
);
create index invitations_household_idx on public.invitations (household_id);

create table public.shared_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  kind text not null default 'general' check (kind in ('general', 'grocery', 'chore')),
  created_by text not null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (household_id, title),
  unique (household_id, id)
);

create table public.list_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  list_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  quantity text not null default '' check (char_length(quantity) <= 60),
  notes text not null default '' check (char_length(notes) <= 240),
  completed boolean not null default false,
  created_by text not null default auth.uid(),
  added_by text not null default coalesce(nullif(auth.jwt()->>'name', ''), 'Member'),
  created_at timestamptz not null default now(),
  foreign key (household_id, list_id) references public.shared_lists (household_id, id) on delete cascade
);
create index list_items_list_idx on public.list_items (household_id, list_id, completed);

alter table public.households enable row level security;
alter table public.memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.shared_lists enable row level security;
alter table public.list_items enable row level security;

create policy own_memberships on public.memberships for select to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt()->>'email_verified') = 'true');
create policy household_read on public.households for select to authenticated
  using (id in (select household_id from public.memberships));
create policy lists_member on public.shared_lists for all to authenticated
  using (household_id in (select household_id from public.memberships))
  with check (household_id in (select household_id from public.memberships));
create policy items_member on public.list_items for all to authenticated
  using (household_id in (select household_id from public.memberships))
  with check (household_id in (select household_id from public.memberships));

revoke all on public.households, public.memberships, public.invitations, public.shared_lists, public.list_items from public, anon, authenticated;
grant select on public.households, public.memberships to authenticated;
grant select, delete on public.shared_lists, public.list_items to authenticated;
grant insert (household_id, title, kind), update (title) on public.shared_lists to authenticated;
grant insert (household_id, list_id, name, quantity, notes), update (name, quantity, notes, completed) on public.list_items to authenticated;

create function public.create_household(household_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare new_id uuid;
begin
  if auth.uid() is null or auth.jwt()->>'email_verified' is distinct from 'true' then
    raise insufficient_privilege;
  end if;
  insert into public.households (name) values (btrim(household_name)) returning id into new_id;
  insert into public.memberships values (new_id, auth.uid(), coalesce(nullif(auth.jwt()->>'name', ''), 'Member'), 'admin');
  insert into public.shared_lists (household_id, title, kind) values
    (new_id, 'Groceries', 'grocery'), (new_id, 'Household Tasks', 'chore');
  return new_id;
end;
$$;

create function public.household_members(target_household uuid)
returns table (user_id text, display_name text, role text)
language sql stable security definer set search_path = '' as $$
  select member.user_id, member.display_name, member.role
  from public.memberships member where member.household_id = target_household
    and auth.jwt()->>'email_verified' = 'true'
    and exists (select 1 from public.memberships caller
      where caller.household_id = target_household and caller.user_id = auth.uid());
$$;

create function public.invite_member(target_household uuid, invited_email text, invite_token text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.jwt()->>'email_verified' is distinct from 'true' or not exists (
    select 1 from public.memberships where household_id = target_household and user_id = auth.uid() and role = 'admin'
  ) then raise insufficient_privilege; end if;
  if invite_token is null or invite_token !~ '^[0-9a-f]{64}$' or invited_email is null
     or char_length(invited_email) > 254 or position('@' in invited_email) < 2 then
    raise invalid_parameter_value;
  end if;
  insert into public.invitations (household_id, email, token_hash)
  values (target_household, lower(btrim(invited_email)), sha256(convert_to(invite_token, 'UTF8')));
end;
$$;

create function public.accept_household_invite(invite_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare accepted_household uuid;
begin
  if auth.uid() is null or auth.jwt()->>'email_verified' is distinct from 'true' then
    raise insufficient_privilege;
  end if;
  if invite_token is null or invite_token !~ '^[0-9a-f]{64}$' then raise invalid_parameter_value; end if;
  update public.invitations set accepted_at = now()
  where token_hash = sha256(convert_to(invite_token, 'UTF8')) and accepted_at is null
    and expires_at > now() and email = lower(btrim(auth.email()))
  returning household_id into accepted_household;
  if accepted_household is null then raise exception 'Invitation unavailable'; end if;
  insert into public.memberships values (accepted_household, auth.uid(), coalesce(nullif(auth.jwt()->>'name', ''), 'Member'), 'member')
  on conflict (household_id, user_id) do nothing;
  return accepted_household;
end;
$$;

create function public.remove_household_member(target_household uuid, target_user text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.households where id = target_household for update;
  if auth.jwt()->>'email_verified' is distinct from 'true' or not exists (
    select 1 from public.memberships where household_id = target_household and user_id = auth.uid() and role = 'admin'
  ) then raise insufficient_privilege; end if;
  if target_user = auth.uid() then raise exception 'Admins cannot remove themselves'; end if;
  delete from public.memberships where household_id = target_household and user_id = target_user;
end;
$$;

revoke all on function public.create_household(text), public.household_members(uuid), public.invite_member(uuid,text,text), public.accept_household_invite(text), public.remove_household_member(uuid,text) from public, anon;
grant execute on function public.create_household(text), public.household_members(uuid), public.invite_member(uuid,text,text), public.accept_household_invite(text), public.remove_household_member(uuid,text) to authenticated;