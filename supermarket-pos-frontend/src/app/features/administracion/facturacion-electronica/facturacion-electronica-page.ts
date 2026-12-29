import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { ElectronicBillingConfig, ElectronicDocumentResponse } from '../../ventas/models/pos.models';
import { PosApi } from '../../ventas/services/pos-api';
import { SaasApi } from '../saas/saas-api';
import { ElectronicBillingActivationStatus } from '../saas/saas.model';

const MAX_RUT_SIZE_BYTES = 5 * 1024 * 1024;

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
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, PageHeader, SearchInput, DataTable],
  selector: 'app-facturacion-electronica-page',
  styleUrl: './facturacion-electronica-page.scss',
  templateUrl: './facturacion-electronica-page.html',
})
export class FacturacionElectronicaPage implements OnInit {
  private readonly api = inject(PosApi);
  private readonly saasApi = inject(SaasApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly loadingConfig = signal(false);
  protected readonly savingConfig = signal(false);
  protected readonly loadingDocs = signal(false);
  protected readonly actionBusy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly loadingActivation = signal(false);
  protected readonly uploadingRut = signal(false);
  protected readonly activationRequest = signal<ElectronicBillingActivationStatus | null>(null);
  protected readonly selectedRutFile = signal<File | null>(null);
  protected readonly rutError = signal('');
  protected readonly rutNotice = signal('');

  protected readonly hasPendingActivation = computed(() => {
    const status = this.activationRequest()?.estado;
    return status === 'PENDIENTE' || status === 'EN_PROCESO';
  });

  protected readonly config = signal<ElectronicBillingConfig | null>(null);
  protected notaDefecto = '';
  protected envioAutomatico = true;

  protected readonly quotaPercentage = computed(() => {
    const cfg = this.config();
    if (!cfg || !cfg.facturasLimite || cfg.facturasLimite <= 0 || cfg.facturasEmitidas == null) {
      return 0;
    }
    return Math.min(100, Math.round((cfg.facturasEmitidas / cfg.facturasLimite) * 100));
  });

  protected readonly isActive = computed(() => {
    const cfg = this.config();
    return Boolean(cfg?.habilitado && cfg?.tieneClaveConfigurada);
  });

  protected readonly isDemoLocked = computed(() => Boolean(this.config()?.bloqueadoPorDemo));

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
          if (!cfg.bloqueadoPorDemo && !(cfg.habilitado && cfg.tieneClaveConfigurada)) {
            this.loadActivationStatus();
          }
        },
        error: (err: unknown) => {
          this.loadingConfig.set(false);
          this.error.set(httpErrorMessage(err, 'No se pudo cargar el estado de facturación electrónica.'));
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
        notaDefecto: this.notaDefecto.trim() || null,
        envioAutomatico: this.envioAutomatico,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.savingConfig.set(false);
          this.applyConfig(saved);
          this.notice.set('Preferencias de facturación electrónica guardadas correctamente.');
        },
        error: (err: unknown) => {
          this.savingConfig.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible guardar las preferencias.'));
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
        this.loadConfig();
      },
      error: (err: unknown) => {
        this.actionBusy.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible completar la operación con el proveedor de facturación.'));
      },
    });
  }

  protected onRutFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    this.rutError.set('');
    this.rutNotice.set('');

    if (!file) {
      this.selectedRutFile.set(null);
      return;
    }

    const isPdfExtension = file.name.toLowerCase().endsWith('.pdf');
    const isPdfMime = !file.type || file.type === 'application/pdf';
    if (!isPdfExtension || !isPdfMime) {
      this.selectedRutFile.set(null);
      input.value = '';
      this.rutError.set('El archivo seleccionado debe ser el RUT en formato PDF (.pdf).');
      return;
    }

    if (file.size === 0) {
      this.selectedRutFile.set(null);
      input.value = '';
      this.rutError.set('El archivo PDF seleccionado está vacío.');
      return;
    }

    if (file.size > MAX_RUT_SIZE_BYTES) {
      this.selectedRutFile.set(null);
      input.value = '';
      this.rutError.set('El archivo PDF supera el tamaño máximo permitido (5 MB).');
      return;
    }

    this.selectedRutFile.set(file);
  }

  protected clearRutFile(input?: HTMLInputElement): void {
    this.selectedRutFile.set(null);
    this.rutError.set('');
    if (input) {
      input.value = '';
    }
  }

  protected submitActivationRequest(input?: HTMLInputElement): void {
    const file = this.selectedRutFile();
    if (!file || this.uploadingRut() || this.isDemoLocked() || this.hasPendingActivation()) {
      return;
    }

    this.uploadingRut.set(true);
    this.rutError.set('');
    this.rutNotice.set('');

    this.saasApi
      .submitElectronicBillingActivationRequest(file)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (status) => {
          this.uploadingRut.set(false);
          this.activationRequest.set(status);
          this.selectedRutFile.set(null);
          if (input) {
            input.value = '';
          }
          this.rutNotice.set(
            'Solicitud enviada correctamente. Nuestro equipo recibió tu RUT con prioridad alta y realizará la activación.',
          );
        },
        error: (err: unknown) => {
          this.uploadingRut.set(false);
          this.rutError.set(
            httpErrorMessage(err, 'No fue posible enviar la solicitud de activación. Intenta nuevamente.'),
          );
        },
      });
  }

  protected formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
  }

  private loadActivationStatus(): void {
    this.loadingActivation.set(true);
    this.saasApi
      .getElectronicBillingActivationStatus()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (status) => {
          this.activationRequest.set(status);
          this.loadingActivation.set(false);
        },
        error: () => {
          this.loadingActivation.set(false);
        },
      });
  }

  private applyConfig(cfg: ElectronicBillingConfig): void {
    this.config.set(cfg);
    this.notaDefecto = cfg.notaDefecto || '';
    this.envioAutomatico = cfg.envioAutomatico;
  }
}
