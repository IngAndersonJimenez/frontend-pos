import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { ProductSearchPicker, SelectedProductSummary } from './product-search-picker';

describe('ProductSearchPicker', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [ProductSearchPicker],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('queries backend server-side (page size 12) on typing instead of loading entire catalog', () => {
    const fixture = TestBed.createComponent(ProductSearchPicker);
    const emitted: Array<SelectedProductSummary | null> = [];
    fixture.componentInstance.selectedChange.subscribe((v) => emitted.push(v));
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      onQueryInput(v: string): void;
      select(item: SelectedProductSummary): void;
      results(): SelectedProductSummary[];
    };

    component.onQueryInput('fuze');
    vi.advanceTimersByTime(240);

    const req = http.expectOne(
      (r) =>
        r.url === `${environment.apiUrl}/v1/productos` &&
        r.params.get('q') === 'fuze' &&
        r.params.get('activo') === 'true' &&
        r.params.get('size') === '12',
    );
    req.flush({
      content: [
        { id: 10, sku: '160186', descripcion: 'FUZE NEGRO DURAZNO 400ML', activo: true },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 12,
    });

    expect(component.results()).toHaveLength(1);
    component.select(component.results()[0]);
    expect(emitted[0]).toEqual({ id: 10, sku: '160186', descripcion: 'FUZE NEGRO DURAZNO 400ML' });
  });

  it('matches immediately by barcode when Enter is pressed from a scanner', () => {
    const fixture = TestBed.createComponent(ProductSearchPicker);
    const emitted: Array<SelectedProductSummary | null> = [];
    fixture.componentInstance.selectedChange.subscribe((v) => emitted.push(v));
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      onQueryInput(v: string): void;
      onKeydown(e: KeyboardEvent): void;
    };

    component.onQueryInput('7702177022245');
    component.onKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));

    const barcodeReq = http.expectOne(`${environment.apiUrl}/v1/productos/codigo-barras/7702177022245`);
    barcodeReq.flush({
      id: 1,
      sku: '7702177022245',
      descripcion: 'LECHE ENTERA ALQUERIA',
      activo: true,
    });

    expect(emitted[0]).toEqual({ id: 1, sku: '7702177022245', descripcion: 'LECHE ENTERA ALQUERIA' });
  });
});
