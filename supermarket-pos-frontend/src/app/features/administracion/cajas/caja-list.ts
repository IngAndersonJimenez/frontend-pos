import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { AuthSession } from '../../../core/services/auth-session';
import { CajaApi } from './caja-api';
import { Caja, CajaRequest } from './caja.model';
import { CajaForm } from './caja-form';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, SearchInput, DataTable, ConfirmDialog, CajaForm],
  selector: 'app-caja-list',
  styleUrl: '../../catalogos/catalog-list.scss',
  templateUrl: './caja-list.html',
})
export class CajaList implements OnInit {
  private readonly api = inject(CajaApi);
  private readonly authSession = inject(AuthSession);
  protected readonly pageData = signal<PageResult<Caja>>({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly editing = signal<Caja | null | undefined>(undefined);
  protected readonly details = signal<Caja | null>(null);
  protected readonly pendingStatus = signal<Caja | null>(null);
  protected readonly search = signal('');
  protected readonly columns: DataTableColumn[] = [
    { key: 'id', label: 'ID' },
    { key: 'codigo', label: 'Código' },
    { key: 'descripcion', label: 'Descripción' },
    { key: 'sucursalNombre', label: 'Sucursal' },
    { key: 'activa', label: 'Estado', kind: 'status' },
  ];
  protected readonly actions: DataTableAction[] = [
    { id: 'view', label: 'Ver detalle' },
    { id: 'edit', label: 'Editar' },
    { id: 'status', label: 'Inactivar / activar' },
  ];

  ngOnInit(): void { this.load(0, 10); }

  protected load(page = this.pageData().number, size = this.pageData().size): void {
    const empresaId = this.empresaId();
    if (empresaId === null) {
      this.error.set('La sesión no contiene el identificador de la empresa. Vuelve a iniciar sesión.');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    this.api.listar(page, size, this.search(), empresaId).subscribe({
      next: (data) => { this.pageData.set(data); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(httpErrorMessage(error, 'No se pudieron cargar las cajas.')); this.loading.set(false); },
    });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.load(0, this.pageData().size);
  }

  protected onPageChange(event: { page: number; size: number }): void { this.load(event.page, event.size); }
  protected openCreate(): void { this.notice.set(''); this.details.set(null); this.editing.set(null); }

  protected onAction(event: { action: string; row: object }): void {
    const caja = event.row as Caja;
    this.notice.set('');
    if (event.action === 'edit') this.editing.set(caja);
    if (event.action === 'view') this.loadDetails(caja.id);
    if (event.action === 'status') this.pendingStatus.set(caja);
  }

  protected confirmChangeStatus(): void {
    const row = this.pendingStatus();
    const empresaId = this.empresaId();
    if (!row || empresaId === null || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.api.cambiarEstado(row.id, empresaId, !row.activa).subscribe({
      next: () => {
        this.saving.set(false);
        this.pendingStatus.set(null);
        this.notice.set(row.activa ? 'Caja inactivada.' : 'Caja activada.');
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.pendingStatus.set(null);
        this.error.set(httpErrorMessage(error, 'No se pudo cambiar el estado de la caja.'));
      },
    });
  }

  protected save(request: CajaRequest): void {
    if (this.saving()) return;
    const empresaId = this.empresaId();
    if (empresaId === null) {
      this.error.set('La sesión no contiene el identificador de la empresa. Vuelve a iniciar sesión.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    const current = this.editing();
    const operation = current
      ? this.api.actualizar(current.id, empresaId, request)
      : this.api.crear(request, empresaId);
    operation.subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(undefined);
        this.notice.set(current ? 'Caja actualizada correctamente.' : 'Caja creada correctamente.');
        this.load(current ? this.pageData().number : 0);
      },
      error: (error: unknown) => { this.saving.set(false); this.error.set(httpErrorMessage(error, 'No se pudo guardar la caja.')); },
    });
  }

  private loadDetails(id: number): void {
    this.loading.set(true);
    this.details.set(null);
    this.api.consultar(id).subscribe({
      next: (caja) => { this.details.set(caja); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(httpErrorMessage(error, 'No se pudo consultar el detalle de la caja.')); this.loading.set(false); },
    });
  }

  private empresaId(): number | null {
    const id = this.authSession.session()?.idUser;
    return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
  }
}
