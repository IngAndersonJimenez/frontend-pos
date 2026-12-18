import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthSession } from '../../core/services/auth-session';
import { DataTableAction, DataTableColumn, PageResult } from '../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../shared/ui/data-table/data-table';
import { httpErrorMessage } from '../../shared/ui/http-error-message';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { SearchInput } from '../../shared/ui/search-input/search-input';
import { ClienteApi } from './cliente-api';
import { ClienteForm } from './cliente-form';
import { Cliente, ClienteRequest } from './cliente.model';

interface ClienteTableRow extends Cliente {
  documentoDisplay: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, SearchInput, DataTable, ConfirmDialog, ClienteForm],
  selector: 'app-cliente-list',
  styleUrl: '../catalogos/catalog-list.scss',
  templateUrl: './cliente-list.html',
})
export class ClienteList implements OnInit {
  private readonly api = inject(ClienteApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageData = signal<PageResult<Cliente>>({
    content: [],
    totalElements: 0,
    totalPages: 0,
    number: 0,
    size: 10,
  });
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly editing = signal<Cliente | null | undefined>(undefined);
  protected readonly details = signal<Cliente | null>(null);
  protected readonly pendingStatus = signal<Cliente | null>(null);
  protected readonly search = signal('');
  protected readonly statusFilter = signal<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  protected readonly tableRows = computed<ClienteTableRow[]>(() =>
    this.pageData().content.map((item) => ({
      ...item,
      documentoDisplay: item.numeroDocumento
        ? `${item.tipoDocumento ?? 'DOC'} ${item.numeroDocumento}`
        : '—',
    })),
  );

  protected readonly columns: DataTableColumn[] = [
    { key: 'documentoDisplay', label: 'Documento' },
    { key: 'nombre', label: 'Nombre / Razón social' },
    { key: 'correo', label: 'Correo electrónico' },
    { key: 'telefono', label: 'Teléfono' },
    { key: 'activo', label: 'Estado', kind: 'status' },
  ];

  protected readonly actions: DataTableAction[] = [
    { id: 'view', label: 'Ver detalle' },
    { id: 'edit', label: 'Editar' },
    { id: 'status', label: 'Inactivar / activar' },
  ];

  ngOnInit(): void {
    this.load(0, 10);
  }

  protected currentEmpresaId(): number {
    return this.empresaId() ?? 0;
  }

  protected load(page = this.pageData().number, size = this.pageData().size): void {
    const empresaId = this.empresaId();
    if (empresaId === null) {
      this.error.set('La sesión no contiene el identificador de la empresa. Vuelve a iniciar sesión.');
      return;
    }

    const mode = this.statusFilter();
    const activo = mode === 'ALL' ? null : mode === 'ACTIVE';

    this.loading.set(true);
    this.error.set('');
    this.api
      .listar(empresaId, { q: this.search(), activo, page, size })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.pageData.set(data);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No se pudieron cargar los clientes.'));
          this.loading.set(false);
        },
      });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.load(0, this.pageData().size);
  }

  protected onStatusFilterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value as 'ALL' | 'ACTIVE' | 'INACTIVE';
    this.statusFilter.set(value);
    this.load(0, this.pageData().size);
  }

  protected onPageChange(event: { page: number; size: number }): void {
    this.load(event.page, event.size);
  }

  protected openCreate(): void {
    this.notice.set('');
    this.error.set('');
    this.details.set(null);
    this.editing.set(null);
  }

  protected onAction(event: { action: string; row: object }): void {
    const cliente = event.row as Cliente;
    this.notice.set('');
    if (event.action === 'view') {
      this.loadDetails(cliente.id);
    } else if (event.action === 'edit') {
      this.error.set('');
      this.details.set(null);
      this.editing.set(cliente);
    } else if (event.action === 'status') {
      this.pendingStatus.set(cliente);
    }
  }

  protected save(request: ClienteRequest): void {
    if (this.saving()) {
      return;
    }
    const empresaId = this.empresaId();
    if (empresaId === null) {
      this.error.set('La sesión no contiene el identificador de la empresa. Vuelve a iniciar sesión.');
      return;
    }

    this.saving.set(true);
    this.error.set('');
    const current = this.editing();
    const payload: ClienteRequest = { ...request, empresaId };
    const operation = current ? this.api.actualizar(current.id, payload) : this.api.crear(payload);

    operation.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (saved) => {
        this.saving.set(false);
        this.editing.set(undefined);
        this.notice.set(
          current
            ? `Cliente “${saved.nombre}” actualizado correctamente.`
            : `Cliente “${saved.nombre}” creado correctamente.`,
        );
        this.load(current ? this.pageData().number : 0);
      },
      error: (err: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(err, 'No se pudo guardar el cliente.'));
      },
    });
  }

  protected confirmChangeStatus(): void {
    const row = this.pendingStatus();
    if (!row || this.saving()) {
      return;
    }

    this.saving.set(true);
    this.error.set('');
    this.api
      .cambiarEstado(row.id, !row.activo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (updated) => {
          this.saving.set(false);
          this.pendingStatus.set(null);
          this.notice.set(
            updated.activo
              ? `Cliente “${updated.nombre}” activado.`
              : `Cliente “${updated.nombre}” inactivado.`,
          );
          if (this.details()?.id === updated.id) {
            this.details.set(updated);
          }
          this.load();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.pendingStatus.set(null);
          this.error.set(httpErrorMessage(err, 'No se pudo cambiar el estado del cliente.'));
        },
      });
  }

  private loadDetails(id: number): void {
    this.loading.set(true);
    this.details.set(null);
    this.api
      .consultar(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cliente) => {
          this.details.set(cliente);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No se pudo consultar el detalle del cliente.'));
          this.loading.set(false);
        },
      });
  }

  private empresaId(): number | null {
    const id = this.authSession.session()?.idUser;
    return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
  }
}
