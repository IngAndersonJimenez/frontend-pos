import { AfterViewInit, ChangeDetectorRef, Component, DestroyRef, HostListener, ViewChild, effect, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, catchError, of, switchMap } from 'rxjs';
import { AuthSession } from '../../../core/services/auth-session';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { BodegaApi } from '../../administracion/bodegas/bodega-api';
import { EmpresaApi } from '../../empresa/empresa-api';
import { Empresa } from '../../empresa/empresa.model';
import { BarcodeReader } from '../components/barcode-reader/barcode-reader';
import { CustomerPicker } from '../components/customer-picker/customer-picker';
import {
  ElectronicBuyerDraft,
  ElectronicBuyerForm,
} from '../components/electronic-buyer-form/electronic-buyer-form';
import { CheckoutLayoutMode, LayoutSwitcher } from '../components/layout-switcher/layout-switcher';
import { SaleCart } from '../components/sale-cart/sale-cart';
import {
  CartLine,
  CheckoutResult,
  Customer,
  ElectronicDocumentResponse,
  PaymentMethod,
  Product,
  SaleCheckoutRequest,
  SalePaymentRequest,
  SaleQuoteResponse,
} from '../models/pos.models';
import { HeldSalesStore } from '../services/held-sales-store';
import { PosApi } from '../services/pos-api';
import { PosSession } from '../services/pos-session';
import { ThermalReceiptPrinter } from '../services/thermal-receipt-printer';
import { estimateCartLine } from '../utils/tax-estimate';

export interface PaymentDraftRow {
  id: number;
  medioPagoId: number | null;
  valor: number | null;
  referencia: string;
}

@Component({
  selector: 'app-checkout',
  imports: [BarcodeReader, CustomerPicker, ElectronicBuyerForm, LayoutSwitcher, SaleCart, ConfirmDialog, RouterLink, FormsModule, DatePipe],
  templateUrl: './checkout.html',
  styleUrls: ['./checkout.scss', './checkout-layouts.scss'],
})
export class Checkout implements AfterViewInit {
  protected readonly posSession = inject(PosSession);
  protected readonly heldSales = inject(HeldSalesStore);
  private readonly authSession = inject(AuthSession);
  private readonly bodegaApi = inject(BodegaApi);
  private readonly empresaApi = inject(EmpresaApi);
  private readonly printer = inject(ThermalReceiptPrinter);
  private readonly api = inject(PosApi);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly destroyRef = inject(DestroyRef);
  @ViewChild(BarcodeReader) protected reader?: BarcodeReader;
  private companyInfo: Empresa | null = null;
  protected readonly layoutMode = signal<CheckoutLayoutMode>(this.readLayoutMode());

