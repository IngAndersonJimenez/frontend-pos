import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RegisterPanel } from '../components/register-panel/register-panel';

@Component({
  selector: 'app-cash-control-page',
  imports: [RegisterPanel, RouterLink],
  template: `
    <section class="cash-control" aria-labelledby="cash-control-title">
      <header class="cash-control__header">
        <div>
          <p class="eyebrow">Operaciones · Punto de venta</p>
          <h1 id="cash-control-title">Control de caja</h1>
          <p>Administra la apertura, los movimientos de efectivo y el cierre de la sesión.</p>
        </div>
        <div style="display:flex;gap:.5rem;flex-wrap:wrap;align-items:center">
          <a
            class="back-link"
            href="https://landing.codevisonpos.com/ayuda/apertura-cierre-arqueo-caja"
            target="_blank"
            rel="noopener noreferrer"
          >? Guía de caja</a>
          <a class="back-link" routerLink="/ventas">Volver a ventas</a>
        </div>
      </header>

      <div class="cash-control__content">
        <app-register-panel />
      </div>
    </section>
  `,
  styles: [`
    :host { display:block; }
    .cash-control { --cash-green:#138a50; --cash-ink:#182a23; --cash-muted:#687a72; --cash-line:#dce8e2; color:var(--cash-ink); }
    .cash-control__header { display:flex; align-items:center; justify-content:space-between; gap:1rem; margin-bottom:1rem; padding:1rem 1.25rem; border:1px solid var(--cash-line); border-radius:1rem; background:linear-gradient(110deg,#effaf4 0%,#fff 62%); }
    .eyebrow { margin:0 0 .25rem; color:var(--cash-green); font-size:.68rem; font-weight:800; letter-spacing:.1em; text-transform:uppercase; }
    h1 { margin:0; color:#123e2c; font-size:clamp(1.35rem,2.1vw,1.8rem); letter-spacing:-.035em; }
    .cash-control__header p:last-child { margin:.3rem 0 0; color:var(--cash-muted); font-size:.86rem; }
    .back-link { flex:none; padding:.6rem .85rem; border:1px solid #b9dac8; border-radius:.65rem; color:#086c43; background:#fff; font-size:.8rem; font-weight:700; text-decoration:none; }
    .cash-control__content { max-width:52rem; }
    @media(max-width:600px) { .cash-control__header { align-items:flex-start; flex-direction:column; } }
  `],
})
export class CashControlPage {}
