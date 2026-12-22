import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../environments/environment';
import { CategoriaForm } from './categoria-form';
import { CategoriaRequest } from './categoria.model';

describe('CategoriaForm', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [CategoriaForm],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('filters parent categories as the user types, queries the API, and emits selected categoriaPadreId', () => {
    const fixture = TestBed.createComponent(CategoriaForm);
    fixture.componentInstance.categorias = [
      { id: 1, descripcion: 'Leche', categoriaPadreId: null, activo: true },
      { id: 2, descripcion: 'Deslactosada', categoriaPadreId: 1, activo: true },
      { id: 3, descripcion: 'Granos', categoriaPadreId: null, activo: true },
    ];
    fixture.detectChanges();

    const emitted: CategoriaRequest[] = [];
    fixture.componentInstance.saved.subscribe((req) => emitted.push(req));

    const el = fixture.nativeElement as HTMLElement;
    const descInput = el.querySelector('input[formControlName="descripcion"]') as HTMLInputElement;
    descInput.value = 'Entera';
    descInput.dispatchEvent(new Event('input'));

    const parentInput = el.querySelector('#categoria-padre-search') as HTMLInputElement;
    parentInput.dispatchEvent(new Event('focus'));
    parentInput.value = 'Lec';
    parentInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    vi.advanceTimersByTime(250);
    const searchReq = http.expectOne(
      (r) => r.url === `${environment.apiUrl}/v1/categorias` && r.params.get('q') === 'Lec',
    );
    searchReq.flush({
      content: [{ id: 1, descripcion: 'Leche', categoriaPadreId: null, activo: true }],
      totalElements: 1,
      totalPages: 1,
      number: 0,
      size: 20,
    });
    fixture.detectChanges();

    const options = el.querySelectorAll('.parent-picker__option');
    expect(options.length).toBe(1);
    expect(options[0].textContent).toContain('Leche');

    options[0].dispatchEvent(new MouseEvent('mousedown', { cancelable: true }));
    fixture.detectChanges();

    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(emitted).toEqual([{ descripcion: 'Entera', categoriaPadreId: 1, activo: true }]);
  });

  it('prevents submitting typed parent text without selecting an option and excludes self/descendants on edit', () => {
    const fixture = TestBed.createComponent(CategoriaForm);
    fixture.componentInstance.categorias = [
      { id: 1, descripcion: 'Leche', categoriaPadreId: null, activo: true },
      { id: 2, descripcion: 'Deslactosada', categoriaPadreId: 1, activo: true },
      { id: 3, descripcion: 'Granos', categoriaPadreId: null, activo: true },
    ];
    fixture.componentInstance.record = { id: 1, descripcion: 'Leche', categoriaPadreId: null, activo: true };
    fixture.detectChanges();

    const emitted: CategoriaRequest[] = [];
    fixture.componentInstance.saved.subscribe((req) => emitted.push(req));

    const el = fixture.nativeElement as HTMLElement;
    const parentInput = el.querySelector('#categoria-padre-search') as HTMLInputElement;
    parentInput.dispatchEvent(new Event('focus'));
    fixture.detectChanges();

    // Self (Leche, id=1) and descendant (Deslactosada, id=2) must NOT appear as parent choices
    const optionTexts = Array.from(el.querySelectorAll('.parent-picker__option strong')).map((n) => n.textContent?.trim());
    expect(optionTexts).toEqual(['Granos']);

    // Typing arbitrary text without clicking an option blocks submit
    parentInput.value = 'Inexistente';
    parentInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    vi.advanceTimersByTime(250);
    http
      .expectOne((r) => r.url === `${environment.apiUrl}/v1/categorias` && r.params.get('q') === 'Inexistente')
      .flush({ content: [], totalElements: 0, totalPages: 0, number: 0, size: 20 });

    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(emitted).toHaveLength(0);
    expect(el.querySelector('.field-error')?.textContent).toContain('Selecciona una categoría de la lista');
  });
});
