import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { ListsComponent } from './features/lists/lists.component';
import { emptyDetails, FamilyList, FamilyListsStore } from './core/data/family-lists.store';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('shows grocery and overdue chores in Today and supports checkoff and undo', async () => {
    const lists = signal<FamilyList[]>([
      { id: 'groceries', title: 'Groceries', kind: 'grocery', items: [
        { id: 'milk', name: 'Milk', quantity: '1 gallon', notes: '', completed: false, addedBy: 'Member', updatedAt: '', completedAt: null, details: emptyDetails() },
      ] },
      { id: 'chores', title: 'Household Tasks', kind: 'chore', items: [
        { id: 'trash', name: 'Trash', quantity: '', notes: '', completed: false, addedBy: 'Member', updatedAt: '', completedAt: null, details: { ...emptyDetails(), due_date: '2000-01-01' } },
      ] },
    ]);
    const completeItem = jasmine.createSpy('completeItem').and.resolveTo(true);
    const store = {
      household: signal({ id: 'home', name: 'Test household' }), lists, selectedList: () => lists()[0],
      selectedListId: signal('groceries'), openItemCount: () => 2, error: signal(''), members: signal([]),
      refresh: jasmine.createSpy('refresh').and.resolveTo(undefined), completeItem,
    };
    await TestBed.configureTestingModule({
      imports: [ListsComponent]
    }).overrideComponent(ListsComponent, { set: { providers: [{ provide: FamilyListsStore, useValue: store }] } }).compileComponents();

    const fixture = TestBed.createComponent(ListsComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.brand-name')?.textContent?.trim()).toBe('Family Lists');
    compiled.querySelector<HTMLButtonElement>('[aria-label="Today"]')?.click();
    fixture.detectChanges();
    expect(compiled.querySelector('h1')?.textContent).toBe('Today');
    expect(fixture.componentInstance.todayGroups().map((group) => group.entries.map(({ item }) => item.id)))
      .toEqual([['trash'], [], ['milk']]);
    await fixture.componentInstance.toggle(lists()[0].items[0]);
    await fixture.componentInstance.undo();
    expect(completeItem.calls.allArgs()).toEqual([['milk', true], ['milk', false]]);
  });
});
