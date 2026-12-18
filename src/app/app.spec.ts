import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { ListsComponent } from './features/lists/lists.component';
import { FamilyListsDemoStore } from './core/data/family-lists-demo.store';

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

  it('should render the lists workspace and identify the sample data', async () => {
    await TestBed.configureTestingModule({
      imports: [ListsComponent]
    }).compileComponents();

    const fixture = TestBed.createComponent(ListsComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.brand-name')?.textContent?.trim()).toBe('Family Lists');
    expect(compiled.querySelector('.demo-tag')?.textContent).toContain('DEMO DATA');
    expect(compiled.textContent).toContain('Oat milk');
  });
});

describe('FamilyListsDemoStore', () => {
  let store: FamilyListsDemoStore;

  beforeEach(() => {
    store = new FamilyListsDemoStore();
  });

  it('creates lists and supports item add, edit, complete, and delete', () => {
    expect(store.createList('  Pantry  ')).toBeTrue();
    expect(store.selectedList()?.title).toBe('Pantry');

    expect(store.addItem(' Beans ', '2 cans', 'No salt')).toBeTrue();
    const item = store.selectedList()?.items[0];
    expect(item?.name).toBe('Beans');
    expect(item?.addedBy).toBe('You');

    store.toggleItem(item!.id);
    expect(store.selectedList()?.items[0].completed).toBeTrue();

    expect(store.updateItem(item!.id, 'Black beans', '3 cans', '')).toBeTrue();
    expect(store.selectedList()?.items[0].name).toBe('Black beans');

    store.deleteItem(item!.id);
    expect(store.selectedList()?.items).toHaveSize(0);
  });

  it('rejects empty list and item names', () => {
    const listCount = store.lists().length;
    expect(store.createList('  ')).toBeFalse();
    expect(store.addItem('  ', '', '')).toBeFalse();
    expect(store.lists()).toHaveSize(listCount);
  });
});
