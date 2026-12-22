import { ChangeDetectionStrategy, Component, DestroyRef, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { FormActions } from '../../../shared/ui/form-actions/form-actions';
import { CategoriaApi } from './categoria-api';
import { Categoria, CategoriaRequest } from './categoria.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormActions],
  selector: 'app-categoria-form',
  styleUrl: './categoria-form.scss',
  templateUrl: './categoria-form.html',
})
export class CategoriaForm {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(CategoriaApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly searchTerms$ = new Subject<string>();

  private recordActivo = true;
  private readonly editingId = signal<number | null>(null);
  private readonly catalog = signal<Categoria[]>([]);
  private readonly remoteResults = signal<Categoria[] | null>(null);

  protected readonly parentQuery = signal('');
  protected readonly dropdownOpen = signal(false);
  protected readonly searchingParent = signal(false);
  protected readonly invalidParentText = signal(false);

  @Input() set categorias(value: Categoria[]) {
    this.catalog.set(value ?? []);
    const selectedId = this.form.controls.categoriaPadreId.value;
    if (selectedId != null && !this.parentQuery()) {
      const match = (value ?? []).find((c) => c.id === selectedId);
      if (match) {
        this.parentQuery.set(match.descripcion);
      }
    }
  }

  @Input() set record(value: Categoria | null) {
    this.recordActivo = value?.activo ?? true;
    this.editingId.set(value?.id ?? null);
    this.invalidParentText.set(false);
    this.dropdownOpen.set(false);
    this.remoteResults.set(null);
    this.form.reset({
      categoriaPadreId: value?.categoriaPadreId ?? null,
      descripcion: value?.descripcion ?? '',
    });
    if (value?.categoriaPadreId != null) {
      const match = this.catalog().find((c) => c.id === value.categoriaPadreId);
      this.parentQuery.set(match ? match.descripcion : '');
    } else {
      this.parentQuery.set('');
    }
  }

  @Input() processing = false;
  @Output() saved = new EventEmitter<CategoriaRequest>();
  @Output() cancelled = new EventEmitter<void>();

  protected readonly form = this.fb.group({
    categoriaPadreId: this.fb.control<number | null>(null),
    descripcion: this.fb.nonNullable.control('', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)]),
  });

  private readonly excludedIds = computed(() => {
    const currentId = this.editingId();
    const blocked = new Set<number>();
    if (currentId == null) return blocked;
    blocked.add(currentId);
    const all = this.catalog();
    let added = true;
    while (added) {
      added = false;
      for (const cat of all) {
        if (cat.categoriaPadreId != null && blocked.has(cat.categoriaPadreId) && !blocked.has(cat.id)) {
          blocked.add(cat.id);
          added = true;
        }
      }
    }
    return blocked;
  });

  protected readonly filteredParents = computed(() => {
    const query = this.parentQuery().trim().toLocaleLowerCase();
    const blocked = this.excludedIds();
    const source = this.remoteResults() ?? this.catalog();
    return source
      .filter((c) => c.activo && !blocked.has(c.id))
      .filter((c) => !query || c.descripcion.toLocaleLowerCase().includes(query))
      .slice(0, 20);
  });

  constructor() {
    this.searchTerms$
      .pipe(
        debounceTime(200),
        distinctUntilChanged(),
        switchMap((term) => {
          if (!term) {
            this.searchingParent.set(false);
            this.remoteResults.set(null);
            return of(null);
          }
          this.searchingParent.set(true);
          return this.api.listar(0, 20, term).pipe(
            catchError(() => of(null)),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((page) => {
        this.searchingParent.set(false);
        if (page) {
          this.remoteResults.set(page.content);
        }
      });
  }

  protected onParentFocus(): void {
    this.dropdownOpen.set(true);
  }

  protected onParentBlur(): void {
    this.dropdownOpen.set(false);
  }

  protected onParentInput(value: string): void {
    this.parentQuery.set(value);
    this.dropdownOpen.set(true);
    this.form.controls.categoriaPadreId.setValue(null);
    this.invalidParentText.set(false);
    this.searchTerms$.next(value.trim());
  }

  protected selectParent(cat: Categoria, event: MouseEvent): void {
    event.preventDefault();
    this.form.controls.categoriaPadreId.setValue(cat.id);
    this.parentQuery.set(cat.descripcion);
    this.invalidParentText.set(false);
    this.dropdownOpen.set(false);
  }

  protected clearParent(): void {
    this.form.controls.categoriaPadreId.setValue(null);
    this.parentQuery.set('');
    this.remoteResults.set(null);
    this.invalidParentText.set(false);
    this.dropdownOpen.set(false);
  }

  protected parentPath(cat: Categoria): string {
    if (cat.categoriaPadreId == null) return 'Categoría principal';
    const parent = this.catalog().find((item) => item.id === cat.categoriaPadreId);
    return parent ? `Subcategoría de ${parent.descripcion}` : 'Subcategoría';
  }

  protected submit(): void {
    this.form.markAllAsTouched();
    if (this.parentQuery().trim() && this.form.controls.categoriaPadreId.value === null) {
      this.invalidParentText.set(true);
      return;
    }
    if (this.form.invalid || this.processing) return;
    const value = this.form.getRawValue();
    this.saved.emit({
      categoriaPadreId: value.categoriaPadreId,
      descripcion: value.descripcion.trim(),
      activo: this.recordActivo,
    });
  }
}
