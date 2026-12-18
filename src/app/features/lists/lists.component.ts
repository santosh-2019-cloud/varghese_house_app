import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { emptyDetails, FamilyList, FamilyListItem, FamilyListsStore, ItemDetails } from '../../core/data/family-lists.store';

@Component({
  selector: 'app-lists',
  providers: [FamilyListsStore],
  imports: [
    FormsModule,
    RouterLink,
    NgTemplateOutlet,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatTooltipModule
  ],
  templateUrl: './lists.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: '../../shared/styles/app.css'
})
export class ListsComponent {
  readonly store = inject(FamilyListsStore);
  readonly selectedList = this.store.selectedList;
  readonly creatingList = signal(false);
  readonly newListTitle = signal('');
  newListKind: FamilyList['kind'] = 'general';
  itemDetails = emptyDetails();
  editDetails = emptyDetails();
  readonly todayView = signal(false);
  readonly shopping = signal(false);
  readonly changing = signal(false);
  readonly undoItem = signal<{ id: string; completed: boolean } | null>(null);
  readonly itemName = signal('');
  readonly itemQuantity = signal('');
  readonly itemNotes = signal('');
  readonly editingItemId = signal<string | null>(null);
  readonly editName = signal('');
  readonly editQuantity = signal('');
  readonly editNotes = signal('');
  readonly announcement = signal('');
  readonly activeItems = computed(() => (this.selectedList()?.items.filter((item) => !item.completed) ?? [])
    .sort((first, second) => this.aisle(first).localeCompare(this.aisle(second)) || first.name.localeCompare(second.name)));
  readonly completedItems = computed(
    () => this.selectedList()?.items.filter((item) => item.completed) ?? []
  );
  readonly suggestions = computed(() => {
    const names = new Map<string, { item: FamilyListItem; count: number }>();
    for (const item of this.completedItems()) {
      const key = item.name.toLowerCase();
      const previous = names.get(key);
      if (!previous || (item.completedAt ?? '') > (previous.item.completedAt ?? '')) names.set(key, { item, count: (previous?.count ?? 0) + 1 });
      else previous.count++;
    }
    const active = new Set(this.activeItems().map((item) => item.name.toLowerCase()));
    return [...names.values()].filter(({ item }) => !active.has(item.name.toLowerCase()))
      .sort((first, second) => second.count - first.count || (second.item.completedAt ?? '').localeCompare(first.item.completedAt ?? ''));
  });
  readonly staples = computed(() => {
    const now = new Date();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (now.getDay() + 6) % 7);
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 7);
    const seen = new Set(this.activeItems().map((item) => item.name.toLowerCase()));
    return this.completedItems().filter((item) => {
      if (!item.completedAt) return false;
      const date = new Date(item.completedAt);
      const key = item.name.toLowerCase();
      if (date < start || date >= end || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });
  private readonly today = signal(this.localDate());
  readonly todayGroups = computed(() => {
    const entries = this.store.lists().flatMap((list) => list.items.filter((item) => !item.completed).map((item) => ({ list, item })));
    const date = this.today();
    return [
      { label: 'Overdue', entries: entries.filter(({ list, item }) => list.kind === 'chore' && !!item.details.due_date && item.details.due_date < date) },
      { label: 'Due today', entries: entries.filter(({ list, item }) => list.kind === 'chore' && item.details.due_date === date) },
      { label: 'Shopping list', entries: entries.filter(({ list }) => list.kind === 'grocery') },
    ];
  });

  constructor() {
    const refresh = () => { if (!document.hidden) { this.today.set(this.localDate()); void this.store.refresh(); } };
    const timer = setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    });
    refresh();
  }

  private localDate() {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  aisle(item: FamilyListItem) { return item.details.aisle || 'Unsorted'; }

  memberName(id: string | null) { return this.store.members().find((member) => member.user_id === id)?.display_name ?? 'Unassigned'; }

  selectList(listId: string) {
    this.store.selectList(listId);
    this.todayView.set(false);
    this.shopping.set(false);
    this.itemDetails = emptyDetails();
    this.cancelEdit();
  }

  async toggle(item: FamilyListItem) {
    await this.change(async () => {
      if (await this.store.completeItem(item.id, !item.completed)) {
        if (this.store.lists().some((list) => list.kind === 'grocery' && list.items.some((row) => row.id === item.id))) {
          this.undoItem.set({ id: item.id, completed: item.completed });
        }
        this.announcement.set(`${item.name} ${item.completed ? 'reopened' : 'completed'}`);
      }
    });
  }

  async undo() {
    const item = this.undoItem();
    if (item) await this.change(async () => {
      if (await this.store.completeItem(item.id, item.completed)) this.undoItem.set(null);
    });
  }

  async restore(items: FamilyListItem[]) {
    await this.change(async () => {
      if (items.length && await this.store.restoreItems(items)) this.announcement.set(`${items.length} items added`);
    });
  }

  private async change(action: () => Promise<void>) {
    if (this.changing()) return;
    this.changing.set(true);
    try { await action(); } finally { this.changing.set(false); }
  }

  normalizedDetails(details: ItemDetails, kind = this.selectedList()?.kind): ItemDetails {
    if (kind === 'grocery') return { ...emptyDetails(), aisle: details.aisle.trim() };
    if (kind === 'chore') return { ...details, aisle: '', due_date: details.due_date || null, rotate: details.repeat_cycle !== 'none' && details.rotate };
    return emptyDetails();
  }

  openCount(list: FamilyList): number {
    return list.items.filter((item) => !item.completed).length;
  }

  iconFor(kind: FamilyList['kind']): string {
    return kind === 'grocery' ? 'shopping_basket' : kind === 'chore' ? 'home_repair_service' : 'checklist';
  }

  colorFor(kind: FamilyList['kind']): string {
    if (kind === 'grocery') return 'symbol-mint';
    if (kind === 'chore') return 'symbol-coral';
    return 'symbol-gold';
  }

  startCreateList(): void {
    this.creatingList.set(true);
    this.newListTitle.set('');
  }

  cancelCreateList(): void {
    this.creatingList.set(false);
    this.newListTitle.set('');
  }

  async createList() {
    const title = this.newListTitle().trim();
    if (!title || !(await this.store.createList(title, this.newListKind))) return;
    this.selectList(this.store.selectedListId());
    this.creatingList.set(false);
    this.newListTitle.set('');
    this.announcement.set(`${title} list created`);
  }

  async addItem() {
    const name = this.itemName().trim();
    if (!name || !(await this.store.addItem(name, this.itemQuantity().trim(), this.itemNotes().trim(), this.normalizedDetails(this.itemDetails)))) return;
    this.itemName.set('');
    this.itemQuantity.set('');
    this.itemNotes.set('');
    this.itemDetails = emptyDetails();
    this.announcement.set(`${name} added`);
  }

  startEdit(item: FamilyListItem): void {
    this.editingItemId.set(item.id);
    this.editName.set(item.name);
    this.editQuantity.set(item.quantity);
    this.editNotes.set(item.notes);
    this.editDetails = { ...item.details };
  }

  cancelEdit(): void {
    this.editingItemId.set(null);
  }

  async saveEdit(itemId: string) {
    const name = this.editName().trim();
    if (!name || !(await this.store.updateItem(itemId, name, this.editQuantity(), this.editNotes(), this.normalizedDetails(this.editDetails)))) return;
    this.editingItemId.set(null);
    this.announcement.set(`${name} updated`);
  }

  async deleteItem(item: FamilyListItem) {
    if (!window.confirm(`Remove "${item.name}" from this list?`)) return;
    if (await this.store.deleteItem(item.id)) this.announcement.set(`${item.name} removed`);
  }
}
