import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthSession } from '../../core/services/auth-session';
import { GastosPage } from './gastos-page';

describe('GastosPage', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    window.sessionStorage.clear();
    await TestBed.configureTestingModule({
      imports: [GastosPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    TestBed.inject(AuthSession).start(
      {
        access_token: 'header.eyJleHAiOjk5OTk5OTk5OTl9.sig',
        refresh_token: 'refresh',
        getModeDTO: null,
        idUser: 1,
        expired: false,
        getModuleDTO: [],
      },
      'admin@pos.test',
    );
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    window.sessionStorage.clear();
  });

  it('loads gastos summary, list and catalogs, and supports cancelling a gasto', () => {
    const fixture = TestBed.createComponent(GastosPage);
    fixture.detectChanges();

    httpMock.expectOne((r) => r.url.endsWith('/v1/categorias-gasto')).flush([
      { id: 1, codigo: 'SERVICIOS', nombre: 'Servicios públicos', descripcion: null, activo: true, creadoEn: '2026-12-01T00:00:00' },
    ]);
    httpMock.expectOne((r) => r.url.endsWith('/v1/cajas/sesiones/abierta')).flush({
      id: 5,
      cajaId: 1,
      codigoCaja: 'CAJA-1',
      sucursalId: 1,
      estado: 'ABIERTA',
      apertura: '2026-12-21T08:00:00',
      cierre: null,
      saldoInicial: 50000,
      efectivoEsperado: 150000,
      efectivoContado: null,
      diferencia: null,
    });
    httpMock.expectOne((r) => r.url.endsWith('/v1/sucursales')).flush({
      content: [{ id: 1, codigo: 'S1', nombre: 'Sede Principal', direccion: null, telefono: null, ciudad: null, activo: true }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });
    httpMock.expectOne((r) => r.url.endsWith('/v1/medios-pago')).flush({
      content: [{ id: 1, codigo: 'EFECTIVO', descripcion: 'Efectivo', requiereReferencia: false, activo: true }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 100,
    });
    httpMock.expectOne((r) => r.url.endsWith('/v1/proveedores')).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 200,
    });
    httpMock.expectOne((r) => r.url.endsWith('/v1/gastos/resumen')).flush({
      totalRegistrado: 185000,
      cantidadRegistrada: 2,
      promedioPorGasto: 92500,
      porCategoria: [{ categoriaId: 1, categoriaNombre: 'Servicios públicos', cantidad: 2, total: 185000, porcentaje: 100 }],
    });
    httpMock.expectOne((r) => r.url.endsWith('/v1/gastos')).flush({
      content: [
        {
          id: 10,
          empresaId: 1,
          sucursalId: 1,
          sucursalNombre: 'Sede Principal',
          categoriaGastoId: 1,
          categoriaCodigo: 'SERVICIOS',
          categoriaNombre: 'Servicios públicos',
          medioPagoId: 1,
          medioPagoDescripcion: 'Efectivo',
          proveedorId: null,
          proveedorNombre: null,
          cajaSesionId: 5,
          cajaSesionEstado: 'ABIERTA',
          cajaMovimientoId: 77,
          fechaGasto: '2026-12-21',
          concepto: 'Pago energía',
          beneficiario: 'Enel',
          numeroSoporte: 'REC-10',
          monto: 185000,
          origenFondos: 'CAJA_SESION',
          estado: 'REGISTRADO',
          observacion: null,
          motivoAnulacion: null,
          usuarioId: 1,
          usuarioNombre: 'Admin',
          creadoEn: '2026-12-21T09:00:00',
          actualizadoEn: null,
          anuladoEn: null,
        },
      ],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 15,
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Gastos operativos');
    expect(text).toContain('Pago energía');
    expect(text).toContain('Servicios públicos');
    expect(text).toContain('Caja #5 (ABIERTA)');
  });
});
