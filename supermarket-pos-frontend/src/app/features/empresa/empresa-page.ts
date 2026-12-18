import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { PageHeader } from '../../shared/ui/page-header/page-header';
import { httpErrorMessage } from '../../shared/ui/http-error-message';
import { AuthSession } from '../../core/services/auth-session';
import { EmpresaApi } from './empresa-api';
import { Empresa, EmpresaRequest } from './empresa.model';
import { EmpresaForm } from './empresa-form';
import { UsuarioApi } from '../../core/services/usuario-api';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PageHeader, EmpresaForm],
  selector: 'app-empresa-page',
  styleUrl: './empresa-page.scss',
  templateUrl: './empresa-page.html',
})
export class EmpresaPage implements OnInit {
  private readonly api = inject(EmpresaApi);
  private readonly session = inject(AuthSession);
  private readonly usuarioApi = inject(UsuarioApi);
  protected readonly idUser = signal<number | null>(this.session.session()?.idUser ?? null);
  protected readonly empresa = signal<Empresa | null>(null);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly notFound = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  ngOnInit(): void {
    if (this.idUser() === null) {
      this.error.set('La sesión no contiene idUser. Cierra sesión e inicia nuevamente.');
      return;
    }
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set('');
    this.api.consultarActual(this.idUser()!).subscribe({
      next: (empresa) => {
        this.empresa.set(empresa);
        this.notFound.set(false);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        if (error instanceof HttpErrorResponse && error.status === 404) {
          this.notFound.set(true);
          this.empresa.set(null);
          return;
        }
        this.error.set(httpErrorMessage(error, 'No se pudieron consultar los datos de la empresa.'));
      },
    });
  }

  protected save(request: EmpresaRequest): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    const creating = this.notFound();
    this.api.guardarActual(request).subscribe({
      next: (empresa) => {
        this.empresa.set(empresa);
        this.notFound.set(false);
        this.usuarioApi.sincronizarActual(this.idUser()!).subscribe({
          next: () => {
            this.saving.set(false);
            this.notice.set(creating
              ? 'Datos de empresa creados y usuario POS sincronizado.'
              : 'Datos de empresa actualizados y usuario POS verificado.');
          },
          error: (error: unknown) => {
            this.saving.set(false);
            this.error.set(httpErrorMessage(error, 'La empresa se guardó, pero no se pudo sincronizar el usuario POS.'));
          },
        });
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.error.set(httpErrorMessage(error, 'No se pudieron guardar los datos de la empresa.'));
      },
    });
  }
}
