import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { ElectronicBuyerDraft, ElectronicBuyerForm } from './electronic-buyer-form';

describe('ElectronicBuyerForm', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [ElectronicBuyerForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('auto-searches by document number and auto-fills name and email without requiring manual input', () => {
    const fixture = TestBed.createComponent(ElectronicBuyerForm);
    fixture.componentInstance.companyId = 1;
    const emitted: ElectronicBuyerDraft[] = [];
    fixture.componentInstance.draftChanged.subscribe((draft) => emitted.push(draft));
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      onDocumentNumberInput(value: string): void;
      customerName: string;
      customerEmail: string;
      matchedCustomer: { id: number; nombre: string } | null;
      hasCompleteAutoFilledData: boolean;
    };

    component.onDocumentNumberInput('1020304050');
    vi.advanceTimersByTime(260);

    const searchReq = http.expectOne(
      (req) =>
        req.url === `${environment.apiUrl}/v1/clientes` &&
        req.params.get('empresaId') === '1' &&
        req.params.get('q') === '1020304050',
    );
    expect(searchReq.request.method).toBe('GET');
    searchReq.flush({
      content: [
        {
          id: 55,
          empresaId: 1,
          tipoDocumento: 'CC',
          numeroDocumento: '1020304050',
          nombre: 'Laura Martínez',
          correo: 'laura@ejemplo.co',
          telefono: '3001234567',
          direccion: 'Calle 10',
          activo: true,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });
    fixture.detectChanges();

    expect(component.matchedCustomer?.id).toBe(55);
    expect(component.customerName).toBe('Laura Martínez');
    expect(component.customerEmail).toBe('laura@ejemplo.co');
    expect(component.hasCompleteAutoFilledData).toBe(true);
    expect(emitted[emitted.length - 1]).toMatchObject({
      documentType: 'CC',
      documentNumber: '1020304050',
      customerName: 'Laura Martínez',
      customerEmail: 'laura@ejemplo.co',
    });

    // Name and email inputs are replaced by read-only auto-filled summary when complete
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('input[name="feCustomerName"]')).toBeNull();
    expect(el.querySelector('input[name="feCustomerEmail"]')).toBeNull();
    expect(el.textContent).toContain('Laura Martínez');
    expect(el.textContent).toContain('laura@ejemplo.co');
  });

  it('auto-searches by name/business name and shows clickable suggestions that auto-fill all fields', () => {
    const fixture = TestBed.createComponent(ElectronicBuyerForm);
    fixture.componentInstance.companyId = 1;
    fixture.detectChanges();

    const component = fixture.componentInstance as unknown as {
      onCustomerNameInput(value: string): void;
      applyCustomer(customer: unknown): void;
      suggestions: Array<{ id: number; nombre: string }>;
      documentNumber: string;
      customerEmail: string;
      matchedCustomer: { id: number } | null;
    };

    component.onCustomerNameInput('Distribuidora');
    vi.advanceTimersByTime(260);

    const searchReq = http.expectOne(
      (req) =>
        req.url === `${environment.apiUrl}/v1/clientes` &&
        req.params.get('q') === 'Distribuidora',
    );
    searchReq.flush({
      content: [
        {
          id: 71,
          empresaId: 1,
          tipoDocumento: 'NIT',
          numeroDocumento: '900123456',
          nombre: 'Distribuidora Norte SAS',
          correo: 'fe@norte.co',
          telefono: null,
          direccion: null,
          activo: true,
        },
        {
          id: 72,
          empresaId: 1,
          tipoDocumento: 'NIT',
          numeroDocumento: '900654321',
          nombre: 'Distribuidora Sur SAS',
          correo: 'fe@sur.co',
          telefono: null,
          direccion: null,
          activo: true,
        },
      ],
      totalElements: 2,
      totalPages: 1,
      number: 0,
      size: 100,
    });
    fixture.detectChanges();

    expect(component.suggestions).toHaveLength(2);
    component.applyCustomer(component.suggestions[0]);
    expect(component.matchedCustomer?.id).toBe(71);
    expect(component.documentNumber).toBe('900123456');
    expect(component.customerEmail).toBe('fe@norte.co');
  });
});
