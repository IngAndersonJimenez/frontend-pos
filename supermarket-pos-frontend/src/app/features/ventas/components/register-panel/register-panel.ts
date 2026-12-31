import { ChangeDetectorRef, Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';
import { PosApi } from '../../services/pos-api';
import { PosSession } from '../../services/pos-session';
import { CashMovement, CashSession, CashSessionState, CashSessionSummary } from '../../models/pos.models';
import { AuthSession } from '../../../../core/services/auth-session';
import { ConfirmDialog } from '../../../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../../../shared/ui/http-error-message';
import { CajaApi } from '../../../administracion/cajas/caja-api';
import { Caja, SucursalOption } from '../../../administracion/cajas/caja.model';
import { BodegaApi } from '../../../administracion/bodegas/bodega-api';
import { Bodega } from '../../../administracion/bodegas/bodega.model';

@Component({
  selector: 'app-register-panel',
  imports: [FormsModule, DatePipe, ConfirmDialog],
  template: `
    <section class="panel" aria-labelledby="register-title">
      <header class="panel__heading"><div><p class="eyebrow">Punto de venta</p><h2 id="register-title">Sesión de caja</h2></div>
        <span class="status" [class.status--open]="posSession.current()?.session?.estado === 'ABIERTA' && !sessionRequiresPriorClose" [class.status--warn]="sessionRequiresPriorClose">{{ sessionRequiresPriorClose ? 'Cierre pendiente' : (posSession.current()?.session?.estado || 'Sin abrir') }}</span>
      </header>
      @if (!posSession.current()) {
        @if (closedSession) {<div class="closing-summary" role="status"><strong>Sesión #{{ closedSession.id }} cerrada</strong>
          <span>Efectivo esperado: {{ money(closedSession.efectivoEsperado) }}</span><span>Efectivo contado: {{ money(closedSession.efectivoContado) }}</span>
          <span>Diferencia: {{ money(closedSession.diferencia) }}</span></div>}
        <p class="hint">Selecciona una sucursal y su caja para abrir la sesión. La bodega es opcional para abrir la caja.</p>
        <form class="form-grid" (ngSubmit)="open()" novalidate>
          <label>Sucursal
            <select name="branch" [(ngModel)]="selectedBranchId" (ngModelChange)="selectBranch($event)" [disabled]="loadingOptions">
              <option [ngValue]="null">{{ loadingOptions ? 'Cargando sucursales…' : 'Selecciona una sucursal' }}</option>
              @for (branch of branches(); track branch.id) { <option [ngValue]="branch.id">{{ branch.codigo }} · {{ branch.nombre }}</option> }
            </select>
          </label>
          <label>Caja registradora
            <select name="register" [(ngModel)]="registerId" [disabled]="!selectedBranchId || loadingOptions">
              <option [ngValue]="null">Selecciona una caja</option>
              @for (register of registers(); track register.id) { <option [ngValue]="register.id">{{ register.codigo }} · {{ register.descripcion }}</option> }
            </select>
          </label>
          <label>Bodega (opcional)
            <select name="warehouse" [(ngModel)]="warehouseId" [disabled]="!selectedBranchId || loadingWarehouses">
              <option [ngValue]="null">{{ loadingWarehouses ? 'Cargando bodegas…' : 'Selecciona una bodega' }}</option>
              @for (warehouse of warehouses(); track warehouse.id) { <option [ngValue]="warehouse.id">{{ warehouse.codigo }} · {{ warehouse.nombre }}</option> }
            </select>
          </label>
          <label>Saldo inicial<input type="number" min="0" step="0.01" name="opening" [(ngModel)]="openingBalance" /></label>
          <button class="button button--primary form-grid__action" [disabled]="busy || !validContext">{{ busy ? 'Abriendo…' : 'Abrir sesión' }}</button>
        </form>
        @if (!loadingOptions && !branches().length && !error) { <p class="hint">La empresa no tiene sucursales disponibles.</p> }
        @if (!loadingOptions && selectedBranchId && !registers().length) { <p class="hint">La sucursal seleccionada no tiene cajas registradoras activas.</p> }
        @if (!loadingWarehouses && selectedBranchId && !warehouses().length) { <p class="hint">No hay bodegas activas. Puedes abrir la caja, pero necesitarás una bodega activa en esta sucursal para registrar ventas.</p> }
      } @else {
        @if (sessionRequiresPriorClose) {
          <div class="overdue-alert" role="alert">
            <strong>Cierre obligatorio del día anterior</strong>
            <span>Esta caja quedó abierta desde el {{ posSession.current()!.session.apertura | date:'short' }}. Reporta el efectivo contado y cierra esta sesión para poder abrir la caja hoy y continuar vendiendo.</span>
          </div>
        }
        <div class="session-info"><div><span>Caja</span><strong>{{ posSession.current()!.session.codigoCaja }} · #{{ posSession.current()!.session.cajaId }}</strong></div>
          <div><span>Sucursal</span><strong>#{{ posSession.current()!.session.sucursalId }}</strong></div>
          <div><span>Sesión</span><strong>#{{ posSession.current()!.session.id }}</strong></div>
          <div><span>Apertura</span><strong>{{ posSession.current()!.session.apertura | date:'short' }}</strong></div>
          <div><span>Saldo inicial</span><strong>{{ money(posSession.current()!.session.saldoInicial) }}</strong></div>
          <div><span>Bodega activa</span><strong>{{ posSession.current()!.warehouseId ? ('#' + posSession.current()!.warehouseId) : 'Sin seleccionar' }}</strong></div></div>
        @if (sessionSummary; as summary) {
          <div class="z-summary" aria-label="Resumen de turno por medio de pago">
            <div class="z-summary__head">
              <h3>Resumen del turno (Cierre Z)</h3>
              <span>{{ summary.cantidadVentasPagadas }} ventas · Total {{ money(summary.totalVentasPagadas) }}</span>
            </div>
            <div class="z-summary__grid">
              <div><span>Efectivo esperado en caja</span><strong>{{ money(summary.efectivoEsperado) }}</strong></div>
              @for (pm of summary.pagosPorMedio; track pm.codigo) {
                <div><span>{{ pm.descripcion }} ({{ pm.cantidadPagos }})</span><strong>{{ money(pm.total) }}</strong></div>
              }
            </div>
          </div>
        }
        @if (!sessionRequiresPriorClose) {
          <div class="movement-form">
            <h3>Movimiento de efectivo</h3>
            <form class="form-grid" (ngSubmit)="addMovement()" novalidate>
              <label>Tipo<select name="type" [(ngModel)]="movementType"><option>INGRESO</option><option>EGRESO</option><option>RETIRO</option></select></label>
              <label>Concepto<input name="concept" maxlength="150" [(ngModel)]="concept" required /></label>
              <label>Valor<input name="value" type="number" min="0.01" step="0.01" [(ngModel)]="movementValue" required /></label>
              <button class="button button--secondary" [disabled]="busy">Registrar movimiento</button>
            </form>
          </div>
        }
        <div class="movement-heading"><h3>Movimientos recientes</h3><button class="button button--text" type="button" (click)="refresh()" [disabled]="busy">Actualizar</button></div>
        @if (movements.length) {
          <div class="table-wrap"><table><thead><tr><th>Hora</th><th>Concepto</th><th>Tipo</th><th class="number">Valor</th></tr></thead>
            <tbody>@for (item of movements; track item.id) {<tr><td>{{ item.fecha | date:'short' }}</td><td>{{ item.concepto }}</td><td>{{ item.tipo }}</td><td class="number">{{ money(item.valor) }}</td></tr>}</tbody></table></div>
        } @else { <p class="empty">No hay movimientos para mostrar.</p> }
        <form class="close-form" (ngSubmit)="requestClose()" novalidate><label>Efectivo contado al cierre<input type="number" min="0" step="0.01" name="counted" [(ngModel)]="countedCash" required /></label>
          <button class="button button--danger" [disabled]="busy || countedCash === null">{{ busy ? 'Procesando…' : 'Cerrar caja' }}</button></form>
      }
      @if (notice) { <p class="notice-success" role="status">{{ notice }}</p> }
      @if (error) { <p class="error" role="alert">{{ error }}</p> }
      <app-confirm-dialog
        [open]="confirmCloseOpen"
        title="Cerrar sesión de caja"
        message="¿Confirmas el cierre de esta sesión de caja con el efectivo contado ingresado?"
        confirmLabel="Cerrar caja"
        [processing]="busy"
        (confirmed)="confirmClose()"
        (cancelled)="confirmCloseOpen = false"
      />
    </section>
  `,
  styles: [`
    :host { display:block; }
    .panel { padding:1.25rem; border:1px solid var(--color-border); border-radius:var(--radius-card); background:var(--color-surface); box-shadow:var(--shadow-card); }
    .panel__heading,.movement-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
    h2,h3,p { margin:0; } h2 { font-size:1.1rem; } h3 { font-size:.92rem; }
    .eyebrow { margin-bottom:.25rem; color:var(--color-primary); font-size:.7rem; font-weight:700; letter-spacing:.08em; text-transform:uppercase; }
    .status { padding:.3rem .65rem; border-radius:2rem; background:var(--color-background-muted); color:var(--color-text-secondary); font-size:.75rem; font-weight:700; }
    .status--open { background:#e8f5eb; color:var(--color-success); }
    .status--warn { background:#fff3d6; color:#9a5b00; }
    .overdue-alert { display:grid; gap:.25rem; margin:1rem 0 0; padding:.85rem 1rem; border:1px solid #f0c36d; border-radius:.65rem; background:#fff8e6; color:#7c4a03; font-size:.82rem; }
    .hint,.empty { margin:1rem 0; color:var(--color-text-secondary); line-height:1.5; }
    .closing-summary { display:grid; gap:.35rem; margin:1rem 0; padding:.8rem; border-radius:.65rem; background:var(--color-primary-soft); color:var(--color-text-primary); font-size:.8rem; }
    .form-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.8rem; margin-top:1rem; }
    label { display:grid; gap:.35rem; color:var(--color-text-secondary); font-size:.78rem; font-weight:600; }
    input,select { width:100%; min-width:0; height:2.6rem; padding:0 .65rem; border:1px solid var(--color-border-strong); border-radius:var(--radius-control); background:var(--color-surface); color:var(--color-text-primary); }
    .form-grid__action { grid-column:1/-1; }
    .button { min-height:2.55rem; padding:.5rem .8rem; border:0; border-radius:var(--radius-control); font-weight:650; cursor:pointer; }
    .button:disabled { opacity:.55; cursor:not-allowed; }
    .button--primary { background:var(--color-primary); color:white; }.button--secondary { align-self:end; background:var(--color-primary-soft); color:var(--color-primary); }.button--text { background:transparent; color:var(--color-primary); }.button--danger { background:#fff0ed; color:var(--color-danger); }
    .session-info { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.75rem; margin:1rem 0; }
    .session-info div { display:grid; gap:.2rem; padding:.65rem; border-radius:.6rem; background:var(--color-background-muted); }.session-info span { color:var(--color-text-secondary); font-size:.72rem; }.session-info strong { font-size:.82rem; }
    .z-summary { display:grid; gap:.55rem; margin:0 0 1rem; padding:.85rem; border:1px solid #c9e2d2; border-radius:.65rem; background:#f5fbf7; }
    .z-summary__head { display:flex; align-items:center; justify-content:space-between; gap:.5rem; flex-wrap:wrap; font-size:.78rem; color:#2b5944; }
    .z-summary__grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(10rem,1fr)); gap:.5rem; }
    .z-summary__grid div { display:grid; gap:.15rem; padding:.5rem .65rem; border:1px solid #dcece2; border-radius:.5rem; background:#fff; }
    .z-summary__grid span { font-size:.7rem; color:var(--color-text-secondary); }
    .z-summary__grid strong { font-size:.85rem; color:#125633; }
    .movement-form { padding:1rem 0; border-top:1px solid var(--color-border-subtle); border-bottom:1px solid var(--color-border-subtle); }
    .movement-heading { margin:1rem 0 .5rem; }.table-wrap { overflow:auto; max-height:14rem; }table { width:100%; border-collapse:collapse; font-size:.78rem; text-align:left; }th,td { padding:.55rem .4rem; border-bottom:1px solid var(--color-border-subtle); white-space:nowrap; }th { color:var(--color-text-secondary); font-weight:600; }.number { text-align:right; }
    .close-form { display:flex; align-items:end; justify-content:space-between; gap:1rem; margin-top:1rem; }.close-form label { flex:1; }
    .error { margin-top:.8rem; color:var(--color-danger); font-size:.82rem; }
    .notice-success { margin-top:.8rem; color:var(--color-success); font-size:.82rem; }
    @media(max-width:520px) { .form-grid,.session-info { grid-template-columns:1fr; }.close-form { align-items:stretch; flex-direction:column; } }
  `],
})
export class RegisterPanel implements OnInit {
  protected readonly posSession = inject(PosSession);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly api = inject(PosApi);
  private readonly authSession = inject(AuthSession);
  private readonly cajaApi = inject(CajaApi);
  private readonly bodegaApi = inject(BodegaApi);
  private companyId: number | null = null;
  protected readonly branches = signal<SucursalOption[]>([]);
  protected readonly registers = signal<Caja[]>([]);
  private readonly companyRegisters = signal<Caja[]>([]);
  protected readonly warehouses = signal<Bodega[]>([]);
  protected selectedBranchId: number | null = null;
  protected registerId: number | null = null;
  protected warehouseId: number | null = null;
  protected openingBalance = 0;
  protected countedCash: number | null = null;
  protected movementType = 'INGRESO';
  protected concept = '';
  protected movementValue: number | null = null;
  protected closedSession: CashSession | null = null;
  protected sessionSummary: CashSessionSummary | null = null;
  protected movements: CashMovement[] = [];
  protected busy = false;
  protected loadingOptions = false;
  protected loadingWarehouses = false;
  protected notice = '';
  protected error = '';
  protected confirmCloseOpen = false;
  protected get validContext(): boolean { return positive(this.companyId) && positive(this.selectedBranchId) && positive(this.registerId); }
  protected get sessionRequiresPriorClose(): boolean { return this.posSession.isOverdue(this.posSession.current()?.session); }

  ngOnInit(): void {
    this.companyId = this.empresaId();
    const state = this.posSession.current();
    if (state) {
      if (this.companyId !== null && state.companyId !== this.companyId) {
        this.posSession.set({ ...state, companyId: this.companyId });
      }
      this.registerId = state.session.cajaId;
      this.warehouseId = state.warehouseId;
      this.refresh();
    } else {
      this.recoverOrLoadOptions();
    }
  }

  private recoverOrLoadOptions(): void {
    this.busy = true;
    this.api
      .currentOpenSession()
      .pipe(
        switchMap((session) => {
          if (session.estado !== 'ABIERTA') return of(null);
          return this.bodegaApi.listarPorSucursal(session.sucursalId).pipe(
            map((warehouses) => ({
              session,
              warehouseId: warehouses.find((w) => w.activo)?.id ?? null,
            })),
            catchError(() => of({ session, warehouseId: null })),
          );
        }),
        catchError(() => of(null)),
      )
      .subscribe((recovered) => {
        if (recovered) {
          this.registerId = recovered.session.cajaId;
          this.warehouseId = recovered.warehouseId;
          const companyId = this.companyId ?? 1;
          this.posSession.set({
            session: recovered.session,
            companyId,
            warehouseId: recovered.warehouseId,
          });
          this.notice = this.posSession.isOverdue(recovered.session)
            ? 'Se detectó una sesión abierta del día anterior. Reporta su cierre para habilitar la apertura de hoy.'
            : 'Se recuperó automáticamente tu sesión de caja abierta.';
          this.busy = false;
          this.refresh();
          return;
        }
        this.busy = false;
        this.loadOpeningOptions();
      });
  }

  protected selectBranch(value: number | null): void {
    const sucursalId = typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
    this.selectedBranchId = sucursalId;
    this.registerId = null;
    this.warehouseId = null;
    this.registers.set([]);
    this.warehouses.set([]);
    this.error = '';
    if (sucursalId === null) return;

    const activeRegisters = this.companyRegisters().filter((register) => register.sucursalId === sucursalId && register.activa);
    this.registers.set(activeRegisters);
    if (activeRegisters.length === 1) this.registerId = activeRegisters[0].id;
    this.loadingWarehouses = true;
    this.bodegaApi.listarPorSucursal(sucursalId).subscribe({
      next: (warehouses) => {
        const activeWarehouses = warehouses.filter((warehouse) => warehouse.activo);
        this.warehouses.set(activeWarehouses);
        if (activeWarehouses.length === 1) this.warehouseId = activeWarehouses[0].id;
        this.loadingWarehouses = false;
        this.changeDetector.markForCheck();
      },
      error: (err: unknown) => { this.loadingWarehouses = false; this.fail(err, 'No fue posible consultar las bodegas de la sucursal.'); },
    });
  }

  protected open(): void {
    if (!this.validContext || this.busy) return;
    const usuarioId = this.usuarioId();
    if (usuarioId === null) { this.error = 'La sesión no contiene el identificador del usuario.'; return; }
    this.busy = true; this.error = ''; this.notice = '';
    this.api.activeSession(this.registerId!, usuarioId).subscribe({
      next: (session) => this.useSession(session, 'Se recuperó la sesión abierta de esta caja.'),
      error: (err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 404) {
          this.createSession(usuarioId);
        } else this.fail(err, 'No fue posible consultar la sesión abierta de la caja.');
      },
    });
  }

  private createSession(usuarioId: number): void {
    this.api.openSession(this.registerId!, Number(this.openingBalance) || 0, usuarioId).subscribe({
      next: (session) => this.useSession(session, 'Sesión de caja abierta correctamente.'),
      error: (err: unknown) => {
        if (err instanceof HttpErrorResponse && err.status === 409) {
          this.api.activeSession(this.registerId!, usuarioId).subscribe({
            next: (session) => this.useSession(session, 'Se recuperó la sesión que ya estaba abierta.'),
            error: (lookupError: unknown) => this.fail(lookupError, 'La caja ya tiene una sesión abierta que no puede reanudarse con este usuario.'),
          });
        } else this.fail(err, 'No fue posible abrir la sesión de caja.');
      },
    });
  }

  private useSession(session: CashSession, notice: string): void {
    const state: CashSessionState = { session, companyId: this.companyId!, warehouseId: this.warehouseId };
    this.closedSession = null;
    this.posSession.set(state);
    this.notice = notice;
    this.busy = false;
    this.refresh();
  }

  protected refresh(): void {
    const session = this.posSession.current()?.session;
    if (!session) return;
    const usuarioId = this.usuarioId();
    if (usuarioId === null) { this.error = 'La sesión no contiene el identificador del usuario.'; return; }
    this.busy = true; this.error = '';
    this.api.session(session.id, usuarioId).subscribe({
      next: (current) => {
        if (current.estado !== 'ABIERTA') {
          this.posSession.clear();
          this.movements = [];
          this.busy = false;
          this.loadOpeningOptions();
          return;
        }
        const existingState = this.posSession.current();
        if (existingState) {
          this.posSession.set({ ...existingState, session: current });
        }
        this.api.sessionSummary(session.id).pipe(catchError(() => of(null))).subscribe((summary) => {
          this.sessionSummary = summary;
          this.changeDetector.markForCheck();
        });
        this.api.movements(session.id, usuarioId).subscribe({
          next: (page) => {
            this.movements = page.content;
            this.busy = false;
            this.changeDetector.markForCheck();
          },
          error: (err: unknown) => this.fail(err, 'No fue posible consultar los movimientos.'),
        });
      }, error: (err: unknown) => this.fail(err, 'No fue posible validar la sesión de caja.'),
    });
  }

  protected addMovement(): void {
    const session = this.posSession.current()?.session;
    if (!session || !this.concept.trim() || !this.movementValue || this.movementValue <= 0) return;
    const usuarioId = this.usuarioId();
    if (usuarioId === null) { this.error = 'La sesión no contiene el identificador del usuario.'; return; }
    this.busy = true; this.error = '';
    this.api.registerMovement(session.id, usuarioId, { tipo: this.movementType, concepto: this.concept.trim(), valor: this.movementValue, referencia: null }).subscribe({
      next: () => { this.concept = ''; this.movementValue = null; this.refresh(); },
      error: (err: unknown) => this.fail(err, 'No fue posible registrar el movimiento.'),
    });
  }

  protected requestClose(): void {
    const session = this.posSession.current()?.session;
    if (!session || this.countedCash === null || this.countedCash < 0) return;
    this.confirmCloseOpen = true;
    this.changeDetector.markForCheck();
  }

  protected confirmClose(): void {
    const session = this.posSession.current()?.session;
    if (!session || this.countedCash === null || this.countedCash < 0) {
      this.confirmCloseOpen = false;
      return;
    }
    const usuarioId = this.usuarioId();
    if (usuarioId === null) {
      this.confirmCloseOpen = false;
      this.error = 'La sesión no contiene el identificador del usuario.';
      return;
    }
    this.busy = true; this.error = '';
    this.api.closeSession(session.id, usuarioId, this.countedCash).subscribe({
      next: (closed) => {
        this.confirmCloseOpen = false;
        this.closedSession = closed;
        this.sessionSummary = null;
        this.posSession.clear();
        this.movements = [];
        this.countedCash = null;
        this.busy = false;
        this.notice = `Sesión #${closed.id} cerrada correctamente.`;
        this.loadOpeningOptions();
        this.changeDetector.markForCheck();
      },
      error: (err: unknown) => {
        this.confirmCloseOpen = false;
        this.fail(err, 'No fue posible cerrar la caja.');
      },
    });
  }

  protected money(value: number | string | null): string { return value === null ? '—' : new Intl.NumberFormat('es-CO', { style:'currency', currency:'COP' }).format(Number(value)); }
  private loadOpeningOptions(): void {
    if (this.companyId === null) { this.error = 'La sesión no contiene el identificador de la empresa. Vuelve a iniciar sesión.'; return; }
    this.loadingOptions = true;
    forkJoin({ branches: this.allBranches(), registers: this.allRegisters() }).subscribe({
      next: ({ branches, registers }) => {
        this.branches.set(branches);
        this.companyRegisters.set(registers);
        this.loadingOptions = false;
        this.changeDetector.markForCheck();
        if (branches.length === 1) this.selectBranch(branches[0].id);
      },
      error: (err: unknown) => { this.loadingOptions = false; this.fail(err, 'No fue posible consultar las sucursales y cajas de la empresa.'); },
    });
  }
  private allBranches(): Observable<SucursalOption[]> {
    const empresaId = this.companyId!;
    return this.cajaApi.sucursalesDisponibles(0, 100, '', empresaId).pipe(switchMap((first) => {
      const pages = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) => this.cajaApi.sucursalesDisponibles(index + 1, 100, '', empresaId));
      return pages.length ? forkJoin(pages).pipe(map((rest) => [first, ...rest].flatMap((page) => page.content))) : of(first.content);
    }));
  }
  private allRegisters(): Observable<Caja[]> {
    const empresaId = this.companyId!;
    return this.cajaApi.listar(0, 100, '', empresaId).pipe(switchMap((first) => {
      const pages = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) => this.cajaApi.listar(index + 1, 100, '', empresaId));
      return pages.length ? forkJoin(pages).pipe(map((rest) => [first, ...rest].flatMap((page) => page.content))) : of(first.content);
    }));
  }
  private empresaId(): number | null {
    const id = this.authSession.session()?.idUser;
    return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
  }
  private usuarioId(): number | null {
    const id = this.authSession.session()?.idUser;
    return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
  }
  private fail(error: unknown, fallback: string): void {
    this.busy = false;
    this.error = httpErrorMessage(error, fallback);
    this.changeDetector.markForCheck();
  }
}

function positive(value: number | null): boolean { return value !== null && Number.isInteger(Number(value)) && Number(value) > 0; }
