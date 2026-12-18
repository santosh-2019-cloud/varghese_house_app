import { computed, Injectable, signal } from '@angular/core';

export interface FamilyListItem {
  id: string;
  name: string;
  quantity: string;
  notes: string;
  completed: boolean;
  addedBy: string;
  updatedAt: string;
}

export interface FamilyList {
  id: string;
  title: string;
  items: FamilyListItem[];
}

@Injectable({ providedIn: 'root' })
export class FamilyListsDemoStore {
  readonly lists = signal<FamilyList[]>([
    {
      id: 'groceries',
      title: 'Groceries',
      items: [
        { id: 'oat-milk', name: 'Oat milk', quantity: '2 cartons', notes: 'Unsweetened', completed: false, addedBy: 'Maya', updatedAt: 'Today' },
        { id: 'eggs', name: 'Eggs', quantity: '1 dozen', notes: '', completed: false, addedBy: 'Alex', updatedAt: 'Today' },
        { id: 'lemons', name: 'Lemons', quantity: '4', notes: '', completed: false, addedBy: 'You', updatedAt: 'Yesterday' },
        { id: 'rice', name: 'Jasmine rice', quantity: '1 bag', notes: 'Check pantry first', completed: true, addedBy: 'Maya', updatedAt: 'Yesterday' }
      ]
    },
    {
      id: 'costco',
      title: 'Costco',
      items: [
        { id: 'dish-soap', name: 'Dish soap refill', quantity: '1 pack', notes: '', completed: false, addedBy: 'Alex', updatedAt: 'Yesterday' },
        { id: 'berries', name: 'Frozen berries', quantity: '2 bags', notes: '', completed: true, addedBy: 'You', updatedAt: 'Monday' }
      ]
    },
    {
      id: 'household',
      title: 'Household tasks',
      items: [
        { id: 'filters', name: 'Replace air filters', quantity: '2', notes: 'Hall closet', completed: false, addedBy: 'Maya', updatedAt: 'Monday' }
      ]
    }
  ]);

  readonly selectedListId = signal('groceries');
  readonly selectedList = computed(
    () => this.lists().find((list) => list.id === this.selectedListId()) ?? null
  );
  readonly openItemCount = computed(() =>
    this.lists().reduce((count, list) => count + list.items.filter((item) => !item.completed).length, 0)
  );
  readonly demoMembers = [
    { name: 'Maya Chen', role: 'Admin', initials: 'MC' },
    { name: 'Alex Chen', role: 'Member', initials: 'AC' },
    { name: 'You', role: 'Member', initials: 'YO' }
  ];

  private sequence = 0;

  selectList(listId: string): void {
    if (this.lists().some((list) => list.id === listId)) {
      this.selectedListId.set(listId);
    }
  }

  createList(title: string): boolean {
    const cleanTitle = title.trim();
    if (!cleanTitle) return false;

    const list: FamilyList = { id: this.nextId('list'), title: cleanTitle, items: [] };
    this.lists.update((lists) => [...lists, list]);
    this.selectedListId.set(list.id);
    return true;
  }

  addItem(name: string, quantity: string, notes: string): boolean {
    const listId = this.selectedListId();
    const cleanName = name.trim();
    if (!listId || !cleanName) return false;

    const item: FamilyListItem = {
      id: this.nextId('item'),
      name: cleanName,
      quantity: quantity.trim(),
      notes: notes.trim(),
      completed: false,
      addedBy: 'You',
      updatedAt: 'Just now'
    };
    this.updateSelectedList((list) => ({ ...list, items: [item, ...list.items] }));
    return true;
  }

  updateItem(itemId: string, name: string, quantity: string, notes: string): boolean {
    const cleanName = name.trim();
    if (!cleanName) return false;

    this.updateSelectedList((list) => ({
      ...list,
      items: list.items.map((item) =>
        item.id === itemId
          ? { ...item, name: cleanName, quantity: quantity.trim(), notes: notes.trim(), updatedAt: 'Just now' }
          : item
      )
    }));
    return true;
  }

  toggleItem(itemId: string): void {
    this.updateSelectedList((list) => ({
      ...list,
      items: list.items.map((item) =>
        item.id === itemId ? { ...item, completed: !item.completed, updatedAt: 'Just now' } : item
      )
    }));
  }

  deleteItem(itemId: string): void {
    this.updateSelectedList((list) => ({
      ...list,
      items: list.items.filter((item) => item.id !== itemId)
    }));
  }

  private updateSelectedList(update: (list: FamilyList) => FamilyList): void {
    const selectedId = this.selectedListId();
    this.lists.update((lists) => lists.map((list) => list.id === selectedId ? update(list) : list));
  }

  private nextId(prefix: string): string {
    this.sequence += 1;
    return `${prefix}-${Date.now()}-${this.sequence}`;
  }
}
