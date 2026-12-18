import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { MedioPago } from '../../administracion/medios-pago/medio-pago.model';
import { ProveedorApi } from '../../proveedores/proveedor-api';
import { Proveedor } from '../../proveedores/proveedor.model';
import { PosApi } from '../../ventas/services/pos-api';
import { CuentaPorPagarApi } from './cuenta-por-pagar-api';
import {
  CuentaPorPagar,
  CuentaPorPagarResumen,
  EstadoCuentaPorPagarFilter,
  PagoCompra,
} from './cuenta-por-pagar.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink, ConfirmDialog],
  selector: 'app-cuentas-por-pagar-page',
  styleUrl: './cuentas-por-pagar-page.scss',
  templateUrl: './cuentas-por-pagar-page.html',
})
export class CuentasPorPagarPage implements OnInit {
  private readonly api = inject(CuentaPorPagarApi);
  private readonly proveedorApi = inject(ProveedorApi);
  private readonly posApi = inject(PosApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly items = signal<CuentaPorPagar[]>([]);
  protected readonly summary = signal<CuentaPorPagarResumen>({
    totalPendiente: 0,
    totalVencido: 0,
    cuentasAbiertas: 0,
    cuentasVencidas: 0,
    proximasAVencer7Dias: 0,
  });
  protected readonly providers = signal<Proveedor[]>([]);
  protected readonly paymentMethods = signal<MedioPago[]>([]);

  protected readonly loading = signal(false);
  protected readonly detailLoading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  // List filters & pagination
  protected readonly q = signal('');
  protected readonly providerId = signal<number | null>(null);
  protected readonly statusFilter = signal<EstadoCuentaPorPagarFilter>('ABIERTAS');
  protected readonly page = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly totalElements = signal(0);

  // Full-page detail & payments workspace
  protected readonly selectedAccount = signal<CuentaPorPagar | null>(null);
  protected readonly payments = signal<PagoCompra[]>([]);
  protected readonly paymentsPage = signal(0);
  protected readonly paymentsTotalPages = signal(0);
  protected readonly reverseTarget = signal<PagoCompra | null>(null);

  // Payment form state
  protected paymentMethodId: number | null = null;
  protected paymentAmount: number | null = null;
  protected paymentReference = '';

  protected readonly selectedPaymentMethod = computed(
    () => this.paymentMethods().find((m) => m.id === this.paymentMethodId) ?? null,
  );

  protected readonly selectedPaidAmount = computed(() => {
    const account = this.selectedAccount();
    if (!account) return 0;
    return Math.max(0, Number((account.valorOriginal - account.saldoPendiente).toFixed(2)));
  });

  protected readonly canRegisterPayment = computed(() => {
    const account = this.selectedAccount();
    return Boolean(account && account.saldoPendiente > 0 && account.estado !== 'ANULADA' && account.estado !== 'PAGADA');
  });

  protected readonly statusTabs: { value: EstadoCuentaPorPagarFilter; label: string }[] = [
    { value: 'ABIERTAS', label: 'Abiertas' },
    { value: 'VENCIDA', label: 'Vencidas' },
    { value: 'PENDIENTE', label: 'Pendientes' },
    { value: 'PAGADA', label: 'Pagadas' },
    { value: 'ANULADA', label: 'Anuladas' },
    { value: 'TODAS', label: 'Todas' },
  ];

  ngOnInit(): void {
    this.loadSummary();
    this.load(0);
    this.loadCatalogs();
  }

  protected loadSummary(): void {
    this.api
      .resumen()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.summary.set(res),
        error: () => {},
      });
  }

  protected load(targetPage: number): void {
    this.loading.set(true);
    this.error.set('');

    this.api
      .listar({
        proveedorId: this.providerId(),
        estado: this.statusFilter(),
        q: this.q(),
        page: targetPage,
        size: 15,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.items.set(res.content);
          this.page.set(res.number);
          this.totalPages.set(res.totalPages);
          this.totalElements.set(res.totalElements);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar las cuentas por pagar.'));
        },
      });
  }

  protected selectStatus(status: EstadoCuentaPorPagarFilter): void {
    this.statusFilter.set(status);
    this.load(0);
  }

  protected openAccount(account: CuentaPorPagar): void {
    this.selectedAccount.set(account);
    this.notice.set('');
    this.error.set('');
    this.resetPaymentForm(account);
    this.loadAccountDetailAndPayments(account.id, 0);
  }

  protected closeAccount(): void {
    if (this.saving()) return;
    this.selectedAccount.set(null);
    this.payments.set([]);
    this.error.set('');
    this.loadSummary();
    this.load(this.page());
  }

  protected fillFullBalance(): void {
    const account = this.selectedAccount();
    if (!account) return;
    this.paymentAmount = Number(account.saldoPendiente.toFixed(2));
  }

  protected methodRequiresReference(): boolean {
    const method = this.paymentMethods().find((m) => m.id === Number(this.paymentMethodId));
    return Boolean(method?.requiereReferencia);
  }

  protected submitPayment(): void {
    const account = this.selectedAccount();
    if (!account || this.saving()) return;

    const methodId = Number(this.paymentMethodId);
    const amount = Number(this.paymentAmount);
    if (!methodId || methodId <= 0) {
      this.error.set('Selecciona un medio de pago.');
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      this.error.set('Ingresa un valor de abono mayor que cero.');
      return;
    }
    if (amount > account.saldoPendiente + 0.001) {
      this.error.set('El valor del abono no puede superar el saldo pendiente.');
      return;
    }
    if (this.methodRequiresReference() && !this.paymentReference.trim()) {
      this.error.set('Este medio de pago exige ingresar una referencia o comprobante.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.notice.set('');

    this.api
      .registrarPago({
        cuentaPorPagarId: account.id,
        medioPagoId: methodId,
        valorPagado: Number(amount.toFixed(2)),
        referencia: this.paymentReference.trim() || null,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (saved) => {
          this.saving.set(false);
          this.notice.set(`Abono #${saved.id} registrado por $${saved.valorPagado.toLocaleString('es-CO')}.`);
          this.loadSummary();
          this.loadAccountDetailAndPayments(account.id, 0);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible registrar el abono.'));
        },
      });
  }

  protected requestReverse(payment: PagoCompra): void {
    this.reverseTarget.set(payment);
  }

  protected confirmReverse(): void {
    const payment = this.reverseTarget();
    const account = this.selectedAccount();
    if (!payment || !account || this.saving()) return;

    this.saving.set(true);
    this.error.set('');
    this.api
      .reversarPago(payment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (reversed) => {
          this.saving.set(false);
          this.reverseTarget.set(null);
          this.notice.set(`Abono #${reversed.id} reversado correctamente. El saldo de la cuenta fue restaurado.`);
          this.loadSummary();
          this.loadAccountDetailAndPayments(account.id, this.paymentsPage());
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.reverseTarget.set(null);
          this.error.set(httpErrorMessage(err, 'No fue posible reversar el abono.'));
        },
      });
  }

  protected loadPaymentsPage(targetPage: number): void {
    const account = this.selectedAccount();
    if (!account) return;
    this.loadAccountDetailAndPayments(account.id, targetPage);
  }

  protected dueBadge(account: CuentaPorPagar): { label: string; kind: 'danger' | 'warn' | 'muted' } | null {
    if (account.estado === 'PAGADA' || account.estado === 'ANULADA' || account.saldoPendiente <= 0) {
      return null;
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(`${account.fechaVencimiento}T00:00:00`);
    const diffDays = Math.round((due.getTime() - today.getTime()) / 86_400_000);
    if (diffDays < 0) {
      const overdue = Math.abs(diffDays);
      return { label: `Vencida hace ${overdue} d`, kind: 'danger' };
    }
    if (diffDays === 0) {
      return { label: 'Vence hoy', kind: 'warn' };
    }
    if (diffDays <= 7) {
      return { label: `Vence en ${diffDays} d`, kind: 'warn' };
    }
    return { label: `En ${diffDays} d`, kind: 'muted' };
  }

  private loadAccountDetailAndPayments(accountId: number, targetPage: number): void {
    this.detailLoading.set(true);
    this.api
      .consultar(accountId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (fresh) => {
          this.selectedAccount.set(fresh);
          this.resetPaymentForm(fresh);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No fue posible refrescar el saldo de la cuenta.'));
        },
      });

    this.api
      .pagosPorCuenta(accountId, targetPage, 20)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.payments.set(res.content);
          this.paymentsPage.set(res.number);
          this.paymentsTotalPages.set(res.totalPages);
          this.detailLoading.set(false);
        },
        error: (err: unknown) => {
          this.detailLoading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible consultar el historial de pagos.'));
        },
      });
  }

  private resetPaymentForm(account: CuentaPorPagar): void {
    if (!this.paymentMethodId && this.paymentMethods().length > 0) {
      this.paymentMethodId = this.paymentMethods()[0].id;
    }
    this.paymentAmount = account.saldoPendiente > 0 ? Number(account.saldoPendiente.toFixed(2)) : null;
    this.paymentReference = '';
  }

  private loadCatalogs(): void {
    this.proveedorApi
      .listar({ page: 0, size: 200 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => this.providers.set(res.content),
        error: () => {},
      });

    this.posApi
      .paymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.paymentMethods.set(res.content);
          if (!this.paymentMethodId && res.content.length > 0) {
            this.paymentMethodId = res.content[0].id;
          }
        },
        error: () => {},
      });
  }
}
