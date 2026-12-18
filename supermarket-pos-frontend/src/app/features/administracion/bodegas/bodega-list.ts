import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, map, of, switchMap } from 'rxjs';
import { AuthSession } from '../../../core/services/auth-session';
import { SucursalApi } from '../sucursales/sucursal-api';
import { Sucursal } from '../sucursales/sucursal.model';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { DataTableAction, DataTableColumn } from '../../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { BodegaApi } from './bodega-api';
import { Bodega, BodegaRequest } from './bodega.model';
import { BodegaForm } from './bodega-form';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, PageHeader, DataTable, ConfirmDialog, BodegaForm],
  selector: 'app-bodega-list',
  styleUrl: './bodega-list.scss',
  templateUrl: './bodega-list.html',
})
export class BodegaList implements OnInit {
  private readonly api = inject(BodegaApi);
  private readonly sucursalApi = inject(SucursalApi);
  private readonly authSession = inject(AuthSession);

  protected readonly branches = signal<Sucursal[]>([]);
  protected readonly selectedBranchId = signal<number | null>(null);
  protected readonly bodegas = signal<Bodega[]>([]);
  protected readonly loadingBranches = signal(false);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly editing = signal<Bodega | null | undefined>(undefined);
  protected readonly details = signal<Bodega | null>(null);
  protected readonly pendingStatus = signal<Bodega | null>(null);
  protected readonly columns: DataTableColumn[] = [
    { key: 'id', label: 'ID' }, { key: 'codigo', label: 'Código' }, { key: 'nombre', label: 'Nombre' },
    { key: 'tipo', label: 'Tipo' }, { key: 'activo', label: 'Estado', kind: 'status' },
  ];
  protected readonly actions: DataTableAction[] = [
    { id: 'view', label: 'Ver detalle' }, { id: 'edit', label: 'Editar' }, { id: 'status', label: 'Inactivar / activar' },
  ];

  ngOnInit(): void { this.loadBranches(); }

  protected branchChanged(event: Event): void {
    const raw = (event.target as HTMLSelectElement).value;
    const id = Number(raw);
    this.selectedBranchId.set(Number.isInteger(id) && id > 0 ? id : null);
    this.editing.set(undefined);
    this.details.set(null);
    this.notice.set('');
    if (this.selectedBranchId()) this.loadBodegas();
    else this.bodegas.set([]);
  }

  protected openCreate(): void {
    this.notice.set(''); this.error.set(''); this.details.set(null); this.editing.set(null);
  }

  protected onAction(event: { action: string; row: object }): void {
    const bodega = event.row as Bodega;
    this.notice.set(''); this.error.set('');
    if (event.action === 'edit') this.editing.set(bodega);
    if (event.action === 'view') this.loadDetails(bodega.id);
    if (event.action === 'status') this.pendingStatus.set(bodega);
  }

  protected confirmChangeStatus(): void {
    const row = this.pendingStatus();
    if (!row || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.api.cambiarEstado(row.id, !row.activo).subscribe({
      next: () => {
        this.saving.set(false);
        this.pendingStatus.set(null);
        this.notice.set(row.activo ? 'Bodega inactivada.' : 'Bodega activada.');
        this.loadBodegas();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.pendingStatus.set(null);
        this.error.set(httpErrorMessage(error, 'No se pudo cambiar el estado de la bodega.'));
      },
    });
  }

  protected save(request: BodegaRequest): void {
    if (this.saving()) return;
    this.saving.set(true); this.error.set('');
    const current = this.editing();
    const operation = current ? this.api.actualizar(current.id, request) : this.api.crear(request);
    operation.subscribe({
      next: () => {
        this.saving.set(false); this.editing.set(undefined);
        this.notice.set(current ? 'Bodega actualizada correctamente.' : 'Bodega creada correctamente.');
        this.loadBodegas();
      },
      error: (error: unknown) => { this.saving.set(false); this.error.set(httpErrorMessage(error, 'No se pudo guardar la bodega.')); },
    });
  }

  protected retry(): void {
    if (this.selectedBranchId()) this.loadBodegas();
    else this.loadBranches();
  }

  private loadBranches(): void {
    const empresaId = this.empresaId();
    if (empresaId === null) { this.error.set('La sesión no contiene el identificador de la empresa. Vuelve a iniciar sesión.'); return; }
    this.loadingBranches.set(true); this.error.set('');
    this.sucursalApi.listar(0, 100, '', empresaId).pipe(
      switchMap((first) => {
        const remaining = Array.from({ length: Math.max(0, first.totalPages - 1) }, (_, index) =>
          this.sucursalApi.listar(index + 1, 100, '', empresaId));
        return remaining.length ? forkJoin(remaining).pipe(map((pages) => [first, ...pages].flatMap((page) => page.content))) : of(first.content);
      }),
    ).subscribe({
      next: (branches) => {
        this.branches.set(branches); this.loadingBranches.set(false);
        if (branches.length === 1) { this.selectedBranchId.set(branches[0].id); this.loadBodegas(); }
      },
      error: (error: unknown) => { this.loadingBranches.set(false); this.error.set(httpErrorMessage(error, 'No se pudieron consultar las sucursales.')); },
    });
  }

  private loadBodegas(): void {
    const sucursalId = this.selectedBranchId();
    if (!sucursalId) return;
    this.loading.set(true); this.error.set(''); this.details.set(null);
    this.api.listarPorSucursal(sucursalId).subscribe({
      next: (records) => { this.bodegas.set(records); this.loading.set(false); },
      error: (error: unknown) => { this.loading.set(false); this.error.set(httpErrorMessage(error, 'No se pudieron cargar las bodegas de la sucursal.')); },
    });
  }

  private loadDetails(id: number): void {
    this.loading.set(true); this.details.set(null);
    this.api.consultar(id).subscribe({
      next: (record) => { this.details.set(record); this.loading.set(false); },
      error: (error: unknown) => { this.loading.set(false); this.error.set(httpErrorMessage(error, 'No se pudo consultar la bodega.')); },
    });
  }

  private empresaId(): number | null {
    const id = this.authSession.session()?.idUser;
    return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
  }
}
