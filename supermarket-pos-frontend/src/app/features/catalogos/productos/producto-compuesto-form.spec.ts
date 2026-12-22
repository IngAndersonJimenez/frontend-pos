import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../environments/environment';
import { ProductoCompuestoForm } from './producto-compuesto-form';
import { CrearProductoCompuestoRequest } from './producto.model';

describe('ProductoCompuestoForm', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductoCompuestoForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('computes max armable from component stock, blocks exceeding max, and emits valid request', () => {
    const fixture = TestBed.createComponent(ProductoCompuestoForm);
    fixture.componentInstance.medidas = [
      { id: 1, descripcion: 'Unidad', abreviatura: 'UND', tipoMedida: 'UNIDAD', activo: true },
    ];
    fixture.detectChanges();

    http
      .expectOne((r) => r.url === `${environment.apiUrl}/v1/sucursales`)
      .flush({
        content: [{ id: 1, empresaId: 1, codigo: 'SUC1', nombre: 'Principal', direccion: null, telefono: null, activo: true }],
        totalElements: 1,
        totalPages: 1,
        number: 0,
        size: 100,
      });

    http
      .expectOne((r) => r.url === `${environment.apiUrl}/v1/bodegas` && r.params.get('sucursalId') === '1')
      .flush([{ id: 10, sucursalId: 1, codigo: 'BD001', nombre: 'Principal', activo: true }]);

    http
      .expectOne((r) => r.url === `${environment.apiUrl}/v1/inventario/bodegas/10`)
      .flush({
        content: [
          {
            productoId: 1015,
            bodegaId: 10,
            disponible: 8,
            reservado: 0,
            costoPromedio: 20000,
            sku: '1015',
            descripcion: 'Vino de uva',
            controlaVencimiento: false,
            permiteFraccion: false,
            esCompuesto: false,
            actualizadoEn: null,
          },
          {
            productoId: 1016,
            bodegaId: 10,
            disponible: 10,
            reservado: 0,
            costoPromedio: 8000,
            sku: '1016',
            descripcion: 'Galletas Caravana',
            controlaVencimiento: false,
            permiteFraccion: false,
            esCompuesto: false,
            actualizadoEn: null,
          },
          {
            productoId: 9999,
            bodegaId: 10,
            disponible: 5,
            reservado: 0,
            costoPromedio: 0,
            sku: '9999',
            descripcion: 'Combo ya compuesto',
            controlaVencimiento: false,
            permiteFraccion: false,
            esCompuesto: true,
            actualizadoEn: null,
          },
        ],
        totalElements: 3,
        totalPages: 1,
        number: 0,
        size: 200,
      });

    const comp = fixture.componentInstance as unknown as {
      availableStockCandidates(): Array<{ productoId: number }>;
      addComponent(item: {
        productoId: number;
        bodegaId: number;
        disponible: number;
        costoPromedio: number;
        sku: string;
        descripcion: string;
        controlaVencimiento: boolean;
        permiteFraccion: boolean;
        actualizadoEn: null;
      }): void;
      maximoArmable(): number;
      costoReferenciaUnitario(): number;
      validationError(): string;
      sku: string;
      descripcion: string;
      precioVenta: number | null;
      cantidadInicial: number;
      submit(): void;
    };

    // Excludes existing compound products from candidates
    expect(comp.availableStockCandidates().map((c) => c.productoId)).toEqual([1015, 1016]);

    comp.addComponent({
      productoId: 1015,
      bodegaId: 10,
      disponible: 8,
      costoPromedio: 20000,
      sku: '1015',
      descripcion: 'Vino de uva',
      controlaVencimiento: false,
      permiteFraccion: false,
      actualizadoEn: null,
    });
    comp.addComponent({
      productoId: 1016,
      bodegaId: 10,
      disponible: 10,
      costoPromedio: 8000,
      sku: '1016',
      descripcion: 'Galletas Caravana',
      controlaVencimiento: false,
      permiteFraccion: false,
      actualizadoEn: null,
    });

    expect(comp.maximoArmable()).toBe(8);
    expect(comp.costoReferenciaUnitario()).toBe(28000);

    let emitted: CrearProductoCompuestoRequest | undefined;
    fixture.componentInstance.saved.subscribe((req) => (emitted = req));

    comp.sku = '1017';
    comp.descripcion = 'Ancheta 1';
    comp.precioVenta = 45000;
    comp.cantidadInicial = 9;
    comp.submit();

    expect(emitted).toBeUndefined();
    expect(comp.validationError()).toContain('8');

    comp.cantidadInicial = 8;
    fixture.detectChanges();
    const submitBtn = fixture.nativeElement.querySelector('app-form-actions button.button--primary') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(false);
    submitBtn.click();

    expect(comp.validationError()).toBe('');
    expect(emitted).toBeDefined();
    expect(emitted?.sku).toBe('1017');
    expect(emitted?.bodegaId).toBe(10);
    expect(emitted?.cantidadInicial).toBe(8);
    expect(emitted?.componentes).toEqual([
      { productoHijoId: 1015, cantidad: 1 },
      { productoHijoId: 1016, cantidad: 1 },
    ]);
  });
});
