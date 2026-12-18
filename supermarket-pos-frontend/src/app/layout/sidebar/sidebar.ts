import { Component, EventEmitter, Input, Output, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { navigationSections } from '../../core/navigation/navigation.config';
import { AuthSession } from '../../core/services/auth-session';

@Component({
  imports: [RouterLink, RouterLinkActive],
  selector: 'app-sidebar',
  styleUrl: './sidebar.scss',
  templateUrl: './sidebar.html',
})
export class Sidebar {
  private readonly authSession = inject(AuthSession);

  @Input() collapsed = false;
  @Input() mobileOpen = false;
  @Output() navigate = new EventEmitter<void>();

  protected readonly sections = computed(() =>
    navigationSections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            item.path === '/dashboard' ||
            this.authSession.hasModulePermission(item.path),
        ),
      }))
      .filter((section) => section.items.length > 0),
  );
}
