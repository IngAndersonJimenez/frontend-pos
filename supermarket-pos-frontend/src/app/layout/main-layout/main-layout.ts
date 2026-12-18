import { Component, HostListener } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Navbar } from '../navbar/navbar';
import { Sidebar } from '../sidebar/sidebar';

@Component({
  imports: [Navbar, RouterOutlet, Sidebar],
  selector: 'app-main-layout',
  styleUrl: './main-layout.scss',
  templateUrl: './main-layout.html',
})
export class MainLayout {
  protected sidebarCollapsed = false;
  protected mobileSidebarOpen = false;

  protected toggleNavigation(): void {
    if (window.matchMedia('(max-width: 760px)').matches) {
      this.mobileSidebarOpen = !this.mobileSidebarOpen;
      return;
    }

    this.sidebarCollapsed = !this.sidebarCollapsed;
  }

  protected closeMobileNavigation(): void {
    this.mobileSidebarOpen = false;
  }

  @HostListener('document:keydown.escape')
  protected closeOnEscape(): void {
    this.closeMobileNavigation();
  }
}
