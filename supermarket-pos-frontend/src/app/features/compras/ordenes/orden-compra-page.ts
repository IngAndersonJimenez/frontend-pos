import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { OrdenCompraApi } from './orden-compra-api';
import {
  EstadoOrdenCompra,
  OrdenCompraDetalle,
  OrdenCompraResumen,
} from './orden-compra.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, DecimalPipe, FormsModule, RouterLink],
  selector: 'app-orden-compra-page',
  styleUrl: './orden-compra-page.scss',
  templateUrl: './orden-compra-page.html',
})
export class OrdenCompraPage implements OnInit {
  private readonly api = inject(OrdenCompraApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly ordenes = signal<OrdenCompraResumen[]>([]);
  protected readonly seleccionada = signal<OrdenCompraDetalle | null>(null);
  protected readonly loading = signal(false);
  protected readonly acting = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected estado: EstadoOrdenCompra | '' = '';
  protected q = '';
  protected page = 0;
  protected readonly totalPages = signal(0);

  // Cantidades a recibir ahora por idDetalleOrdenCompra
  protected recepcionMap: Record<number, number> = {};

  ngOnInit(): void {
    this.cargar(0);
  }

  protected cargar(targetPage = 0): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .listar({ estado: this.estado, q: this.q, page: targetPage, size: 15 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.ordenes.set(res.content);
          this.page = res.number;
          this.totalPages.set(res.totalPages);
          this.loading.set(false);
        },
        error: (err) => {
          this.error.set(httpErrorMessage(err, 'No fue posible cargar las órdenes de compra.'));
          this.loading.set(false);
        },
      });
  }

  protected verDetalle(id: number): void {
    this.error.set('');
    this.notice.set('');
    this.api
      .consultar(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (det) => {
          this.seleccionada.set(det);
          this.recepcionMap = {};
          for (const l of det.lineas) {
            this.recepcionMap[l.id] = l.cantidadPendiente;
          }
        },
        error: (err) => this.error.set(httpErrorMessage(err, 'No fue posible cargar el detalle de la orden.')),
      });
  }

  protected cerrarDetalle(): void {
    this.seleccionada.set(null);
    this.recepcionMap = {};
  }

  protected aprobar(id: number): void {
    this.ejecutarAccion(this.api.aprobar(id), 'Orden de compra aprobada. El stock en tránsito ya se descuenta en el sugerido.');
  }

  protected marcarEnviada(id: number): void {
    this.ejecutarAccion(this.api.marcarEnviada(id), 'Orden marcada como enviada al proveedor.');
  }

  protected cancelar(id: number): void {
    this.ejecutarAccion(this.api.cancelar(id), 'Orden de compra cancelada.');
  }

  protected registrarRecepcion(): void {
    const oc = this.seleccionada();
    if (!oc) return;
    const lineas = oc.lineas
      .map((l) => ({
        detalleOrdenCompraId: l.id,
        cantidadRecibidaAhora: Number(this.recepcionMap[l.id] ?? 0),
      }))
      .filter((l) => l.cantidadRecibidaAhora > 0);
    if (lineas.length === 0) {
      this.error.set('Ingresa una cantidad mayor que cero en al menos una línea.');
      return;
    }
    this.ejecutarAccion(this.api.registrarRecepcion(oc.id, lineas), 'Recepción registrada correctamente.');
  }

  protected generarCompra(id: number): void {
    this.acting.set(true);
    this.error.set('');
    this.notice.set('');
    this.api
      .generarBorradorCompra(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (fac) => {
          this.acting.set(false);
          this.notice.set(`Se generó el borrador de compra ${fac.numeroFactura}. Puedes contabilizarlo en Compras.`);
        },
        error: (err) => {
          this.acting.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible generar el borrador de compra.'));
        },
      });
  }

  protected estadoLabel(estado: EstadoOrdenCompra): string {
    switch (estado) {
      case 'BORRADOR':
        return 'Borrador';
      case 'APROBADA':
        return 'Aprobada';
      case 'ENVIADA':
        return 'Enviada';
      case 'RECIBIDA_PARCIAL':
        return 'Recibida parcial';
      case 'RECIBIDA_TOTAL':
        return 'Recibida total';
      case 'CANCELADA':
        return 'Cancelada';
    }
  }

  protected puedeRecibir(estado: EstadoOrdenCompra): boolean {
    return estado === 'APROBADA' || estado === 'ENVIADA' || estado === 'RECIBIDA_PARCIAL';
  }

  private ejecutarAccion(obs: ReturnType<OrdenCompraApi['aprobar']>, msg: string): void {
    this.acting.set(true);
    this.error.set('');
    this.notice.set('');
    obs.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (det) => {
        this.acting.set(false);
        this.seleccionada.set(det);
        this.recepcionMap = {};
        for (const l of det.lineas) {
          this.recepcionMap[l.id] = l.cantidadPendiente;
        }
        this.notice.set(msg);
        this.cargar(this.page);
      },
      error: (err) => {
        this.acting.set(false);
        this.error.set(httpErrorMessage(err, 'No fue posible actualizar la orden de compra.'));
      },
    });
  }
}
