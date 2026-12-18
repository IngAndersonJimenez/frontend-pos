import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { MarcaApi } from './marca-api';
import { Marca, MarcaRequest } from './marca.model';
import { MarcaForm } from './marca-form';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, SearchInput, DataTable, ConfirmDialog, MarcaForm],
  selector: 'app-marcas-list',
  styleUrl: '../catalog-list.scss',
  templateUrl: './marca-list.html',
})
export class MarcaList implements OnInit {
  private readonly api = inject(MarcaApi);
  protected readonly pageData = signal<PageResult<Marca>>({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly editing = signal<Marca | null | undefined>(undefined);
  protected readonly pendingStatus = signal<Marca | null>(null);
  protected readonly search = signal('');
  protected readonly columns: DataTableColumn[] = [
    { key: 'id', label: 'ID' }, { key: 'descripcion', label: 'Descripción' },
    { key: 'abreviatura', label: 'Abreviatura' }, { key: 'activo', label: 'Estado', kind: 'status' },
  ];
  protected readonly actions: DataTableAction[] = [{ id: 'view', label: 'Ver detalle' }, { id: 'edit', label: 'Editar' }, { id: 'status', label: 'Inactivar / activar' }];
  protected readonly details = signal<Marca | null>(null);
  protected readonly detailLoading = signal(false);

  ngOnInit(): void { this.load(0, 10); }
  protected get visibleRows(): Marca[] {
    const term = this.search().toLocaleLowerCase();
    return this.pageData().content.filter((item) => `${item.descripcion} ${item.abreviatura ?? ''} ${item.id}`.toLocaleLowerCase().includes(term));
  }
  protected load(page = this.pageData().number, size = this.pageData().size): void {
    this.loading.set(true); this.error.set('');
    this.api.listar(page, size).subscribe({
      next: (data) => { this.pageData.set(data); this.loading.set(false); },
      error: (err: unknown) => { this.error.set(httpErrorMessage(err, 'No se pudieron cargar las marcas.')); this.loading.set(false); },
    });
  }
  protected onPageChange(event: { page: number; size: number }): void { this.load(event.page, event.size); }
  protected onSearch(value: string): void { this.search.set(value); }
  protected openCreate(): void { this.notice.set(''); this.editing.set(null); }
  protected onAction(event: { action: string; row: object }): void {
    const marca = event.row as Marca;
    if (event.action === 'view') this.loadDetails(marca.id);
    if (event.action === 'edit') { this.notice.set(''); this.editing.set(marca); }
    if (event.action === 'status') this.pendingStatus.set(marca);
  }
  private loadDetails(id: number): void {
    this.detailLoading.set(true); this.details.set(null);
    this.api.consultar(id).subscribe({ next: (record) => { this.details.set(record); this.detailLoading.set(false); }, error: (err: unknown) => { this.error.set(httpErrorMessage(err, 'No se pudo consultar el detalle de la marca.')); this.detailLoading.set(false); } });
  }
  protected save(request: MarcaRequest): void {
    if (this.saving()) return;
    this.saving.set(true); this.error.set('');
    const current = this.editing();
    const request$ = current ? this.api.actualizar(current.id, request) : this.api.crear(request);
    request$.subscribe({
      next: () => { this.saving.set(false); this.editing.set(undefined); this.notice.set(current ? 'Marca actualizada.' : 'Marca creada.'); this.load(current ? this.pageData().number : 0); },
      error: (err: unknown) => { this.saving.set(false); this.error.set(httpErrorMessage(err, 'No se pudo guardar la marca.')); },
    });
  }
  protected changeStatus(): void {
    const row = this.pendingStatus(); if (!row || this.saving()) return;
    this.saving.set(true);
    this.api.cambiarEstado(row.id, !row.activo).subscribe({
      next: () => { this.saving.set(false); this.pendingStatus.set(null); this.notice.set(row.activo ? 'Marca inactivada.' : 'Marca activada.'); this.load(); },
      error: (err: unknown) => { this.saving.set(false); this.pendingStatus.set(null); this.error.set(httpErrorMessage(err, 'No se pudo cambiar el estado de la marca.')); },
    });
  }
}
