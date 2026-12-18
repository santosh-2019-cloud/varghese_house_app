import { computed, inject, Injectable, signal } from '@angular/core';
import { Backend } from './backend';

export interface FamilyListItem {
  id: string;
  name: string;
  quantity: string;
  notes: string;
  completed: boolean;
  addedBy: string;
  updatedAt: string;
  details: ItemDetails;
  completedAt: string | null;
}

export interface ItemDetails {
  aisle: string;
  assignee_id: string | null;
  due_date: string | null;
  repeat_cycle: 'none' | 'weekly' | 'monthly';
  rotate: boolean;
}

export const emptyDetails = (): ItemDetails => ({
  aisle: '', assignee_id: null, due_date: null, repeat_cycle: 'none', rotate: false,
});

export interface FamilyList {
  id: string;
  title: string;
  kind: 'general' | 'grocery' | 'chore';
  items: FamilyListItem[];
}

@Injectable()
export class FamilyListsStore {
  private readonly backend = inject(Backend);
  readonly household = signal<{ id: string; name: string } | null>(null);
  readonly lists = signal<FamilyList[]>([]);
  readonly selectedListId = signal('');
  readonly selectedList = computed(() => this.lists().find((list) => list.id === this.selectedListId()));
  readonly openItemCount = computed(() => this.lists().flatMap((list) => list.items).filter((item) => !item.completed).length);
  readonly error = signal('');
  readonly members = signal<{ user_id: string; display_name: string }[]>([]);
  private revision = 0;

  selectList(id: string) { this.selectedListId.set(id); }

  async refresh() {
    const revision = ++this.revision;
    try {
      const client = await this.backend.client();
      const households = await client.from('households').select('id,name').order('created_at');
      if (households.error) throw households.error;
      if (revision !== this.revision) return;
      const household = households.data.find((row) => row.id === this.backend.householdId()) ?? households.data[0];
      this.household.set(household ?? null);
      if (!household) { this.lists.set([]); this.members.set([]); this.error.set(''); return; }
      const [{ data, error }, roster] = await Promise.all([
        client.from('shared_lists')
          .select('id,title,kind,list_items(id,name,quantity,notes,completed,added_by,created_at,aisle,assignee_id,due_date,repeat_cycle,rotate,completed_at)')
          .eq('household_id', household.id).order('created_at'),
        client.rpc('household_members', { target_household: household.id }),
      ]);
      if (error) throw error;
      if (roster.error) throw roster.error;
      if (revision !== this.revision) return;
      const lists: FamilyList[] = data.map((list) => ({
        id: list.id, title: list.title, kind: list.kind,
        items: list.list_items.map((item) => ({
          id: item.id, name: item.name, quantity: item.quantity, notes: item.notes,
          completed: item.completed, addedBy: item.added_by,
          updatedAt: new Date(item.created_at).toLocaleDateString(),
          completedAt: item.completed_at,
          details: { aisle: item.aisle, assignee_id: item.assignee_id, due_date: item.due_date,
            repeat_cycle: item.repeat_cycle, rotate: item.rotate },
        })),
      }));
      this.lists.set(lists);
      this.members.set(roster.data ?? []);
      if (!this.selectedList()) this.selectList(lists[0]?.id ?? '');
      this.error.set('');
    } catch {
      if (revision !== this.revision) return;
      this.lists.set([]);
      this.members.set([]);
      this.error.set('Could not load household lists. Try again shortly.');
    }
  }

  async createList(title: string, kind: FamilyList['kind']) {
    return this.write(async () => {
      const { id } = this.requireHousehold();
      const { data, error } = await (await this.backend.client()).from('shared_lists')
        .insert({ household_id: id, title, kind }).select('id').single();
      if (error) throw error;
      this.selectList(data.id);
    });
  }

  addItem(name: string, quantity: string, notes: string, details = emptyDetails()) {
    const listId = this.selectedListId();
    return this.write(async () => {
      const { id } = this.requireHousehold();
      const { error } = await (await this.backend.client()).from('list_items')
        .insert({ household_id: id, list_id: listId, name, quantity, notes, ...details });
      if (error) throw error;
    });
  }

  restoreItems(items: FamilyListItem[]) {
    const listId = this.selectedListId();
    return this.write(async () => {
      const { id } = this.requireHousehold();
      const { error } = await (await this.backend.client()).from('list_items').insert(items.map((item) => ({
        household_id: id, list_id: listId, name: item.name, quantity: item.quantity, notes: item.notes, aisle: item.details.aisle,
      })));
      if (error) throw error;
    });
  }

  updateItem(itemId: string, name: string, quantity: string, notes: string, details: ItemDetails) {
    return this.patchItem(itemId, { name, quantity, notes, ...details });
  }

  completeItem(itemId: string, completed: boolean) {
    return this.write(async () => {
      const { error } = await (await this.backend.client()).rpc('set_item_completed', { target_item: itemId, is_completed: completed });
      if (error) throw error;
    });
  }

  private patchItem(itemId: string, changes: ItemDetails & { name: string; quantity: string; notes: string }) {
    return this.write(async () => {
      const { data, error } = await (await this.backend.client()).from('list_items')
        .update(changes).eq('household_id', this.requireHousehold().id).eq('id', itemId).select('id').single();
      if (error || !data) throw error ?? new Error('Item unavailable');
    });
  }

  deleteItem(itemId: string) {
    return this.write(async () => {
      const { data, error } = await (await this.backend.client()).from('list_items')
        .delete().eq('household_id', this.requireHousehold().id).eq('id', itemId).select('id').single();
      if (error || !data) throw error ?? new Error('Item unavailable');
    });
  }

  private requireHousehold() {
    const household = this.household();
    if (!household) throw new Error('No household selected');
    return household;
  }

  private async write(action: () => Promise<void>) {
    try { await action(); }
    catch { this.error.set('Change not saved. Check your connection and household access.'); return false; }
    await this.refresh();
    return true;
  }
}