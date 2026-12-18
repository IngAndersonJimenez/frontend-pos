import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter, Subscription } from 'rxjs';

@Component({
  selector: 'app-module-placeholder',
  templateUrl: './module-placeholder.html',
  styleUrl: './module-placeholder.scss',
})
export class ModulePlaceholder implements OnInit, OnDestroy {
  protected moduleName = 'Módulo';
  protected moduleDescription = '';
  private navigationSubscription?: Subscription;

  constructor(
    private readonly activatedRoute: ActivatedRoute,
    private readonly router: Router,
  ) {}

  ngOnInit(): void {
    this.updateRouteContent();
    this.navigationSubscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.updateRouteContent());
  }

  ngOnDestroy(): void {
    this.navigationSubscription?.unsubscribe();
  }

  private updateRouteContent(): void {
    let route = this.activatedRoute;
    while (route.firstChild) {
      route = route.firstChild;
    }

    this.moduleName = route.snapshot.data['title'] ?? 'Módulo';
    this.moduleDescription =
      route.snapshot.data['description'] ??
      'Este espacio todavía no tiene pantallas ni operaciones conectadas.';
  }
}
