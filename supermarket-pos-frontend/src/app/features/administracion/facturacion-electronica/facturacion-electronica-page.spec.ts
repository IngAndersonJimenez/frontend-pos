import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { FacturacionElectronicaPage } from './facturacion-electronica-page';

describe('FacturacionElectronicaPage', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FacturacionElectronicaPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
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

  it('shows demo restriction notice and hides configuration form when bloqueadoPorDemo is true', () => {
    const fixture = TestBed.createComponent(FacturacionElectronicaPage);
    fixture.detectChanges();

    http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/configuracion`).flush({
      id: null,
      empresaId: 1,
      proveedor: 'LAFACTURA',
      ambiente: 'PRUEBAS',
      urlApi: null,
      usuarioApi: null,
      tieneClaveConfigurada: false,
      prefijoDefecto: 'SETP',
      ciudadDefecto: 'No Reporta',
      codigoMunicipioDefecto: '11001',
      notaDefecto: null,
      habilitado: false,
      envioAutomatico: true,
      facturasLimite: 300,
      facturasEmitidas: 0,
      facturasDisponibles: 300,
      origenConfiguracion: 'TP_CONFIGURACION',
      bloqueadoPorDemo: true,
    });

    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/facturacion-electronica/documentos`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 10,
    });

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('No disponible en demo');
    expect(el.textContent).toContain('Disponible al adquirir un plan');
    expect(el.querySelector('form.fe-form')).toBeNull();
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

  it('shows RUT upload form when plan is active and electronic billing is pending, and submits FormData', () => {
    const fixture = TestBed.createComponent(FacturacionElectronicaPage);
    fixture.detectChanges();

    http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/configuracion`).flush({
      id: null,
      empresaId: 1,
      proveedor: 'LAFACTURA',
      ambiente: 'PRUEBAS',
      urlApi: null,
      usuarioApi: null,
      tieneClaveConfigurada: false,
      prefijoDefecto: 'SETP',
      ciudadDefecto: 'No Reporta',
      codigoMunicipioDefecto: '11001',
      notaDefecto: null,
      habilitado: false,
      envioAutomatico: true,
      facturasLimite: 300,
      facturasEmitidas: 0,
      facturasDisponibles: 300,
      origenConfiguracion: 'TP_CONFIGURACION',
      bloqueadoPorDemo: false,
    });

    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/facturacion-electronica/documentos`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 10,
    });

    const subBase = environment.subscriptionApiUrl.replace(/\/$/, '');
    http.expectOne(`${subBase}/electronic-billing/activation-request/status`).flush(null, {
      status: 204,
      statusText: 'No Content',
    });

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('RUT reciente en formato PDF');
    const fileInput = el.querySelector('#rut-file-input') as HTMLInputElement;
    expect(fileInput).not.toBeNull();

    const pdfFile = new File(['%PDF-1.7 test'], 'rut-empresa.pdf', { type: 'application/pdf' });
    Object.defineProperty(fileInput, 'files', { value: [pdfFile], configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const submitBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Enviar RUT y solicitar activación'),
    ) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(false);
    submitBtn.click();

    const postReq = http.expectOne(`${subBase}/electronic-billing/activation-request`);
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body instanceof FormData).toBe(true);
    const uploaded = (postReq.request.body as FormData).get('rut') as File;
    expect(uploaded).not.toBeNull();
    expect(uploaded.name).toBe('rut-empresa.pdf');
    expect(uploaded.size).toBe(pdfFile.size);

    postReq.flush({
      id: 10,
      estado: 'PENDIENTE',
      nombreArchivoRut: 'rut-empresa.pdf',
      tamanoArchivoBytes: pdfFile.size,
      correoEnviado: true,
      creadoEn: '2026-12-27T21:20:00',
      actualizadoEn: null,
    });

    fixture.detectChanges();
    expect(el.textContent).toContain('En revisión');
    expect(el.textContent).toContain('rut-empresa.pdf');
  });

  it('rejects non-PDF files on client side before sending', () => {
    const fixture = TestBed.createComponent(FacturacionElectronicaPage);
    fixture.detectChanges();

    http.expectOne(`${environment.apiUrl}/v1/facturacion-electronica/configuracion`).flush({
      id: null,
      empresaId: 1,
      proveedor: 'LAFACTURA',
      ambiente: 'PRUEBAS',
      urlApi: null,
      usuarioApi: null,
      tieneClaveConfigurada: false,
      prefijoDefecto: 'SETP',
      ciudadDefecto: 'No Reporta',
      codigoMunicipioDefecto: '11001',
      notaDefecto: null,
      habilitado: false,
      envioAutomatico: true,
      facturasLimite: 300,
      facturasEmitidas: 0,
      facturasDisponibles: 300,
      origenConfiguracion: 'TP_CONFIGURACION',
      bloqueadoPorDemo: false,
    });
    http.expectOne((r) => r.url === `${environment.apiUrl}/v1/facturacion-electronica/documentos`).flush({
      content: [],
      totalElements: 0,
      totalPages: 0,
      number: 0,
      size: 10,
    });
    const subBase = environment.subscriptionApiUrl.replace(/\/$/, '');
    http.expectOne(`${subBase}/electronic-billing/activation-request/status`).flush(null, {
      status: 204,
      statusText: 'No Content',
    });

    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const fileInput = el.querySelector('#rut-file-input') as HTMLInputElement;
    const badFile = new File(['hello'], 'rut.png', { type: 'image/png' });
    Object.defineProperty(fileInput, 'files', { value: [badFile], configurable: true });
    fileInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(el.textContent).toContain('debe ser el RUT en formato PDF');
  });
});
