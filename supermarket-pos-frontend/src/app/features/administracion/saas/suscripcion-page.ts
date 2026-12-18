import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { AuthSession } from '../../../core/services/auth-session';
import { httpErrorMessage } from '../../../shared/ui/http-error-message';
import { SaasApi } from './saas-api';
import { PaymentPlanUserInfo } from './saas.model';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CurrencyPipe, DatePipe, RouterLink],
  selector: 'app-suscripcion-page',
  styleUrl: './saas-pages.scss',
  templateUrl: './suscripcion-page.html',
})
export class SuscripcionPage implements OnInit {
  private readonly api = inject(SaasApi);
  private readonly authSession = inject(AuthSession);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly subscriptions = signal<PaymentPlanUserInfo[]>([]);
  protected readonly loading = signal(false);
  protected readonly checking = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  protected readonly session = this.authSession.session;
  protected readonly modules = computed(() => this.session()?.getModuleDTO ?? []);

  protected readonly activeSubscription = computed<PaymentPlanUserInfo | null>(() => {
    const list = this.subscriptions();
    return list.find((s) => s.active) ?? list[0] ?? null;
  });

  protected readonly daysRemaining = computed<number | null>(() => {
    const end = this.activeSubscription()?.endDate;
    if (!end) return null;
    const endTime = new Date(end).getTime();
    if (Number.isNaN(endTime)) return null;
    return Math.ceil((endTime - Date.now()) / 86_400_000);
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    const idUser = this.session()?.idUser;
    if (!idUser || !Number.isInteger(idUser) || idUser <= 0) {
      this.error.set('La sesión no contiene el identificador de suscripción del titular.');
      return;
    }

    this.loading.set(true);
    this.error.set('');
    this.api
      .getSubscriptionByUser(idUser)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (rows) => {
          this.subscriptions.set(rows);
          this.loading.set(false);
        },
        error: (err: unknown) => {
          this.loading.set(false);
          this.error.set(err instanceof Error ? err.message : httpErrorMessage(err, 'No fue posible consultar el estado del plan.'));
        },
      });
  }

  protected verifyExpiration(): void {
    const current = this.activeSubscription();
    if (!current || this.checking()) return;
    this.checking.set(true);
    this.error.set('');
    this.notice.set('');

    this.api
      .checkSubscriptionExpiration(current.idPagoPlanUser)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.checking.set(false);
          this.notice.set(
            res.expired
              ? `Suscripción vencida: ${res.message}`
              : `Suscripción vigente: ${res.message}`,
          );
          this.load();
        },
        error: (err: unknown) => {
          this.checking.set(false);
          this.error.set(err instanceof Error ? err.message : httpErrorMessage(err, 'No fue posible verificar la vigencia.'));
        },
      });
  }
}
