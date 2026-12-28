import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(() => localStorage.clear());
  it('renders Parchi hero and order book', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Orders tab gone');
    expect(el.textContent).toContain('Order book');
    expect(el.textContent).toContain('not affiliated');
    expect(el.querySelector('.ai-line')?.textContent).toContain('AI');
  });

  it('starts with an empty book and no demo data', async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(fixture.componentInstance.orders()).toEqual([]);
    expect(el.querySelector('.empty')?.textContent).toContain('No orders yet');
    expect(el.textContent).not.toContain('Clear demo');
    expect(el.textContent).not.toContain('Ayesha Khan');
    expect(el.textContent).not.toContain('\u2014');
    expect(el.textContent).not.toContain('\u2013');
  });

  it('drops untouched demo rows from storage but keeps real orders', async () => {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem(
      'parchi-orders-v1',
      JSON.stringify([
        {
          id: 'P-2841',
          createdAt: today,
          name: 'Ayesha Khan',
          phone: '03000000001',
          city: 'Lahore',
          address: '',
          items: '3-piece lawn suit, mint',
          qty: 1,
          amount: 4850,
          advance: 0,
          payment: 'COD',
          status: 'new',
          tid: '',
          shotHash: '',
          synthetic: true,
        },
        {
          id: 'P-2900',
          createdAt: today,
          name: 'Real Customer',
          phone: '03219999999',
          city: 'Karachi',
          address: 'House 1',
          items: 'Kurta',
          qty: 1,
          amount: 2000,
          advance: 0,
          payment: 'COD',
          status: 'new',
          tid: '',
          shotHash: '',
        },
      ]),
    );
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const orders = fixture.componentInstance.orders();
    expect(orders.map((o) => o.id)).toEqual(['P-2900']);
    expect(orders[0].name).toBe('Real Customer');
  });
});
