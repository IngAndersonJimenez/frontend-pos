import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  Output,
  inject,
  signal,
} from '@angular/core';

export type CheckoutLayoutMode = 'classic' | 'modern' | 'cockpit';

interface LayoutOption {
  id: CheckoutLayoutMode;
  label: string;
  description: string;
}

@Component({
  selector: 'app-layout-switcher',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="switcher">
      <button
        type="button"
        class="switcher__trigger"
        [attr.aria-expanded]="open()"
        aria-haspopup="menu"
        aria-label="Cambiar vista de la caja registradora"
        (click)="toggle($event)"
      >
        <svg class="switcher__icon" viewBox="0 0 18 18" aria-hidden="true">
          <rect x="2" y="2" width="14" height="3.5" rx="1" />
          <rect x="2" y="7" width="4.5" height="6" rx="1" />
          <rect x="7.5" y="7" width="8.5" height="6" rx="1" />
          <rect x="2" y="14.2" width="14" height="2" rx="1" />
        </svg>
        <span>Vista</span>
        <span class="switcher__caret" aria-hidden="true">▾</span>
      </button>

      @if (open()) {
        <div class="switcher__popover" role="menu" aria-label="Seleccionar vista de la caja">
          <div class="switcher__popover-head">
            <strong>Diseño de la caja</strong>
            <span>Se guarda por usuario en este equipo</span>
          </div>

          <div class="switcher__options">
            @for (option of options; track option.id) {
              <button
                type="button"
                role="menuitemradio"
                class="option-card"
                [class.option-card--active]="mode === option.id"
                [attr.aria-checked]="mode === option.id"
                (click)="select(option.id)"
              >
                <span class="wireframe" [class]="'wireframe wireframe--' + option.id" aria-hidden="true">
                  @if (option.id === 'classic') {
                    <span class="wf-bar wf-bar--green"></span>
                    <span class="wf-row wf-row--classic">
                      <span class="wf-box wf-box--side"></span>
                      <span class="wf-box wf-box--main"></span>
                    </span>
                    <span class="wf-dock"></span>
                  } @else if (option.id === 'modern') {
                    <span class="wf-bar"></span>
                    <span class="wf-scan"></span>
                    <span class="wf-box wf-box--full"></span>
                    <span class="wf-dock wf-dock--modern"></span>
                  } @else {
                    <span class="wf-bar wf-bar--dark"></span>
                    <span class="wf-row wf-row--cockpit">
                      <span class="wf-col">
                        <span class="wf-scan wf-scan--thin"></span>
                        <span class="wf-box wf-box--grow"></span>
                      </span>
                      <span class="wf-side-pay">
                        <span class="wf-total"></span>
                        <span class="wf-btn"></span>
                      </span>
                    </span>
                  }
                </span>

                <span class="option-card__copy">
                  <span class="option-card__title">
                    <strong>{{ option.label }}</strong>
                    @if (mode === option.id) {
                      <span class="option-card__badge">Activa</span>
                    }
                  </span>
                  <small>{{ option.description }}</small>
                </span>
              </button>
            }
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: inline-block; position: relative; }
    .switcher { position: relative; }
    .switcher__trigger {
      display: inline-flex; align-items: center; gap: .38rem; min-height: 2.2rem; padding: .35rem .7rem;
      border: 1px solid #cbd5e1; border-radius: .55rem; background: #fff; color: #17324d;
      font-size: .75rem; font-weight: 700; cursor: pointer; white-space: nowrap;
    }
    .switcher__trigger:hover { background: #f1f5f9; }
    .switcher__icon { width: 1rem; height: 1rem; fill: currentColor; opacity: .85; }
    .switcher__caret { font-size: .7rem; opacity: .7; }
    .switcher__popover {
      position: absolute; z-index: 40; top: calc(100% + .45rem); right: 0; width: 20.5rem; max-width: calc(100vw - 2rem);
      padding: .75rem; border: 1px solid #cbd5e1; border-radius: .85rem; background: #fff;
      box-shadow: 0 18px 40px rgb(15 23 42 / 18%); color: #172b4d;
    }
    .switcher__popover-head { display: grid; gap: .1rem; padding: 0 .2rem .55rem; border-bottom: 1px solid #e2e8f0; margin-bottom: .55rem; }
    .switcher__popover-head strong { font-size: .82rem; color: #17324d; }
    .switcher__popover-head span { font-size: .68rem; color: #64748b; }
    .switcher__options { display: grid; gap: .45rem; }
    .option-card {
      display: grid; grid-template-columns: 4.5rem minmax(0, 1fr); align-items: center; gap: .65rem; width: 100%;
      padding: .5rem; border: 1.5px solid #e2e8f0; border-radius: .7rem; background: #f8fafc; text-align: left; cursor: pointer;
      transition: border-color 120ms ease, background-color 120ms ease;
    }
    .option-card:hover { border-color: #99d5cc; background: #f0fdfa; }
    .option-card--active { border-color: #0f766e; background: #e6f4f2; }
    .option-card__copy { display: grid; gap: .15rem; min-width: 0; }
    .option-card__title { display: flex; align-items: center; justify-content: space-between; gap: .4rem; }
    .option-card__title strong { font-size: .8rem; color: #17324d; }
    .option-card__badge { padding: .1rem .4rem; border-radius: 99px; background: #0f766e; color: #fff; font-size: .62rem; font-weight: 800; }
    .option-card small { color: #64748b; font-size: .68rem; line-height: 1.3; }
    .wireframe {
      display: flex; flex-direction: column; gap: 3px; width: 4.5rem; height: 3.1rem; padding: 3px;
      border: 1px solid #cbd5e1; border-radius: .45rem; background: #f1f5f9;
    }
    .wf-bar { height: 6px; border-radius: 2px; background: #cbd5e1; }
    .wf-bar--green { background: #087f5b; }
    .wf-bar--dark { background: #0c3b2e; }
    .wf-scan { height: 6px; border-radius: 2px; background: #fff; border: 1px solid #0f766e; }
    .wf-scan--thin { height: 5px; }
    .wf-row { flex: 1; display: grid; gap: 3px; min-height: 0; }
    .wf-row--classic { grid-template-columns: 1fr 2.4fr; }
    .wf-row--cockpit { grid-template-columns: 2.1fr 1fr; }
    .wf-col { display: flex; flex-direction: column; gap: 3px; min-height: 0; }
    .wf-box { border-radius: 2px; background: #fff; border: 1px solid #cbd5e1; }
    .wf-box--full, .wf-box--grow { flex: 1; }
    .wf-dock { height: 6px; border-radius: 2px; background: #fff; border: 1px solid #94a3b8; }
    .wf-dock--modern { border-color: #0f766e; }
    .wf-side-pay { display: flex; flex-direction: column; gap: 3px; }
    .wf-total { flex: 1; border-radius: 2px; background: #0c3b2e; }
    .wf-btn { height: 8px; border-radius: 2px; background: #138a50; }
  `],
})
export class LayoutSwitcher {
  private readonly host = inject(ElementRef<HTMLElement>);
  @Input() mode: CheckoutLayoutMode = 'classic';
  @Output() readonly modeChange = new EventEmitter<CheckoutLayoutMode>();

  protected readonly open = signal(false);

  protected readonly options: LayoutOption[] = [
    {
      id: 'classic',
      label: 'Clásico',
      description: 'Barra verde y 2 columnas (similar al sistema anterior).',
    },
    {
      id: 'modern',
      label: 'Moderno',
      description: 'Ancho completo y barra inferior en 3 bloques.',
    },
    {
      id: 'cockpit',
      label: 'Eficiencia',
      description: 'Panel derecho fijo con total grande y cobro rápido.',
    },
  ];

  protected toggle(event: MouseEvent): void {
    event.stopPropagation();
    this.open.update((current) => !current);
  }

  protected select(mode: CheckoutLayoutMode): void {
    this.open.set(false);
    if (mode !== this.mode) {
      this.modeChange.emit(mode);
    }
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    if (this.open()) {
      this.open.set(false);
    }
  }
}
