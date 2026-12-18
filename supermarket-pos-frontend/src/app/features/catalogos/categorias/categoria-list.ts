import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { CategoriaApi } from './categoria-api';
import { Categoria, CategoriaRequest } from './categoria.model';
import { CategoriaForm } from './categoria-form';

@Component({ changeDetection: ChangeDetectionStrategy.OnPush, imports: [PageHeader, SearchInput, DataTable, ConfirmDialog, CategoriaForm], selector: 'app-categorias-list', styleUrl: '../catalog-list.scss', templateUrl: './categoria-list.html' })
export class CategoriaList implements OnInit {
  private readonly api = inject(CategoriaApi);
  protected readonly pageData = signal<PageResult<Categoria>>({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });
  protected readonly loading = signal(false); protected readonly saving = signal(false); protected readonly error = signal(''); protected readonly notice = signal('');
  protected readonly editing = signal<Categoria | null | undefined>(undefined); protected readonly pendingStatus = signal<Categoria | null>(null); protected readonly search = signal('');
  protected readonly columns: DataTableColumn[] = [{ key: 'id', label: 'ID' }, { key: 'descripcion', label: 'Descripción' }, { key: 'categoriaPadreId', label: 'Categoría padre' }, { key: 'activo', label: 'Estado', kind: 'status' }];
  protected readonly actions: DataTableAction[] = [{ id: 'view', label: 'Ver detalle' }, { id: 'edit', label: 'Editar' }, { id: 'status', label: 'Inactivar / activar' }];
  protected readonly details = signal<Categoria | null>(null); protected readonly detailLoading = signal(false);
  ngOnInit(): void { this.load(0, 10); }
  protected get visibleRows(): Categoria[] { const term = this.search().toLocaleLowerCase(); return this.pageData().content.filter((item) => `${item.descripcion} ${item.categoriaPadreId ?? ''} ${item.id}`.toLocaleLowerCase().includes(term)); }
  protected load(page = this.pageData().number, size = this.pageData().size): void {
    this.loading.set(true); this.error.set('');
    this.api.listar(page, size).subscribe({ next: (data) => { this.pageData.set(data); this.loading.set(false); }, error: (err: unknown) => { this.error.set(httpErrorMessage(err, 'No se pudieron cargar las categorías.')); this.loading.set(false); } });
  }
  protected onPageChange(event: { page: number; size: number }): void { this.load(event.page, event.size); }
  protected openCreate(): void { this.notice.set(''); this.editing.set(null); }
  protected onAction(event: { action: string; row: object }): void { const row = event.row as Categoria; if (event.action === 'view') this.loadDetails(row.id); if (event.action === 'edit') { this.notice.set(''); this.editing.set(row); } if (event.action === 'status') this.pendingStatus.set(row); }
  private loadDetails(id: number): void { this.detailLoading.set(true); this.details.set(null); this.api.consultar(id).subscribe({ next: (record) => { this.details.set(record); this.detailLoading.set(false); }, error: (err: unknown) => { this.error.set(httpErrorMessage(err, 'No se pudo consultar el detalle de la categoría.')); this.detailLoading.set(false); } }); }
  protected save(request: CategoriaRequest): void {
    if (this.saving()) return; this.saving.set(true); this.error.set(''); const current = this.editing();
    (current ? this.api.actualizar(current.id, request) : this.api.crear(request)).subscribe({
      next: () => { this.saving.set(false); this.editing.set(undefined); this.notice.set(current ? 'Categoría actualizada.' : 'Categoría creada.'); this.load(current ? this.pageData().number : 0); },
      error: (err: unknown) => { this.saving.set(false); this.error.set(httpErrorMessage(err, 'No se pudo guardar la categoría.')); },
    });
  }
  protected changeStatus(): void {
    const row = this.pendingStatus(); if (!row || this.saving()) return; this.saving.set(true);
    this.api.cambiarEstado(row.id, !row.activo).subscribe({
      next: () => { this.saving.set(false); this.pendingStatus.set(null); this.notice.set(row.activo ? 'Categoría inactivada.' : 'Categoría activada.'); this.load(); },
      error: (err: unknown) => { this.saving.set(false); this.pendingStatus.set(null); this.error.set(httpErrorMessage(err, 'No se pudo cambiar el estado de la categoría.')); },
    });
  }
}
