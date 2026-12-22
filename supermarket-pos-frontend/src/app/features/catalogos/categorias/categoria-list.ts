import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, of } from 'rxjs';
import { DataTableAction, DataTableColumn, PageResult } from '../../../shared/ui/admin-ui.models';
import { ConfirmDialog } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { DataTable } from '../../../shared/ui/data-table/data-table';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { PageHeader } from '../../../shared/ui/page-header/page-header';
import { SearchInput } from '../../../shared/ui/search-input/search-input';
import { CategoriaApi } from './categoria-api';
import { CategoriaForm } from './categoria-form';
import { Categoria, CategoriaRequest } from './categoria.model';

interface CategoriaRow extends Categoria {
  categoriaPadreNombre: string;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, SearchInput, DataTable, ConfirmDialog, CategoriaForm],
  selector: 'app-categorias-list',
  styleUrl: '../catalog-list.scss',
  templateUrl: './categoria-list.html',
})
export class CategoriaList implements OnInit {
  private readonly api = inject(CategoriaApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly pageData = signal<PageResult<Categoria>>({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 10 });
  protected readonly allCategories = signal<Categoria[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly editing = signal<Categoria | null | undefined>(undefined);
  protected readonly pendingStatus = signal<Categoria | null>(null);
  protected readonly search = signal('');
  protected readonly details = signal<Categoria | null>(null);
  protected readonly detailLoading = signal(false);

  protected readonly columns: DataTableColumn[] = [
    { key: 'id', label: 'ID' },
    { key: 'descripcion', label: 'Descripción' },
    { key: 'categoriaPadreNombre', label: 'Categoría padre' },
    { key: 'activo', label: 'Estado', kind: 'status' },
  ];
  protected readonly actions: DataTableAction[] = [
    { id: 'view', label: 'Ver detalle' },
    { id: 'edit', label: 'Editar' },
    { id: 'status', label: 'Inactivar / activar' },
  ];

  protected readonly visibleRows = computed<CategoriaRow[]>(() => {
    const byId = new Map(this.allCategories().map((c) => [c.id, c.descripcion]));
    for (const c of this.pageData().content) {
      byId.set(c.id, c.descripcion);
    }
    return this.pageData().content.map((item) => ({
      ...item,
      categoriaPadreNombre: item.categoriaPadreId == null ? '— (Principal)' : (byId.get(item.categoriaPadreId) ?? `#${item.categoriaPadreId}`),
    }));
  });

  ngOnInit(): void {
    this.loadAllCategories();
    this.load(0, 10);
  }

  protected load(page = this.pageData().number, size = this.pageData().size): void {
    this.loading.set(true);
    this.error.set('');
    this.api
      .listar(page, size, this.search())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (data) => {
          this.pageData.set(data);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No se pudieron cargar las categorías.'));
          this.loading.set(false);
        },
      });
  }

  protected onSearch(value: string): void {
    this.search.set(value);
    this.load(0, this.pageData().size);
  }

  protected onPageChange(event: { page: number; size: number }): void {
    this.load(event.page, event.size);
  }

  protected openCreate(): void {
    this.notice.set('');
    this.details.set(null);
    this.editing.set(null);
  }

  protected onAction(event: { action: string; row: object }): void {
    const row = event.row as Categoria;
    if (event.action === 'view') this.loadDetails(row.id);
    if (event.action === 'edit') {
      this.notice.set('');
      this.details.set(null);
      this.editing.set(row);
    }
    if (event.action === 'status') this.pendingStatus.set(row);
  }

  protected parentName(parentId: number | null): string {
    if (parentId == null) return 'Sin categoría padre (categoría principal)';
    const match = this.allCategories().find((c) => c.id === parentId) ?? this.pageData().content.find((c) => c.id === parentId);
    return match ? match.descripcion : `#${parentId}`;
  }

  private loadDetails(id: number): void {
    this.detailLoading.set(true);
    this.details.set(null);
    this.api
      .consultar(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (record) => {
          this.details.set(record);
          this.detailLoading.set(false);
        },
        error: (err: unknown) => {
          this.error.set(httpErrorMessage(err, 'No se pudo consultar el detalle de la categoría.'));
          this.detailLoading.set(false);
        },
      });
  }

  protected save(request: CategoriaRequest): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    const current = this.editing();
    (current ? this.api.actualizar(current.id, request) : this.api.crear(request))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.editing.set(undefined);
          this.notice.set(current ? 'Categoría actualizada.' : 'Categoría creada.');
          this.loadAllCategories();
          this.load(current ? this.pageData().number : 0);
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.error.set(httpErrorMessage(err, 'No se pudo guardar la categoría.'));
        },
      });
  }

  protected changeStatus(): void {
    const row = this.pendingStatus();
    if (!row || this.saving()) return;
    this.saving.set(true);
    this.api
      .cambiarEstado(row.id, !row.activo)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.pendingStatus.set(null);
          this.notice.set(row.activo ? 'Categoría inactivada.' : 'Categoría activada.');
          this.loadAllCategories();
          this.load();
        },
        error: (err: unknown) => {
          this.saving.set(false);
          this.pendingStatus.set(null);
          this.error.set(httpErrorMessage(err, 'No se pudo cambiar el estado de la categoría.'));
        },
      });
  }

  private loadAllCategories(): void {
    this.api
      .listar(0, 200)
      .pipe(
        catchError(() => of({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 200 })),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => this.allCategories.set(page.content));
  }
}
