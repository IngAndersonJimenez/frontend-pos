import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { AuthSession } from '../../../core/services/auth-session';
import { SucursalApi } from './sucursal-api';
import { Sucursal, SucursalRequest } from './sucursal.model';
import { SucursalForm } from './sucursal-form';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, SearchInput, DataTable, ConfirmDialog, SucursalForm],
  selector: 'app-sucursal-list',
  styleUrl: '../../catalogos/catalog-list.scss',
  templateUrl: './sucursal-list.html',
})
export class SucursalList implements OnInit {
  private readonly api = inject(SucursalApi);
  private readonly authSession = inject(AuthSession);
  protected readonly pageData = signal<PageResult<Sucursal>>({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly editing = signal<Sucursal | null | undefined>(undefined);
  protected readonly details = signal<Sucursal | null>(null);
  protected readonly pendingStatus = signal<Sucursal | null>(null);
  protected readonly search = signal('');
  protected readonly columns: DataTableColumn[] = [
    { key: 'id', label: 'ID' },
    { key: 'codigo', label: 'Código' },
    { key: 'nombre', label: 'Nombre' },
    { key: 'ciudad', label: 'Ciudad' },
    { key: 'telefono', label: 'Teléfono' },
    { key: 'activo', label: 'Estado', kind: 'status' },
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
      error: (error: unknown) => { this.error.set(httpErrorMessage(error, 'No se pudieron cargar las sucursales.')); this.loading.set(false); },
    });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.load(0, this.pageData().size);
  }

  protected onPageChange(event: { page: number; size: number }): void { this.load(event.page, event.size); }
  protected openCreate(): void { this.notice.set(''); this.details.set(null); this.editing.set(null); }

  protected onAction(event: { action: string; row: object }): void {
    const sucursal = event.row as Sucursal;
    this.notice.set('');
    if (event.action === 'edit') this.editing.set(sucursal);
    if (event.action === 'view') this.loadDetails(sucursal.id);
    if (event.action === 'status') this.pendingStatus.set(sucursal);
  }

  protected confirmChangeStatus(): void {
    const row = this.pendingStatus();
    const empresaId = this.empresaId();
    if (!row || empresaId === null || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.api.cambiarEstado(row.id, empresaId, !row.activo).subscribe({
      next: () => {
        this.saving.set(false);
        this.pendingStatus.set(null);
        this.notice.set(row.activo ? 'Sucursal inactivada.' : 'Sucursal activada.');
        this.load();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.pendingStatus.set(null);
        this.error.set(httpErrorMessage(error, 'No se pudo cambiar el estado de la sucursal.'));
      },
    });
  }

  protected save(request: SucursalRequest): void {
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
        this.notice.set(current ? 'Sucursal actualizada correctamente.' : 'Sucursal creada correctamente.');
        this.load(current ? this.pageData().number : 0);
      },
      error: (error: unknown) => { this.saving.set(false); this.error.set(httpErrorMessage(error, 'No se pudo guardar la sucursal.')); },
    });
  }

  private loadDetails(id: number): void {
    const empresaId = this.empresaId();
    if (empresaId === null) {
      this.error.set('La sesión no contiene el identificador de la empresa. Vuelve a iniciar sesión.');
      return;
    }
    this.loading.set(true);
    this.details.set(null);
    this.api.consultar(id, empresaId).subscribe({
      next: (sucursal) => { this.details.set(sucursal); this.loading.set(false); },
      error: (error: unknown) => { this.error.set(httpErrorMessage(error, 'No se pudo consultar el detalle de la sucursal.')); this.loading.set(false); },
    });
  }

  private empresaId(): number | null {
    const id = this.authSession.session()?.idUser;
    return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
  }
}
