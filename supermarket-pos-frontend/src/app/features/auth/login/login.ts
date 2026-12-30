import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthApi } from '../../../core/services/auth-api';
import { AuthSession } from '../../../core/services/auth-session';
import { UsuarioApi } from '../../../core/services/usuario-api';
import { environment } from '../../../../environments/environment';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  selector: 'app-login',
  styleUrl: './login.scss',
  templateUrl: './login.html',
})
export class Login {
  private readonly formBuilder = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly authApi = inject(AuthApi);
  private readonly authSession = inject(AuthSession);
  private readonly usuarioApi = inject(UsuarioApi);

  protected readonly passwordVisible = signal(false);
  protected readonly isLoading = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly forgotPasswordUrl = `${environment.landingUrl}/reset-password`;
  protected readonly loginForm = this.formBuilder.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected async submit(): Promise<void> {
    this.loginForm.markAllAsTouched();

    if (this.loginForm.invalid || this.isLoading()) {
      return;
    }

    this.errorMessage.set('');
    this.isLoading.set(true);

    const { email, password } = this.loginForm.getRawValue();
    try {
      await firstValueFrom(this.authApi.login(email.trim(), password));
    } catch {
      this.loginForm.controls.password.reset();
      this.errorMessage.set(
        'No fue posible iniciar sesión. Verifica tus datos o inténtalo de nuevo más tarde.',
      );
      this.isLoading.set(false);
      return;
    }

    try {
      const idEmpresa = this.authSession.session()?.idUser;
      if (idEmpresa === null || idEmpresa === undefined) {
        throw new Error('La respuesta de autenticación no contiene idUser.');
      }
      await firstValueFrom(this.usuarioApi.sincronizarActual(idEmpresa));
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.loginForm.reset();
        await this.router.navigateByUrl('/empresa');
        this.isLoading.set(false);
        return;
      }
      this.authSession.logout();
      this.loginForm.controls.password.reset();
      this.errorMessage.set('Se autenticó la cuenta, pero no se pudo sincronizar el usuario del sistema POS.');
      this.isLoading.set(false);
      return;
    } finally {
      this.isLoading.set(false);
    }

    this.loginForm.reset();
    await this.router.navigateByUrl('/dashboard');
  }

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }
}
