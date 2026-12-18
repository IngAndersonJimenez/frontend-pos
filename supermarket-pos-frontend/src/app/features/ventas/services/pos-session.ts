import { Injectable, signal } from '@angular/core';
import { CashSession, CashSessionState } from '../models/pos.models';

const STORAGE_KEY = 'supermarket-pos.cash-session';

@Injectable({ providedIn: 'root' })
export class PosSession {
  private readonly state = signal<CashSessionState | null>(this.restore());
  readonly current = this.state.asReadonly();

  set(state: CashSessionState): void {
    this.state.set(state);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  clear(): void {
    this.state.set(null);
    sessionStorage.removeItem(STORAGE_KEY);
  }

  isOverdue(session: CashSession | null | undefined = this.state()?.session): boolean {
    if (!session || session.estado !== 'ABIERTA') return false;
    if (session.requiereCierreAnterior === true) return true;
    if (!session.apertura) return false;
    const openedDate = localDateKey(new Date(session.apertura));
    const todayDate = localDateKey(new Date());
    return openedDate !== null && todayDate !== null && openedDate < todayDate;
  }

  private restore(): CashSessionState | null {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as CashSessionState;
      return parsed?.session?.id && parsed.session.estado === 'ABIERTA' ? parsed : null;
    } catch {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
  }
}

function localDateKey(date: Date): string | null {
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
