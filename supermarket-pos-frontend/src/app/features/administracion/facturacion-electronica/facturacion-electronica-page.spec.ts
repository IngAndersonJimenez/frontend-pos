import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { FacturacionElectronicaPage } from './facturacion-electronica-page';

describe('FacturacionElectronicaPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FacturacionElectronicaPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('displays read-only tp_configuracion status and hides technical provider credential fields', () => {
    const fixture = TestBed.createComponent(FacturacionElectronicaPage);
    fixture.detectChanges();

    const cfgReq = http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/configuracion`);
    cfgReq.flush({
      id: null,
      empresaId: 1,
      proveedor: 'LAFACTURA',
      ambiente: 'PRODUCCION',
      urlApi: null,
      usuarioApi: null,
      tieneClaveConfigurada: true,
      prefijoDefecto: 'FESP',
      ciudadDefecto: 'No Reporta',
      codigoMunicipioDefecto: '11001',
      notaDefecto: 'Factura generada automáticamente',
      habilitado: true,
      envioAutomatico: true,
      facturasLimite: 10000,
      facturasEmitidas: 154,
      facturasDisponibles: 9846,
      origenConfiguracion: 'TP_CONFIGURACION',
    });

    const docsReq = http.expectOne((r) => r.url === `${environment.apiUrl}/v1/facturacion-electronica/documentos`);
    docsReq.flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;

    expect(el.textContent).toContain('Habilitada');
    expect(el.textContent).toContain('FESP');
    expect(el.textContent).toContain('9,846 disponibles');
    expect(el.querySelector('input[name="usuarioApi"]')).toBeNull();
    expect(el.querySelector('input[name="claveApi"]')).toBeNull();
    expect(el.querySelector('input[name="urlApi"]')).toBeNull();
    expect(el.querySelector('input[name="prefijoDefecto"]')).toBeNull();
    expect(el.querySelector('select[name="ambiente"]')).toBeNull();
  });

  it('saves only commercial preferences (notaDefecto and envioAutomatico)', () => {
    const fixture = TestBed.createComponent(FacturacionElectronicaPage);
    fixture.detectChanges();

    http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/configuracion`).flush({
      id: null,
      empresaId: 1,
      proveedor: 'LAFACTURA',
      ambiente: 'PRODUCCION',
      urlApi: null,
      usuarioApi: null,
      tieneClaveConfigurada: true,
      prefijoDefecto: 'FESP',
      ciudadDefecto: 'No Reporta',
      codigoMunicipioDefecto: '11001',
      notaDefecto: 'Nota inicial',
      habilitado: true,
      envioAutomatico: true,
      facturasLimite: 10000,
      facturasEmitidas: 10,
      facturasDisponibles: 9990,
      origenConfiguracion: 'TP_CONFIGURACION',
    });
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/v1/facturacion-electronica/documentos`)
      .flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const form = el.querySelector('form.fe-form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));

    const putReq = http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/configuracion`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual({
      notaDefecto: 'Nota inicial',
      envioAutomatico: true,
    });
    putReq.flush({
      id: null,
      empresaId: 1,
      proveedor: 'LAFACTURA',
      ambiente: 'PRODUCCION',
      urlApi: null,
      usuarioApi: null,
      tieneClaveConfigurada: true,
      prefijoDefecto: 'FESP',
      ciudadDefecto: 'No Reporta',
      codigoMunicipioDefecto: '11001',
      notaDefecto: 'Nota inicial',
      habilitado: true,
      envioAutomatico: true,
      facturasLimite: 10000,
      facturasEmitidas: 10,
      facturasDisponibles: 9990,
      origenConfiguracion: 'TP_CONFIGURACION',
    });
  });
});
