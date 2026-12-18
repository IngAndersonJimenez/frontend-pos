import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { AuthSession } from '../../../core/services/auth-session';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { EmpresaApi } from '../../empresa/empresa-api';
import { Empresa } from '../../empresa/empresa.model';
import { ElectronicDocumentResponse, SaleResponse, SaleSummary } from '../models/pos.models';
import { PosApi } from '../services/pos-api';
import { ThermalReceiptPrinter } from '../services/thermal-receipt-printer';

@Component({
  selector: 'app-sales-history-page',
  imports: [FormsModule, DatePipe, RouterLink],
  templateUrl: './sales-history-page.html',
  styleUrl: './sales-history-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SalesHistoryPage implements OnInit {
  private readonly api = inject(PosApi);
  private readonly empresaApi = inject(EmpresaApi);
  private readonly authSession = inject(AuthSession);
  private readonly printer = inject(ThermalReceiptPrinter);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly sales = signal<SaleSummary[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly company = signal<Empresa | null>(null);

  protected readonly q = signal('');
  protected readonly estado = signal('');
  protected readonly desdeDate = signal('');
  protected readonly hastaDate = signal('');
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly totalElements = signal(0);

  // Detail modal
  protected readonly detailSummary = signal<SaleSummary | null>(null);
  protected readonly detailSale = signal<SaleResponse | null>(null);
  protected readonly detailElectronic = signal<ElectronicDocumentResponse | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly electronicBusy = signal(false);

  // Cancel modal
  protected readonly cancelTarget = signal<SaleSummary | null>(null);
  protected cancelReason = '';
  protected readonly cancelling = signal(false);

  protected readonly paidTotalVisible = computed(() =>
    this.sales()
      .filter((s) => s.estado === 'PAGADA')
      .reduce((sum, s) => sum + Number(s.total || 0), 0),
  );

  protected readonly paidCountVisible = computed(
    () => this.sales().filter((s) => s.estado === 'PAGADA').length,
  );

  protected readonly voidCountVisible = computed(
    () => this.sales().filter((s) => s.estado === 'ANULADA').length,
  );

  ngOnInit(): void {
    this.loadCompany();
    this.loadSales(0);
  }

  protected applyTodayFilter(): void {
    const today = todayLocalIso();
    this.desdeDate.set(today);
    this.hastaDate.set(today);
    this.loadSales(0);
  }

  protected clearFilters(): void {
    this.q.set('');
    this.estado.set('');
    this.desdeDate.set('');
    this.hastaDate.set('');
    this.loadSales(0);
  }

  protected loadSales(targetPage: number): void {
    this.loading.set(true);
    this.error.set('');
    const desde = this.desdeDate() ? `${this.desdeDate()}T00:00:00` : undefined;
    const hasta = this.hastaDate() ? `${this.hastaDate()}T23:59:59` : undefined;

    this.api
      .sales({
        q: this.q(),
        estado: this.estado() || undefined,
        desde,
        hasta,
        page: targetPage,
        size: 15,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.sales.set(res.content);
          this.page.set(res.number);
          this.totalPages.set(res.totalPages);
          this.totalElements.set(res.totalElements);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar el historial de ventas.'));
        },
      });
  }

  protected openDetail(summary: SaleSummary): void {
    this.detailSummary.set(summary);
    this.detailSale.set(null);
    this.detailElectronic.set(null);
    this.detailLoading.set(true);
    this.error.set('');

    this.api
      .saleById(summary.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (sale) => {
          this.detailSale.set(sale);
          this.detailLoading.set(false);
          if (summary.tipoDocumento === 'FACTURA_ELECTRONICA') {
            this.api
              .electronicDocumentBySale(summary.id)
              .pipe(
                catchError(() => of(null)),
                takeUntilDestroyed(this.destroyRef),
              )
              .subscribe((doc) => this.detailElectronic.set(doc));
          }
        },
        error: (err: unknown) => {
          this.detailLoading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar el detalle de la venta.'));
        },
      });
  }

  protected closeDetail(): void {
    this.detailSummary.set(null);
    this.detailSale.set(null);
    this.detailElectronic.set(null);
  }

  protected printFromDetail(width: 58 | 80 = 80): void {
    const sale = this.detailSale();
    const summary = this.detailSummary();
    if (!sale || !summary) return;
    const printed = this.printer.print({
      sale,
      documentType: summary.tipoDocumento,
      customerName: summary.nombreCliente,
      customerDocument: summary.documentoCliente,
      customerEmail: this.detailElectronic()?.correoDestino ?? null,
      electronicDocument: this.detailElectronic(),
      company: this.company(),
      paperWidthMm: width,
    });
    if (!printed) {
      this.error.set('El navegador bloqueó la ventana de impresión. Permite ventanas emergentes para imprimir tirillas.');
    }
  }

  protected quickReprint(summary: SaleSummary): void {
    this.error.set('');
    this.api
      .saleById(summary.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (sale) => {
          if (summary.tipoDocumento === 'FACTURA_ELECTRONICA') {
            this.api
              .electronicDocumentBySale(summary.id)
              .pipe(
                catchError(() => of(null)),
                takeUntilDestroyed(this.destroyRef),
              )
              .subscribe((doc) => this.triggerPrint(sale, summary, doc));
          } else {
            this.triggerPrint(sale, summary, null);
          }
        },
        error: (err: unknown) =>
          this.error.set(httpErrorMessage(err, 'No fue posible cargar la venta para reimprimir.')),
      });
  }

  protected retryElectronicFromDetail(): void {
    const summary = this.detailSummary();
    if (!summary || this.electronicBusy()) return;
    this.electronicBusy.set(true);
    this.api
      .emitElectronicInvoice(summary.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (doc) => {
          this.detailElectronic.set(doc);
          this.electronicBusy.set(false);
          this.notice.set(`Documento electrónico actualizado (${doc.estado}).`);
        },
        error: (err: unknown) => {
          this.electronicBusy.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible transmitir la factura electrónica.'));
        },
      });
  }

  protected openCancelModal(summary: SaleSummary): void {
    if (summary.estado === 'ANULADA') return;
    this.cancelTarget.set(summary);
    this.cancelReason = '';
    this.error.set('');
  }

  protected closeCancelModal(): void {
    if (this.cancelling()) return;
    this.cancelTarget.set(null);
    this.cancelReason = '';
  }

  protected confirmCancel(): void {
    const target = this.cancelTarget();
    if (!target || this.cancelling()) return;
    this.cancelling.set(true);
    this.error.set('');

    this.api
      .cancelSale(target.id, this.cancelReason)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.cancelling.set(false);
          this.cancelTarget.set(null);
          this.cancelReason = '';
          this.notice.set(
            `Venta ${target.consecutivo} anulada correctamente. Se reintegró el inventario y el movimiento de caja.`,
          );
          if (this.detailSummary()?.id === target.id) {
            this.closeDetail();
          }
          this.loadSales(this.page());
        },
        error: (err: unknown) => {
          this.cancelling.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible anular la venta.'));
        },
      });
  }

  protected money(value: number | string | null | undefined): string {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 2,
    }).format(Number(value || 0));
  }

  private triggerPrint(sale: SaleResponse, summary: SaleSummary, doc: ElectronicDocumentResponse | null): void {
    const ok = this.printer.print({
      sale,
      documentType: summary.tipoDocumento,
      customerName: summary.nombreCliente,
      customerDocument: summary.documentoCliente,
      customerEmail: doc?.correoDestino ?? null,
      electronicDocument: doc,
      company: this.company(),
      paperWidthMm: 80,
    });
    if (!ok) {
      this.error.set('El navegador bloqueó la ventana de impresión. Permite ventanas emergentes para imprimir tirillas.');
    }
  }

  private loadCompany(): void {
    const idUser = this.authSession.session()?.idUser;
    if (!idUser) return;
    this.empresaApi
      .consultarActual(idUser)
      .pipe(
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((company) => this.company.set(company));
  }
}

function todayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
