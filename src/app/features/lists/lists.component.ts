import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FamilyList, FamilyListItem, FamilyListsDemoStore } from '../../core/data/family-lists-demo.store';

@Component({
  selector: 'app-lists',
  imports: [
    FormsModule,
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
  readonly store = inject(FamilyListsDemoStore);
  readonly selectedList = this.store.selectedList;
  readonly showHousehold = signal(false);
  readonly creatingList = signal(false);
  readonly newListTitle = signal('');
  readonly itemName = signal('');
  readonly itemQuantity = signal('');
  readonly itemNotes = signal('');
  readonly editingItemId = signal<string | null>(null);
  readonly editName = signal('');
  readonly editQuantity = signal('');
  readonly editNotes = signal('');
  readonly announcement = signal('');
  readonly activeItems = computed(
    () => this.selectedList()?.items.filter((item) => !item.completed) ?? []
  );
  readonly completedItems = computed(
    () => this.selectedList()?.items.filter((item) => item.completed) ?? []
  );

  openCount(list: FamilyList): number {
    return list.items.filter((item) => !item.completed).length;
  }

  iconFor(listId: string): string {
    if (listId === 'groceries') return 'shopping_basket';
    if (listId === 'costco') return 'storefront';
    return 'home_repair_service';
  }

  colorFor(listId: string): string {
    if (listId === 'groceries') return 'symbol-mint';
    if (listId === 'costco') return 'symbol-coral';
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

  createList(): void {
    const title = this.newListTitle().trim();
    if (!this.store.createList(title)) return;
    this.creatingList.set(false);
    this.newListTitle.set('');
    this.announcement.set(`${title} list created in demo data`);
  }

  addItem(): void {
    const name = this.itemName().trim();
    if (!this.store.addItem(name, this.itemQuantity(), this.itemNotes())) return;
    this.itemName.set('');
    this.itemQuantity.set('');
    this.itemNotes.set('');
    this.announcement.set(`${name} added to demo list`);
  }

  startEdit(item: FamilyListItem): void {
    this.editingItemId.set(item.id);
    this.editName.set(item.name);
    this.editQuantity.set(item.quantity);
    this.editNotes.set(item.notes);
  }

  cancelEdit(): void {
    this.editingItemId.set(null);
  }

  saveEdit(itemId: string): void {
    const name = this.editName().trim();
    if (!this.store.updateItem(itemId, name, this.editQuantity(), this.editNotes())) return;
    this.editingItemId.set(null);
    this.announcement.set(`${name} updated in demo data`);
  }

  deleteItem(item: FamilyListItem): void {
    if (!window.confirm(`Remove "${item.name}" from this demo list?`)) return;
    this.store.deleteItem(item.id);
    this.announcement.set(`${item.name} removed from demo data`);
  }
}