  protected setLayoutMode(mode: CheckoutLayoutMode): void {
    this.layoutMode.set(mode);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(this.layoutStorageKey(), mode);
      } catch {
        // ignore storage errors
      }
    }
    if (this.canOperateRegister) {
      queueMicrotask(() => this.reader?.focus());
    }
  }

  private layoutStorageKey(): string {
    const idUser = this.authSession.session()?.idUser;
    return `supermarket-pos.checkout-layout.${idUser ?? 'default'}`;
  }

  private readLayoutMode(): CheckoutLayoutMode {
    if (typeof window === 'undefined') return 'classic';
    try {
      const saved = window.localStorage.getItem(this.layoutStorageKey());
      if (saved === 'classic' || saved === 'modern' || saved === 'cockpit') {
        return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'classic';
  }

  protected get sessionRequiresPriorClose(): boolean {
    return this.posSession.isOverdue(this.posSession.current()?.session);
  }

  protected get canOperateRegister(): boolean {
    return Boolean(this.posSession.current()) && !this.sessionRequiresPriorClose;
  }

  protected lines: CartLine[] = [];
  protected selectedCustomer: Customer | null = null;
  protected paymentMethods: PaymentMethod[] = [];
  protected paymentError = '';
  protected busy = false;
  protected message = '';
  protected hasError = false;
  protected paidValue: number | null = null;

  protected confirmClearOpen = false;
  protected checkoutModalOpen = false;
  protected quoting = false;
  protected quoteError = '';
  protected quote: SaleQuoteResponse | null = null;
  protected paymentRows: PaymentDraftRow[] = [];
  protected cashReceived: number | null = null;
  protected submittingCheckout = false;
  protected checkoutError = '';
  protected lastReceipt: CheckoutResult | null = null;
  protected electronicActionBusy = false;

  // Datos para Facturación Electrónica (LaFactura.co / DIAN)
  protected electronicInvoice = false;
  protected feDocumentType = 'CC';
  protected feDocumentNumber = '';
  protected feCustomerName = '';
  protected feCustomerEmail = '';
  protected readonly feDocumentTypes = [
    { value: 'CC', label: 'Cédula de ciudadanía (CC)' },
    { value: 'NIT', label: 'NIT' },
    { value: 'CE', label: 'Cédula de extranjería (CE)' },
    { value: 'TI', label: 'Tarjeta de identidad (TI)' },
    { value: 'PAS', label: 'Pasaporte (PAS)' },
  ];

  private nextPaymentRowId = 1;
  private currentIdempotencyKey: string | null = null;
  private scanBuffer = '';
  private lastScanKeyTime = 0;
  private static readonly SCAN_IDLE_RESET_MS = 180;
  private static readonly SCAN_MIN_LENGTH = 2;

  protected get estimatedTotal(): number {
    return roundMoney(this.lines.reduce((sum, line) => sum + this.estimateLine(line), 0));
  }

  protected get estimatedCashTotal(): number {
    return roundUpTo50Cop(this.estimatedTotal);
  }

  protected get estimatedRoundingDiff(): number {
    return roundMoney(this.estimatedCashTotal - this.estimatedTotal);
  }

  protected get changeValue(): number {
    return roundMoney((Number(this.paidValue) || 0) - this.estimatedCashTotal);
  }

  protected get hasSufficientPaidValue(): boolean {
    if (this.paidValue === null || this.paidValue === undefined || (this.paidValue as unknown) === '') {
      return false;
    }
    const paid = Number(this.paidValue);
    return Number.isFinite(paid) && this.estimatedCashTotal > 0 && paid >= this.estimatedCashTotal;
  }

  protected get canFinalizeSale(): boolean {
    return this.lines.length > 0 && this.canOperateRegister && this.hasSufficientPaidValue;
  }

  protected get unitCount(): number {
    return this.lines.reduce((sum, line) => sum + line.quantity, 0);
  }

  protected get quoteTotal(): number {
    return roundMoney(Number(this.quote?.total ?? 0));
  }

  protected get paymentsTotal(): number {
    return roundMoney(this.paymentRows.reduce((sum, row) => sum + Math.max(0, Number(row.valor) || 0), 0));
  }

  protected get paymentRemaining(): number {
    return roundMoney(this.quoteTotal - this.paymentsTotal);
  }

  protected get cashPaymentTotal(): number {
    return roundMoney(
      this.paymentRows
        .filter((row) => this.isCashMethod(row.medioPagoId))
        .reduce((sum, row) => sum + Math.max(0, Number(row.valor) || 0), 0),
    );
  }

  protected get cashPayableTotal(): number {
    return roundUpTo50Cop(this.cashPaymentTotal);
  }

  protected get cashRoundingDiff(): number {
    return roundMoney(this.cashPayableTotal - this.cashPaymentTotal);
  }

  protected get modalCashChange(): number {
    if (this.cashPaymentTotal <= 0) return 0;
    const received = this.cashReceived === null ? this.cashPayableTotal : Number(this.cashReceived) || 0;
    return roundMoney(received - this.cashPayableTotal);
  }

  protected get electronicDataValid(): boolean {
    if (!this.electronicInvoice) return true;
    const doc = this.feDocumentNumber.trim();
    const name = this.feCustomerName.trim();
    const email = this.feCustomerEmail.trim();
    return doc.length > 0 && name.length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  }

  protected get canSubmitCheckout(): boolean {
    if (!this.quote || this.quoting || this.submittingCheckout || !this.paymentRows.length) return false;
    if (!this.electronicDataValid) return false;
    if (Math.abs(this.paymentRemaining) > 0.005) return false;
    for (const row of this.paymentRows) {
      const method = this.findMethod(row.medioPagoId);
      const amount = roundMoney(Number(row.valor) || 0);
      if (!method || amount <= 0) return false;
      if (method.requiereReferencia && !row.referencia.trim()) return false;
    }
    if (this.cashPaymentTotal > 0 && this.cashReceived !== null && Number(this.cashReceived) < this.cashPayableTotal) {
      return false;
    }
    return true;
  }

  constructor() {
    effect(() => {
      if (this.canOperateRegister) queueMicrotask(() => this.reader?.focus());
    });
    if (!this.posSession.current()) {
      this.recoverOpenSession();
    }
    const idUser = this.authSession.session()?.idUser;
    if (idUser) {
      this.empresaApi
        .consultarActual(idUser)
        .pipe(
          catchError(() => of(null)),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((company) => (this.companyInfo = company));
    }
    this.api
      .paymentMethods()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          this.paymentMethods = page.content.filter((method) => method.activo);
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.paymentError = httpErrorMessage(error, 'No fue posible consultar los medios de pago.');
          this.changeDetector.markForCheck();
        },
      });
  }

  ngAfterViewInit(): void {
    if (this.posSession.current()) this.reader?.focus();
  }

  @HostListener('window:keydown', ['$event'])
  protected onShortcut(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      this.resetScanBuffer();
      if (this.checkoutModalOpen && !this.submittingCheckout) {
        event.preventDefault();
        this.closeCheckoutModal();
      }
      return;
    }
    if (event.key === 'F2' && !this.checkoutModalOpen) {
      this.resetScanBuffer();
      event.preventDefault();
      this.reader?.focus();
      return;
    }
    this.captureGlobalBarcodeScan(event);
  }

  private captureGlobalBarcodeScan(event: KeyboardEvent): void {
    if (this.checkoutModalOpen || this.confirmClearOpen || !this.canOperateRegister) {
      this.resetScanBuffer();
      return;
    }
    if (event.ctrlKey || event.altKey || event.metaKey) {
      return;
    }
    const target = event.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      this.resetScanBuffer();
      return;
    }
    if (event.key === 'Enter') {
      const now = Date.now();
      const code = this.scanBuffer.trim();
      const isRecent = now - this.lastScanKeyTime <= Checkout.SCAN_IDLE_RESET_MS;
      this.resetScanBuffer();
      if (isRecent && code.length >= Checkout.SCAN_MIN_LENGTH) {
        event.preventDefault();
        event.stopPropagation();
        this.addByCode(code);
        this.reader?.focus();
      }
      return;
    }
    if (event.key.length === 1) {
      const now = Date.now();
      if (now - this.lastScanKeyTime > Checkout.SCAN_IDLE_RESET_MS) {
        this.scanBuffer = '';
      }
      this.scanBuffer += event.key;
      this.lastScanKeyTime = now;
      if (event.key === ' ' && this.scanBuffer.length > 1) {
        event.preventDefault();
      }
    }
  }

  private resetScanBuffer(): void {
    this.scanBuffer = '';
    this.lastScanKeyTime = 0;
  }

  protected onCustomerSelected(customer: Customer | null): void {
    this.selectedCustomer = customer;
    if (customer) {
      this.feDocumentType = customer.tipoDocumento || 'CC';
      this.feDocumentNumber = customer.numeroDocumento || '';
      this.feCustomerName = customer.nombre || '';
      this.feCustomerEmail = customer.correo || '';
    }
  }

  protected onElectronicBuyerDraftChanged(draft: ElectronicBuyerDraft): void {
    this.selectedCustomer = draft.matchedCustomer;
    this.feDocumentType = draft.documentType;
    this.feDocumentNumber = draft.documentNumber;
    this.feCustomerName = draft.customerName;
    this.feCustomerEmail = draft.customerEmail;
    this.checkoutError = '';
  }

  protected setElectronicInvoice(enabled: boolean): void {
    this.electronicInvoice = enabled;
    this.checkoutError = '';
    if (enabled && this.selectedCustomer) {
      this.feDocumentType = this.selectedCustomer.tipoDocumento || 'CC';
      this.feDocumentNumber = this.selectedCustomer.numeroDocumento || '';
      this.feCustomerName = this.selectedCustomer.nombre || '';
      this.feCustomerEmail = this.selectedCustomer.correo || '';
    }
  }

  protected openCheckoutModal(): void {
    const state = this.posSession.current();
    if (!this.lines.length || !state) return;
    if (!this.hasSufficientPaidValue) {
      this.fail(
        `Ingresa un valor pagado igual o superior al total estimado (${this.money(this.estimatedCashTotal)}) antes de finalizar la venta.`,
      );
      return;
    }
    if (this.sessionRequiresPriorClose) {
      this.fail('Debes reportar el cierre de la sesión de caja del día anterior antes de registrar nuevas ventas.');
      return;
    }
    if (!state.warehouseId) {
      this.fail('Debes seleccionar una bodega activa en Control de caja antes de registrar la venta.');
      return;
    }
    if (!this.paymentMethods.length) {
      this.fail('No hay medios de pago activos configurados para completar el cobro.');
      return;
    }

    this.checkoutModalOpen = true;
    this.quoting = true;
    this.quoteError = '';
    this.checkoutError = '';
    this.quote = null;
    this.paymentRows = [];
    this.cashReceived = null;
    this.electronicInvoice = false;
    this.feDocumentType = 'CC';
    this.feDocumentNumber = '';
    this.feCustomerName = '';
    this.feCustomerEmail = '';
    this.selectedCustomer = null;
    this.currentIdempotencyKey = createIdempotencyKey();
    this.changeDetector.markForCheck();

    this.api
      .quoteSale({
        empresaId: state.companyId,
        sucursalId: state.session.sucursalId,
        bodegaId: state.warehouseId,
        lineas: this.buildLineRequests(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (quote) => {
          this.quoting = false;
          this.quote = quote;
          this.initializeDefaultPayment(roundMoney(Number(quote.total)));
          this.changeDetector.markForCheck();
        },
        error: (error: unknown) => {
          this.quoting = false;
          this.quoteError = httpErrorMessage(error, 'No fue posible cotizar la venta en el servidor.');
          this.changeDetector.markForCheck();
        },
      });
  }

  protected closeCheckoutModal(): void {
    if (this.submittingCheckout) return;
    this.checkoutModalOpen = false;
    this.quoteError = '';
    this.checkoutError = '';
    this.changeDetector.markForCheck();
    queueMicrotask(() => this.reader?.focus());
  }

  protected addPaymentRow(): void {
    const remaining = Math.max(0, this.paymentRemaining);
    const usedIds = new Set(this.paymentRows.map((row) => row.medioPagoId));
    const suggested =
      this.paymentMethods.find((method) => !usedIds.has(method.id)) ?? this.paymentMethods[0] ?? null;
    this.paymentRows = [
      ...this.paymentRows,
      {
        id: this.nextPaymentRowId++,
        medioPagoId: suggested?.id ?? null,
        valor: remaining > 0 ? remaining : null,
        referencia: '',
      },
    ];
    this.syncCashReceived();
  }

  protected removePaymentRow(rowId: number): void {
    if (this.paymentRows.length <= 1) return;
    this.paymentRows = this.paymentRows.filter((row) => row.id !== rowId);
    this.syncCashReceived();
  }

  protected applyRemainingToRow(row: PaymentDraftRow): void {
    const current = Math.max(0, Number(row.valor) || 0);
    const target = roundMoney(current + this.paymentRemaining);
    row.valor = Math.max(0, target);
    this.syncCashReceived();
  }

  protected onPaymentRowChanged(): void {
    this.checkoutError = '';
    this.syncCashReceived();
  }

  protected requiresReference(medioPagoId: number | null): boolean {
    return Boolean(this.findMethod(medioPagoId)?.requiereReferencia);
  }

  protected submitCheckout(): void {
    const state = this.posSession.current();
    if (!state || !state.warehouseId || !this.canSubmitCheckout || !this.quote) return;

    this.submittingCheckout = true;
    this.checkoutError = '';
    this.changeDetector.markForCheck();

    const isElectronic = this.electronicInvoice;
    const pagos: SalePaymentRequest[] = this.paymentRows.map((row) => ({
      medioPagoId: Number(row.medioPagoId),
      valor: roundMoney(Number(row.valor)),
      referencia: row.referencia.trim() ? row.referencia.trim() : null,
    }));

    const cashReceivedSnapshot = this.cashPaymentTotal > 0 ? this.cashReceived ?? this.cashPayableTotal : null;
    const changeSnapshot = this.modalCashChange;

    this.resolveCustomerForCheckout(state.companyId)
      .pipe(
        switchMap((resolvedCustomer) => {
          const customerName = isElectronic
            ? this.feCustomerName.trim()
            : (resolvedCustomer?.nombre ?? 'Consumidor final');
          const customerDoc = isElectronic
            ? this.feDocumentNumber.trim()
            : (resolvedCustomer?.numeroDocumento ?? null);
          const customerEmail = isElectronic
            ? this.feCustomerEmail.trim()
            : (resolvedCustomer?.correo ?? null);

          const request: SaleCheckoutRequest = {
            empresaId: state.companyId,
            sucursalId: state.session.sucursalId,
            bodegaId: state.warehouseId!,
            clienteId: resolvedCustomer?.id ?? null,
            consecutivo: null,
            tipoDocumento: isElectronic ? 'FACTURA_ELECTRONICA' : 'POS',
            numeroDocumentoCliente: customerDoc,
            nombreClienteSnapshot: customerName,
            cajaSesionId: state.session.id,
            lineas: this.buildLineRequests(),
            pagos,
            idempotencyKey: this.currentIdempotencyKey ?? createIdempotencyKey(),
          };

          return this.api.checkout(request).pipe(
            switchMap((sale) => {
              if (!isElectronic) {
                return of<CheckoutResult>({
                  sale,
                  documentType: 'POS',
                  customerName,
                  customerEmail,
                  cashReceived: cashReceivedSnapshot,
                  changeGiven: Math.max(0, changeSnapshot),
                  electronicDocument: null,
                  electronicWarning: null,
                });
              }
              return this.api.emitElectronicInvoice(sale.id).pipe(
                switchMap((doc) =>
                  of<CheckoutResult>({
                    sale,
                    documentType: 'FACTURA_ELECTRONICA',
                    customerName,
                    customerEmail,
                    cashReceived: cashReceivedSnapshot,
                    changeGiven: Math.max(0, changeSnapshot),
                    electronicDocument: doc,
                    electronicWarning:
                      doc.estado === 'ACEPTADA'
                        ? null
                        : (doc.mensajeRespuesta || 'La venta se guardó, pero LaFactura.co no aceptó aún el envío.'),
                  }),
                ),
                catchError((feError: unknown) =>
                  of<CheckoutResult>({
                    sale,
                    documentType: 'FACTURA_ELECTRONICA',
                    customerName,
                    customerEmail,
                    cashReceived: cashReceivedSnapshot,
                    changeGiven: Math.max(0, changeSnapshot),
                    electronicDocument: null,
                    electronicWarning: httpErrorMessage(
                      feError,
                      'Venta guardada. No fue posible transmitir a LaFactura.co; puedes reintentar desde este comprobante.',
                    ),
                  }),
                ),
              );
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (result) => {
          this.submittingCheckout = false;
          this.checkoutModalOpen = false;
          this.lastReceipt = result;
          this.lines = [];
          this.paidValue = null;
          this.selectedCustomer = null;
          this.quote = null;
          this.paymentRows = [];
          this.cashReceived = null;
          this.electronicInvoice = false;
          this.currentIdempotencyKey = null;
          this.message = `Venta ${result.sale.consecutivo} registrada correctamente (${this.money(Number(result.sale.total))}).`;
          this.hasError = false;
          this.changeDetector.markForCheck();
          queueMicrotask(() => this.reader?.focus());
        },
        error: (error: unknown) => {
          this.submittingCheckout = false;
          this.checkoutError = httpErrorMessage(error, 'No fue posible registrar la venta.');
          this.changeDetector.markForCheck();
        },
      });
  }

  protected retryElectronicEmission(): void {
    const receipt = this.lastReceipt;
    if (!receipt || this.electronicActionBusy) return;
    this.electronicActionBusy = true;
    this.api
      .emitElectronicInvoice(receipt.sale.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (doc: ElectronicDocumentResponse) => {
          this.electronicActionBusy = false;
          this.lastReceipt = {
            ...receipt,
            electronicDocument: doc,
            electronicWarning: doc.estado === 'ACEPTADA' ? null : (doc.mensajeRespuesta || null),
          };
          this.changeDetector.markForCheck();
        },
        error: (err: unknown) => {
          this.electronicActionBusy = false;
          this.lastReceipt = {
            ...receipt,
            electronicWarning: httpErrorMessage(err, 'No fue posible reintentar el envío electrónico.'),
          };
          this.changeDetector.markForCheck();
        },
      });
  }

  protected verifyElectronicStatus(): void {
    const doc = this.lastReceipt?.electronicDocument;
    if (!doc || !this.lastReceipt || this.electronicActionBusy) return;
    this.electronicActionBusy = true;
    this.api
      .verifyElectronicDocument(doc.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.electronicActionBusy = false;
          this.lastReceipt = {
            ...this.lastReceipt!,
            electronicDocument: updated,
            electronicWarning: updated.estado === 'ACEPTADA' ? null : (updated.mensajeRespuesta || null),
          };
          this.changeDetector.markForCheck();
        },
        error: (err: unknown) => {
          this.electronicActionBusy = false;
          this.lastReceipt = {
            ...this.lastReceipt!,
            electronicWarning: httpErrorMessage(err, 'No fue posible verificar el estado en LaFactura.co.'),
          };
          this.changeDetector.markForCheck();
        },
      });
  }

  protected dismissReceipt(): void {
    this.lastReceipt = null;
    this.changeDetector.markForCheck();
    queueMicrotask(() => this.reader?.focus());
  }

  protected printReceipt(width: 58 | 80 = 80): void {
    const receipt = this.lastReceipt;
    if (!receipt) return;
    const printed = this.printer.print({
      sale: receipt.sale,
      documentType: receipt.documentType,
      customerName: receipt.customerName,
      customerDocument: this.feDocumentNumber.trim() || null,
      customerEmail: receipt.customerEmail,
      cashReceived: receipt.cashReceived,
      changeGiven: receipt.changeGiven,
      electronicDocument: receipt.electronicDocument,
      company: this.companyInfo,
      paperWidthMm: width,
    });
    if (!printed) {
      this.message = 'El navegador bloqueó la ventana emergente de impresión.';
      this.hasError = true;
      this.changeDetector.markForCheck();
    }
  }

  protected holdCurrentSale(): void {
    if (!this.lines.length) return;
    const held = this.heldSales.hold(this.lines, this.estimatedTotal);
    this.lines = [];
    this.paidValue = null;
    this.message = `${held.label} pausada (${held.unitCount} uds). Puedes atender al siguiente cliente.`;
    this.hasError = false;
    this.changeDetector.markForCheck();
    queueMicrotask(() => this.reader?.focus());
  }

  protected resumeHeldSale(id: string): void {
    const target = this.heldSales.take(id);
    if (!target) return;
    if (this.lines.length > 0) {
      this.heldSales.hold(this.lines, this.estimatedTotal);
    }
    this.lines = target.lines.map((line) => ({ ...line }));
    this.paidValue = null;
    this.lastReceipt = null;
    this.message = `${target.label} retomada en caja.`;
    this.hasError = false;
    this.changeDetector.markForCheck();
    queueMicrotask(() => this.reader?.focus());
  }

  protected discardHeldSale(id: string): void {
    this.heldSales.remove(id);
    this.changeDetector.markForCheck();
  }

  protected addByCode(code: string): void {
    if (!this.canOperateRegister || this.busy) return;
    this.busy = true;
    this.message = '';
    this.hasError = false;
    this.api
      .findProductByBarcode(code)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (product) => this.addProduct(product, code),
        error: (error: unknown) => {
          if (error instanceof HttpErrorResponse && error.status === 404) {
            this.api
              .findProductBySku(code)
              .pipe(takeUntilDestroyed(this.destroyRef))
              .subscribe({
                next: (product) => this.addProduct(product),
                error: () => this.fail(`No se encontró producto para el código “${code}”.`),
              });
          } else {
            this.fail(httpErrorMessage(error, 'No fue posible consultar el producto.'));
          }
        },
      });
  }

  protected addByName(name: string): void {
    if (!this.canOperateRegister || this.busy) return;
    this.busy = true;
    this.message = '';
    this.hasError = false;
    this.api
      .products(0, 20, name, true)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (page) => {
          const query = normalize(name);
          const product =
            page.content.find(
              (item) =>
                normalize(item.descripcion).includes(query) ||
                normalize(item.nombreFactura ?? '').includes(query) ||
                normalize(item.sku).includes(query),
            ) ?? page.content[0];
          if (product) this.addProduct(product);
          else this.fail(`No se encontró un producto activo para “${name}”.`);
        },
        error: (error: unknown) =>
          this.fail(httpErrorMessage(error, 'No fue posible buscar el producto por nombre.')),
      });
  }

  protected changeQuantity(id: number, value: number): void {
    const line = this.lines.find((item) => item.product.id === id);
    if (!line) return;
    if (!Number.isFinite(value) || value <= 0) {
      this.message = 'La cantidad debe ser mayor que cero.';
      this.hasError = true;
      this.lines = [...this.lines];
      this.changeDetector.markForCheck();
      return;
    }
    if (!line.product.permiteFraccion && !Number.isInteger(value)) {
      this.message = 'Este producto no permite cantidades fraccionarias.';
      this.hasError = true;
      this.lines = [...this.lines];
      this.changeDetector.markForCheck();
      return;
    }
    if (line.availableStock !== undefined && line.availableStock !== null && value * (line.presentationFactor ?? 1) > line.availableStock) {
      const requestedBase = roundQty(value * (line.presentationFactor ?? 1));
      this.message = `Stock insuficiente para “${line.product.descripcion}” (${line.product.sku}): disponible ${formatQty(line.availableStock)}, solicitado ${formatQty(requestedBase)} uds base.`;
      this.hasError = true;
      this.lines = [...this.lines];
      this.changeDetector.markForCheck();
      return;
    }
    line.quantity = value;
    this.lines = [...this.lines];
    this.message = '';
    this.hasError = false;
  }

  protected changePresentation(id: number, presentationId: number | null): void {
    const line = this.lines.find((item) => item.product.id === id);
    if (!line) return;
    const match = presentationId
      ? (line.product.presentaciones ?? []).find((p) => p.id === presentationId && p.activo && p.permiteVenta)
      : undefined;
    const nextFactor = match ? Math.max(0.000001, Number(match.factorABase || 1)) : 1;
    const requestedBase = roundQty(line.quantity * nextFactor);
    if (line.availableStock !== undefined && line.availableStock !== null && requestedBase > line.availableStock) {
      this.message = `Stock insuficiente para “${line.product.descripcion}” en ${match?.nombre ?? 'unidad base'}: disponible ${formatQty(line.availableStock)}, solicitado ${formatQty(requestedBase)} uds base.`;
      this.hasError = true;
      this.lines = [...this.lines];
      this.changeDetector.markForCheck();
      return;
    }
    line.presentationId = match ? match.id : null;
    line.presentationFactor = nextFactor;
    line.presentationDiscountPct = match ? Math.max(0, Number(match.descuentoVolumenPct ?? 0)) : 0;
    line.presentationName = match ? match.nombre : null;
    const gross = Number(line.product.precioVenta || 0) * line.quantity * nextFactor * (1 - (line.presentationDiscountPct ?? 0) / 100);
    if (line.discount > gross) {
      line.discount = roundMoney(gross);
    }
    this.lines = [...this.lines];
    this.message = '';
    this.hasError = false;
    this.changeDetector.markForCheck();
  }

  protected changeDiscount(id: number, value: number): void {
    const line = this.lines.find((item) => item.product.id === id);
    if (!line) return;
    if (!Number.isFinite(value) || value < 0) {
      this.message = 'El descuento no puede ser negativo.';
      this.hasError = true;
      return;
    }
    const gross = Number(line.product.precioVenta || 0) * line.quantity * (line.presentationFactor ?? 1);
    if (value > gross) {
      this.message = 'El descuento no puede superar el bruto de la línea.';
      this.hasError = true;
      return;
    }
    line.discount = value;
    this.lines = [...this.lines];
    this.message = '';
    this.hasError = false;
  }

  protected removeLine(id: number): void {
    this.lines = this.lines.filter((line) => line.product.id !== id);
  }

  protected clearCart(): void {
    if (!this.lines.length) return;
    this.confirmClearOpen = true;
    this.changeDetector.markForCheck();
  }

  protected confirmClearCart(): void {
    this.lines = [];
    this.paidValue = null;
    this.confirmClearOpen = false;
    this.message = 'Carrito vaciado.';
    this.hasError = false;
    this.changeDetector.markForCheck();
    queueMicrotask(() => this.reader?.focus());
  }

  protected money(value: number | string | null | undefined): string {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 2,
    }).format(Number(value || 0));
  }

  private recoverOpenSession(): void {
    this.api
      .currentOpenSession()
      .pipe(
        switchMap((session) => {
          if (session.estado !== 'ABIERTA') return of(null);
          return this.bodegaApi.listarPorSucursal(session.sucursalId).pipe(
            switchMap((warehouses) => {
              const activeWarehouse = warehouses.find((w) => w.activo) ?? null;
              return of({ session, warehouseId: activeWarehouse?.id ?? null });
            }),
            catchError(() => of({ session, warehouseId: null })),
          );
        }),
        catchError(() => of(null)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((recovered) => {
        if (!recovered || this.posSession.current()) return;
        const companyId = this.authSession.session()?.idUser ?? 1;
        this.posSession.set({
          session: recovered.session,
          companyId,
          warehouseId: recovered.warehouseId,
        });
        this.changeDetector.markForCheck();
      });
  }

  private resolveCustomerForCheckout(companyId: number): Observable<Customer | null> {
    if (!this.electronicInvoice) {
      return of(this.selectedCustomer);
    }

    const docType = (this.feDocumentType || 'CC').trim();
    const docNumber = this.feDocumentNumber.trim();
    const name = this.feCustomerName.trim();
    const email = this.feCustomerEmail.trim();

    const buildPayload = (existing: Customer | null) => ({
      empresaId: companyId,
      tipoDocumento: docType,
      numeroDocumento: docNumber,
      nombre: name,
      correo: email,
      telefono: existing?.telefono ?? null,
      direccion: existing?.direccion ?? null,
      activo: true,
    });

    const reuseOrUpdate = (existing: Customer): Observable<Customer> => {
      const payload = buildPayload(existing);
      const unchanged =
        existing.activo &&
        normalize(existing.tipoDocumento ?? 'CC') === normalize(payload.tipoDocumento) &&
        normalize(existing.numeroDocumento ?? '') === normalize(payload.numeroDocumento) &&
        existing.nombre.trim() === payload.nombre &&
        normalize(existing.correo ?? '') === normalize(payload.correo);
      if (unchanged) {
        return of(existing);
      }
      return this.api.updateCustomer(existing.id, payload);
    };

    if (
      this.selectedCustomer &&
      normalize(this.selectedCustomer.tipoDocumento ?? 'CC') === normalize(docType) &&
      normalize(this.selectedCustomer.numeroDocumento ?? '') === normalize(docNumber)
    ) {
      return reuseOrUpdate(this.selectedCustomer);
    }

    // Antes de crear un cliente nuevo, verificamos si ya existe en la empresa por documento
    // (evita error 400 "Ya existe un cliente con ese documento en la empresa").
    return this.api.customers(companyId, docNumber).pipe(
      switchMap((page) => {
        const exactMatch = page.content.find(
          (candidate) =>
            normalize(candidate.numeroDocumento ?? '') === normalize(docNumber) &&
            normalize(candidate.tipoDocumento ?? 'CC') === normalize(docType),
        );
        if (exactMatch) {
          this.selectedCustomer = exactMatch;
          return reuseOrUpdate(exactMatch);
        }
        return this.api.createCustomer(buildPayload(null));
      }),
    );
  }

  private buildLineRequests() {
    return this.lines.map((line) => ({
      productoId: line.product.id,
      presentacionId: line.presentationId ?? null,
      cantidad: line.quantity,
      descuento: roundMoney(Math.max(0, Number(line.discount) || 0)),
    }));
  }

  private initializeDefaultPayment(total: number): void {
    const cashMethod =
      this.paymentMethods.find((method) => method.codigo.toUpperCase() === 'EFECTIVO') ??
      this.paymentMethods[0] ??
      null;
    this.paymentRows = cashMethod
      ? [
          {
            id: this.nextPaymentRowId++,
            medioPagoId: cashMethod.id,
            valor: total,
            referencia: '',
          },
        ]
      : [];
    if (this.cashPaymentTotal > 0) {
      const dockPaid = Number(this.paidValue) || 0;
      this.cashReceived = dockPaid >= this.cashPayableTotal ? roundMoney(dockPaid) : this.cashPayableTotal;
    } else {
      this.cashReceived = null;
    }
  }

  private syncCashReceived(): void {
    if (this.cashPaymentTotal <= 0) {
      this.cashReceived = null;
    } else if (this.cashReceived === null) {
      this.cashReceived = this.cashPayableTotal;
    }
  }

  private findMethod(id: number | null): PaymentMethod | undefined {
    if (id === null) return undefined;
    return this.paymentMethods.find((method) => method.id === Number(id));
  }

  private isCashMethod(id: number | null): boolean {
    return this.findMethod(id)?.codigo.toUpperCase() === 'EFECTIVO';
  }

  private estimateLine(line: CartLine): number {
    return estimateCartLine(line).lineTotal;
  }

  private addProduct(product: Product, scannedCode?: string): void {
    if (!product.activo) {
      this.fail(`El producto ${product.sku} está inactivo.`);
      return;
    }
    if (product.precioVenta === null) {
      this.fail(`El producto ${product.sku} no tiene precio de venta informado.`);
      return;
    }
    const warehouseId = this.posSession.current()?.warehouseId;
    if (!warehouseId) {
      this.fail('Debes seleccionar una bodega activa en Control de caja antes de agregar productos.');
      return;
    }

    const matchedBarcode = scannedCode
      ? (product.codigosBarras ?? []).find(
          (b) => b.activo && normalize(b.codigoBarras) === normalize(scannedCode),
        )
      : undefined;
    const scannedFactor = matchedBarcode ? Number(matchedBarcode.factorConversion || 1) : 1;
    const matchedPresentation =
      scannedFactor > 1
        ? (product.presentaciones ?? []).find(
            (p) => p.activo && p.permiteVenta && Number(p.factorABase) === scannedFactor,
          )
        : undefined;

    this.api
      .productStock(product.id, warehouseId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (stock) => {
          this.busy = false;
          const available = Number(stock.disponible ?? 0);
          const existing = this.lines.find((line) => line.product.id === product.id);
          const effectiveFactor = existing ? (existing.presentationFactor ?? 1) : (matchedPresentation ? Number(matchedPresentation.factorABase) : 1);
          const requested = roundQty((existing?.quantity ?? 0) + 1);
          const requestedBase = roundQty(requested * effectiveFactor);

          if (!Number.isFinite(available) || available <= 0) {
            this.fail(
              `No es posible agregar “${product.descripcion}” (${product.sku}): no registra inventario disponible en la bodega activa.`,
            );
            return;
          }
          if (requestedBase > available) {
            if (existing) {
              existing.availableStock = available;
              this.lines = [...this.lines];
            }
            this.fail(
              `Stock insuficiente para “${product.descripcion}” (${product.sku}): disponible ${formatQty(available)}, solicitado ${formatQty(requestedBase)} uds base.`,
            );
            return;
          }

          this.lastReceipt = null;
          if (existing) {
            existing.quantity = requested;
            existing.availableStock = available;
          } else {
            this.lines = [
              ...this.lines,
              {
                product,
                quantity: 1,
                discount: 0,
                availableStock: available,
                presentationId: matchedPresentation?.id ?? null,
                presentationFactor: effectiveFactor,
                presentationDiscountPct: matchedPresentation ? Math.max(0, Number(matchedPresentation.descuentoVolumenPct ?? 0)) : 0,
                presentationName: matchedPresentation?.nombre ?? null,
              },
            ];
          }
          this.lines = [...this.lines];
          this.message = `${product.descripcion} agregado (disponible: ${formatQty(available)}).`;
          this.hasError = false;
          this.changeDetector.markForCheck();
          this.reader?.focus();
        },
        error: (error: unknown) =>
          this.fail(httpErrorMessage(error, 'No fue posible validar el inventario disponible del producto.')),
      });
  }

  private fail(message: string): void {
    this.busy = false;
    this.message = message;
    this.hasError = true;
    this.changeDetector.markForCheck();
    this.reader?.focus();
  }
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase('es-CO');
}

function roundMoney(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;
}

/**
 * Redondea un monto en efectivo al múltiplo de $50 COP inmediatamente superior
 * (denominación mínima circulante en Colombia), evitando vueltas con centavos o
 * fracciones imposibles de entregar en caja.
 */
function roundUpTo50Cop(value: number): number {
  const safe = roundMoney(value);
  if (safe <= 0) return 0;
  return Math.ceil((safe - 1e-9) / 50) * 50;
}

function roundQty(value: number): number {
  return Math.round((Number.isFinite(value) ? value : 0) * 1000) / 1000;
}

function formatQty(value: number): string {
  return Number.isInteger(value) ? String(value) : String(roundQty(value));
}

function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pos-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}
