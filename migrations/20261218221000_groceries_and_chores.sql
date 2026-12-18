alter table public.list_items
  add column aisle text not null default '' check (char_length(aisle) <= 50),
  add column assignee_id text references auth."user" (id),
  add column due_date date,
  add column repeat_cycle text not null default 'none' check (repeat_cycle in ('none', 'weekly', 'monthly')),
  add column rotate boolean not null default false,
  add column completed_at timestamptz,
  add column previous_occurrence_id uuid unique,
  add constraint item_repeat_requires_date check (repeat_cycle = 'none' or due_date is not null),
  add constraint item_rotation_requires_repeat check (not rotate or repeat_cycle <> 'none');

create index list_items_assignee_idx on public.list_items (assignee_id);
create index list_items_history_idx on public.list_items (household_id, list_id, completed_at desc);

grant insert (aisle, assignee_id, due_date, repeat_cycle, rotate),
  update (aisle, assignee_id, due_date, repeat_cycle, rotate) on public.list_items to authenticated;
revoke update (completed) on public.list_items from authenticated;

create function public.validate_list_item_details() returns trigger
language plpgsql security definer set search_path = '' as $$
declare list_kind text;
begin
  select kind into list_kind from public.shared_lists where id = new.list_id and household_id = new.household_id;
  if new.aisle <> '' and list_kind is distinct from 'grocery' then raise invalid_parameter_value; end if;
  if (new.assignee_id is not null or new.due_date is not null or new.repeat_cycle <> 'none' or new.rotate)
    and list_kind is distinct from 'chore' then raise invalid_parameter_value; end if;
  if new.assignee_id is not null and not exists (
    select 1 from public.memberships where household_id = new.household_id and user_id = new.assignee_id
  ) then raise invalid_parameter_value; end if;
  return new;
end;
$$;
revoke all on function public.validate_list_item_details() from public, anon, authenticated;
create trigger validate_list_item_details before insert or update of aisle, assignee_id, due_date, repeat_cycle, rotate
  on public.list_items for each row execute function public.validate_list_item_details();

create function public.set_item_completed(target_item uuid, is_completed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  item public.list_items%rowtype;
  next_assignee text;
  next_due date;
begin
  if is_completed is null or auth.jwt()->>'email_verified' is distinct from 'true' then raise insufficient_privilege; end if;
  select candidate.* into item from public.list_items candidate
    join public.memberships member on member.household_id = candidate.household_id and member.user_id = auth.uid()
    where candidate.id = target_item for update of candidate;
  if not found then raise insufficient_privilege; end if;
  if item.completed = is_completed then return; end if;
  update public.list_items set completed = is_completed,
    completed_at = case when is_completed then now() else null end where id = item.id;
  if not is_completed or item.repeat_cycle = 'none' then return; end if;

  select user_id into next_assignee from public.memberships
    where household_id = item.household_id and (item.rotate or user_id = item.assignee_id)
    order by (user_id > coalesce(item.assignee_id, '')) desc, user_id limit 1;
  next_due := case item.repeat_cycle when 'weekly' then item.due_date + 7
    else (item.due_date + interval '1 month')::date end;

  insert into public.list_items (household_id, list_id, name, quantity, notes, assignee_id,
    due_date, repeat_cycle, rotate, previous_occurrence_id)
  values (item.household_id, item.list_id, item.name, item.quantity, item.notes, next_assignee,
    next_due, item.repeat_cycle, item.rotate, item.id)
  on conflict (previous_occurrence_id) do nothing;
end;
$$;
revoke all on function public.set_item_completed(uuid, boolean) from public, anon;
grant execute on function public.set_item_completed(uuid, boolean) to authenticated;

create or replace function public.remove_household_member(target_household uuid, target_user text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.households where id = target_household for update;
  if auth.jwt()->>'email_verified' is distinct from 'true' or not exists (
    select 1 from public.memberships where household_id = target_household and user_id = auth.uid() and role = 'admin'
  ) then raise insufficient_privilege; end if;
  if target_user = auth.uid() then raise exception 'Admins cannot remove themselves'; end if;
  update public.list_items set assignee_id = null where household_id = target_household and assignee_id = target_user;
  delete from public.memberships where household_id = target_household and user_id = target_user;
end;
$$;