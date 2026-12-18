import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '../../../environments/environment';
import { InventarioPage } from './inventario-page';

describe('InventarioPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [InventarioPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('loads branch, warehouse, stock, and submits an entry adjustment', () => {
    const fixture = TestBed.createComponent(InventarioPage);
    fixture.detectChanges();

    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/sucursales`).flush({
      content: [{ id: 1, codigo: 'SUC1', nombre: 'Principal', activo: true }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/productos`).flush({
      content: [
        {
          id: 1,
          sku: '7702177022245',
          descripcion: 'Leche Entera 1L',
          nombreFactura: 'Leche Entera',
          permiteFraccion: false,
          controlaVencimiento: false,
          activo: true,
          precioVenta: 5000,
          codigosBarras: [],
          presentaciones: [],
          impuestos: [],
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 200,
    });

    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/bodegas` && r.params.get('sucursalId') === '1').flush([
      { id: 1, sucursalId: 1, codigo: 'BD001', nombre: 'Bodega Principal', activo: true },
    ]);

    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/inventario/bodegas/1`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 15,
    });
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/inventario/bodegas/1/lotes`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 1,
    });

    const component = fixture.componentInstance as unknown as {
      openAdjustModal(): void;
      submitAdjustment(): void;
      adjustQuantity: number;
      adjustUnitCost: number;
      adjustObservation: string;
      stockItems(): Array<{ productoId: number; disponible: number | string }>;
      notice(): string;
    };

    component.openAdjustModal();
    component.adjustQuantity = 12;
    component.adjustUnitCost = 3400;
    component.adjustObservation = 'Carga inicial';
    component.submitAdjustment();

    const adjustReq = http.expectOne(`${environment.apiUrl}/v1/inventario/ajustes`);
    expect(adjustReq.request.method).toBe('POST');
    expect(adjustReq.request.body).toMatchObject({
      productoId: 1,
      bodegaId: 1,
      cantidad: 12,
      entrada: true,
      costoUnitario: 3400,
      observacion: 'Carga inicial',
    });
    adjustReq.flush({
      productoId: 1,
      bodegaId: 1,
      disponible: 12,
      costoPromedio: 3400,
      sku: '7702177022245',
      descripcion: 'Leche Entera 1L',
      controlaVencimiento: false,
      permiteFraccion: false,
      actualizadoEn: '2026-12-17T17:20:00',
    });

    // Reloads warehouse stock + expiring count
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/inventario/bodegas/1`).flush({
      content: [
        {
          productoId: 1,
          bodegaId: 1,
          disponible: 12,
          costoPromedio: 3400,
          sku: '7702177022245',
          descripcion: 'Leche Entera 1L',
          controlaVencimiento: false,
          permiteFraccion: false,
          actualizadoEn: '2026-12-17T17:20:00',
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 15,
    });
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/inventario/bodegas/1/lotes`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 1,
    });

    expect(component.stockItems()).toHaveLength(1);
    expect(component.notice()).toContain('Nuevo saldo disponible: 12');
  });
});
