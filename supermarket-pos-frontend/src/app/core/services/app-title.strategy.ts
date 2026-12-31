import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

const BRAND = 'Code Visión POS';

@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const raw = this.buildTitle(snapshot)?.trim();
    if (!raw) {
      this.title.setTitle(BRAND);
      return;
    }
    if (raw.toLowerCase().includes(BRAND.toLowerCase())) {
      this.title.setTitle(raw);
      return;
    }
    this.title.setTitle(`${raw} | ${BRAND}`);
  }
}
