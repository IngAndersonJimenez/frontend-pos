import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EChartsCoreOption, EChartsInitOpts } from 'echarts/core';
import { NgxEchartsDirective } from 'ngx-echarts';
import { AuthSession } from '../../core/services/auth-session';
import { httpErrorMessage } from '../../shared/ui/http-error-message';
import { DashboardApi } from './dashboard-api';
import { DashboardPeriodDays, DashboardResumen } from './dashboard.model';

interface QuickLink {
  label: string;
  path: string;
  hint: string;
}

const ALL_QUICK_LINKS: QuickLink[] = [
  { label: 'Caja registradora (Ventas)', path: '/ventas', hint: 'Facturar POS y FE' },
  { label: 'Control de caja', path: '/ventas/control-caja', hint: 'Apertura, movimientos y cierre Z' },
  { label: 'Historial de ventas', path: '/ventas/historial', hint: 'Reimpresión y anulaciones' },
  { label: 'Productos', path: '/productos', hint: 'Catálogo, precios e impuestos' },
  { label: 'Clientes', path: '/clientes', hint: 'Directorio POS y DIAN' },
  { label: 'Inventario', path: '/inventario', hint: 'Existencias, Kardex y lotes' },
  { label: 'Compras', path: '/compras', hint: 'Facturas y carga XML DIAN' },
  { label: 'Cuentas por pagar', path: '/compras/cuentas-por-pagar', hint: 'Cartera y abonos a proveedores' },
  { label: 'Proveedores', path: '/proveedores', hint: 'Terceros y homologación' },
];

const CHART_PALETTE = ['#0f766e', '#2563eb', '#d97706', '#7c3aed', '#059669', '#dc2626', '#475569'];

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, DecimalPipe, RouterLink, NgxEchartsDirective],
  selector: 'app-dashboard',
  styleUrl: './dashboard.scss',
  templateUrl: './dashboard.html',
})
export class Dashboard implements OnInit {
  private readonly api = inject(DashboardApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly periods: DashboardPeriodDays[] = [7, 14, 30];
  protected readonly selectedPeriod = signal<DashboardPeriodDays>(7);
  protected readonly loading = signal(false);
  protected readonly error = signal('');
  protected readonly data = signal<DashboardResumen | null>(null);
  protected readonly chartInitOpts: EChartsInitOpts = { renderer: 'svg' };

  protected readonly quickLinks = computed(() =>
    ALL_QUICK_LINKS.filter((link) => this.authSession.hasModulePermission(link.path)),
  );

  protected readonly hasSalesInPeriod = computed(() => {
    const res = this.data();
    return Boolean(res && res.serieVentas.some((d) => d.total > 0 || d.transacciones > 0));
  });

  protected readonly hasPaymentBreakdown = computed(() => {
    const res = this.data();
    return Boolean(res && res.ventasPorMedioPago.length > 0);
  });

  protected readonly salesChartOptions = computed<EChartsCoreOption>(() => {
    const res = this.data();
    const series = res?.serieVentas ?? [];
    const labels = series.map((d) => this.shortDate(d.fecha));
    const totals = series.map((d) => d.total);
    const counts = series.map((d) => d.transacciones);

    return {
      color: ['#0f766e', '#2563eb'],
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const items = Array.isArray(params) ? params : [];
          if (!items.length) return '';
          const idx = (items[0] as { dataIndex?: number }).dataIndex ?? 0;
          const row = series[idx];
          if (!row) return '';
          return `<strong>${row.fecha}</strong><br/>Ventas: $${Math.round(row.total).toLocaleString('es-CO')}<br/>Transacciones: ${row.transacciones}`;
        },
      },
      legend: { bottom: 0, textStyle: { color: '#475569', fontSize: 12 } },
      grid: { top: 18, left: 12, right: 16, bottom: 38, containLabel: true },
      xAxis: {
        type: 'category',
        data: labels,
        axisLine: { lineStyle: { color: '#cbd5e1' } },
        axisLabel: { color: '#475569', fontSize: 11 },
      },
      yAxis: [
        {
          type: 'value',
          name: 'COP',
          nameTextStyle: { color: '#64748b', fontSize: 11 },
          axisLabel: {
            color: '#64748b',
            fontSize: 11,
            formatter: (v: number) => (v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}M` : v >= 1_000 ? `${Math.round(v / 1_000)}k` : `${v}`),
          },
          splitLine: { lineStyle: { color: '#e2e8f0', type: 'dashed' } },
        },
        {
          type: 'value',
          minInterval: 1,
          axisLabel: { color: '#64748b', fontSize: 11 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: 'Ventas (COP)',
          type: 'bar',
          barMaxWidth: 28,
          itemStyle: { borderRadius: [6, 6, 0, 0] },
          data: totals,
        },
        {
          name: 'Transacciones',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 6,
          lineStyle: { width: 2.5 },
          data: counts,
        },
      ],
    };
  });

  protected readonly paymentChartOptions = computed<EChartsCoreOption>(() => {
    const items = this.data()?.ventasPorMedioPago ?? [];
    return {
      color: CHART_PALETTE,
      tooltip: {
        trigger: 'item',
        formatter: (params: unknown) => {
          const p = params as { name?: string; value?: number; percent?: number };
          const val = typeof p.value === 'number' ? Math.round(p.value).toLocaleString('es-CO') : '0';
          return `<strong>${p.name ?? ''}</strong><br/>$${val} (${p.percent ?? 0}%)`;
        },
      },
      legend: { bottom: 0, textStyle: { color: '#475569', fontSize: 11 } },
      series: [
        {
          name: 'Medios de pago',
          type: 'pie',
          radius: ['46%', '72%'],
          center: ['50%', '43%'],
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: '#fff', borderWidth: 2 },
          label: { show: false },
          data: items.map((m) => ({ name: m.descripcion, value: m.total })),
        },
      ],
    };
  });

  ngOnInit(): void {
    this.load(this.selectedPeriod());
  }

  protected selectPeriod(days: DashboardPeriodDays): void {
    if (this.selectedPeriod() === days && this.data()) return;
    this.selectedPeriod.set(days);
    this.load(days);
  }

  protected load(days = this.selectedPeriod()): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .resumen(days)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.data.set(res);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(httpErrorMessage(err, 'No fue posible cargar los indicadores del dashboard.'));
        },
      });
  }

  protected hasPermission(path: string): boolean {
    return this.authSession.hasModulePermission(path);
  }

  private shortDate(isoDate: string): string {
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}`;
  }
}
