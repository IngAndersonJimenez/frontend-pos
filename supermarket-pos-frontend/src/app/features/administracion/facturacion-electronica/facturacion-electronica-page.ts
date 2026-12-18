import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { ElectronicBillingConfig, ElectronicDocumentResponse } from '../../ventas/models/pos.models';
import { PosApi } from '../../ventas/services/pos-api';

interface DocumentRow {
  id: number;
  consecutivoVenta: string;
  numeroDocumentoExterno: string;
  cliente: string;
  estado: string;
  cufeCorto: string;
  mensaje: string;
  raw: ElectronicDocumentResponse;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, PageHeader, SearchInput, DataTable],
  selector: 'app-facturacion-electronica-page',
  styleUrl: './facturacion-electronica-page.scss',
  templateUrl: './facturacion-electronica-page.html',
})
export class FacturacionElectronicaPage implements OnInit {
  private readonly api = inject(PosApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loadingConfig = signal(false);
  protected readonly savingConfig = signal(false);
  protected readonly loadingDocs = signal(false);
  protected readonly actionBusy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly hasSavedPassword = signal(false);
  protected ambiente: 'PRUEBAS' | 'PRODUCCION' = 'PRUEBAS';
  protected urlApi = 'https://wrk.tas-la.com/facturacion.v30/invoice/';
  protected usuarioApi = '';
  protected claveApi = '';
  protected prefijoDefecto = 'SETP';
  protected ciudadDefecto = 'Bogotá D.C.';
  protected codigoMunicipioDefecto = '11001';
  protected notaDefecto = '';
  protected habilitado = false;
  protected envioAutomatico = true;

  protected readonly search = signal('');
  protected readonly estadoFilter = signal('');
  protected readonly docsPage = signal<PageResult<ElectronicDocumentResponse>>({
    content: [],
    totalElements: 0,
    totalPages: 0,
    number: 0,
    size: 10,
  });

  protected readonly columns: DataTableColumn[] = [
    { key: 'consecutivoVenta', label: 'Venta POS' },
    { key: 'numeroDocumentoExterno', label: 'Doc. DIAN' },
    { key: 'cliente', label: 'Adquirente' },
    { key: 'estado', label: 'Estado DIAN' },
    { key: 'cufeCorto', label: 'CUFE / Tascode' },
    { key: 'mensaje', label: 'Respuesta' },
  ];

  protected readonly actions: DataTableAction[] = [
    { id: 'retry', label: 'Emitir / Reintentar' },
    { id: 'verify', label: 'Verificar estado' },
  ];

  protected readonly rows = computed<DocumentRow[]>(() =>
    this.docsPage().content.map((doc) => ({
      id: doc.id,
      consecutivoVenta: doc.consecutivoVenta,
      numeroDocumentoExterno: doc.numeroDocumentoExterno || `${doc.prefijo}-${doc.numeroInterno}`,
      cliente: doc.nombreCliente ? `${doc.nombreCliente} (${doc.documentoCliente ?? '—'})` : '—',
      estado: doc.estado,
      cufeCorto: doc.cufe ? `${doc.cufe.slice(0, 14)}…` : (doc.tascode || '—'),
      mensaje: doc.mensajeRespuesta || '—',
      raw: doc,
    })),
  );

  ngOnInit(): void {
    this.loadConfig();
    this.loadDocuments(0, 10);
  }

  protected loadConfig(): void {
    this.loadingConfig.set(true);
    this.api
      .getElectronicBillingConfig()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cfg) => {
          this.applyConfig(cfg);
          this.loadingConfig.set(false);
        },
        error: (err: unknown) => {
          this.loadingConfig.set(false);
          this.error.set(httpErrorMessage(err, 'No se pudo cargar la configuración de facturación electrónica.'));
        },
      });
  }

  protected saveConfig(): void {
    if (this.savingConfig()) return;
    this.savingConfig.set(true);
    this.error.set('');
    this.notice.set('');
    this.api
      .saveElectronicBillingConfig({
        proveedor: 'LAFACTURA',
        ambiente: this.ambiente,
        urlApi: this.urlApi.trim() || null,
        usuarioApi: this.usuarioApi.trim() || null,
        claveApi: this.claveApi.trim() || null,
        prefijoDefecto: this.prefijoDefecto.trim() || 'SETP',
        ciudadDefecto: this.ciudadDefecto.trim() || 'Bogotá D.C.',
        codigoMunicipioDefecto: this.codigoMunicipioDefecto.trim() || '11001',
        notaDefecto: this.notaDefecto.trim() || null,
        habilitado: this.habilitado,
        envioAutomatico: this.envioAutomatico,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.savingConfig.set(false);
          this.claveApi = '';
          this.applyConfig(saved);
          this.notice.set('Configuración de LaFactura.co guardada correctamente.');
        },
        error: (err: unknown) => {
          this.savingConfig.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible guardar la configuración.'));
        },
      });
  }

  protected loadDocuments(page = this.docsPage().number, size = this.docsPage().size): void {
    this.loadingDocs.set(true);
    this.api
      .electronicDocuments({
        page,
        size,
        estado: this.estadoFilter() || undefined,
        q: this.search() || undefined,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (pageData) => {
          this.docsPage.set(pageData);
          this.loadingDocs.set(false);
        },
        error: (err: unknown) => {
          this.loadingDocs.set(false);
          this.error.set(httpErrorMessage(err, 'No se pudieron consultar los documentos electrónicos.'));
        },
      });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.loadDocuments(0, this.docsPage().size);
  }

  protected onEstadoFilterChange(value: string): void {
    this.estadoFilter.set(value);
    this.loadDocuments(0, this.docsPage().size);
  }

  protected onPageChange(event: { page: number; size: number }): void {
    this.loadDocuments(event.page, event.size);
  }

  protected onAction(event: { action: string; row: object }): void {
    if (this.actionBusy()) return;
    const doc = (event.row as DocumentRow).raw;
    this.actionBusy.set(true);
    this.error.set('');
    this.notice.set('');

    const req$ =
      event.action === 'verify'
        ? this.api.verifyElectronicDocument(doc.id)
        : this.api.emitElectronicInvoice(doc.facturaVentaId);

    req$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (updated) => {
        this.actionBusy.set(false);
        this.notice.set(`Documento ${updated.consecutivoVenta}: estado ${updated.estado} (${updated.mensajeRespuesta || 'OK'}).`);
        this.loadDocuments();
      },
      error: (err: unknown) => {
        this.actionBusy.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible completar la operación con LaFactura.co.'));
      },
    });
  }

  private applyConfig(cfg: ElectronicBillingConfig): void {
    this.ambiente = cfg.ambiente === 'PRODUCCION' ? 'PRODUCCION' : 'PRUEBAS';
    this.urlApi = cfg.urlApi || 'https://wrk.tas-la.com/facturacion.v30/invoice/';
    this.usuarioApi = cfg.usuarioApi || '';
    this.hasSavedPassword.set(cfg.tieneClaveConfigurada);
    this.prefijoDefecto = cfg.prefijoDefecto || 'SETP';
    this.ciudadDefecto = cfg.ciudadDefecto || 'Bogotá D.C.';
    this.codigoMunicipioDefecto = cfg.codigoMunicipioDefecto || '11001';
    this.notaDefecto = cfg.notaDefecto || '';
    this.habilitado = cfg.habilitado;
    this.envioAutomatico = cfg.envioAutomatico;
  }
}
