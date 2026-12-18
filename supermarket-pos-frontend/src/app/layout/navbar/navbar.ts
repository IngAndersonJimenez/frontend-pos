import { Component, EventEmitter, OnDestroy, OnInit, Output } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';
import { AuthSession } from '../../core/services/auth-session';
import { PosSession } from '../../features/ventas/services/pos-session';
import { Breadcrumb } from '../breadcrumb/breadcrumb';

@Component({
  imports: [Breadcrumb],
  selector: 'app-header',
  styleUrl: './navbar.scss',
  templateUrl: './navbar.html',
})
export class Navbar implements OnInit, OnDestroy {
  @Output() navigationToggle = new EventEmitter<void>();

  protected pageTitle = 'Dashboard';
  protected pageDescription = 'Vista general del sistema';
  protected readonly authSession: AuthSession;
  private navigationSubscription?: Subscription;

  constructor(
    private readonly activatedRoute: ActivatedRoute,
    private readonly router: Router,
    authSession: AuthSession,
    private readonly posSession: PosSession,
  ) {
    this.authSession = authSession;
  }

  protected async logout(): Promise<void> {
    this.posSession.clear();
    this.authSession.logout();
    await this.router.navigateByUrl('/login');
  }

  ngOnInit(): void {
    this.updatePageContext();
    this.navigationSubscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.updatePageContext());
  }

  ngOnDestroy(): void {
    this.navigationSubscription?.unsubscribe();
  }

  private updatePageContext(): void {
    let route = this.activatedRoute;
    while (route.firstChild) {
      route = route.firstChild;
    }

    this.pageTitle = route.snapshot.data['title'] ?? 'Dashboard';
    this.pageDescription =
      route.snapshot.data['description'] ?? 'Vista general del sistema';
  }
}
