import { Injectable, signal } from '@angular/core';
import { CartLine } from '../models/pos.models';

export interface HeldSale {
  id: string;
  label: string;
  createdAt: string;
  lines: CartLine[];
  unitCount: number;
  estimatedTotal: number;
}

const STORAGE_KEY = 'supermarket-pos.held-sales';

@Injectable({ providedIn: 'root' })
export class HeldSalesStore {
  private readonly itemsState = signal<HeldSale[]>(this.restore());
  readonly items = this.itemsState.asReadonly();

  hold(lines: CartLine[], estimatedTotal: number, customLabel?: string): HeldSale {
    const unitCount = lines.reduce((sum, l) => sum + l.quantity, 0);
    const id = `hold-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const now = new Date();
    const timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const entry: HeldSale = {
      id,
      label: customLabel?.trim() || `Venta en espera · ${timeLabel}`,
      createdAt: now.toISOString(),
      lines: lines.map((line) => ({ ...line })),
      unitCount,
      estimatedTotal,
    };
    const next = [entry, ...this.itemsState()].slice(0, 10);
    this.itemsState.set(next);
    this.persist(next);
    return entry;
  }

  take(id: string): HeldSale | null {
    const found = this.itemsState().find((item) => item.id === id) ?? null;
    if (!found) return null;
    const next = this.itemsState().filter((item) => item.id !== id);
    this.itemsState.set(next);
    this.persist(next);
    return found;
  }

  remove(id: string): void {
    const next = this.itemsState().filter((item) => item.id !== id);
    this.itemsState.set(next);
    this.persist(next);
  }

  clear(): void {
    this.itemsState.set([]);
    if (typeof window !== 'undefined') {
      try {
        sessionStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }

  private persist(items: HeldSale[]): void {
    if (typeof window === 'undefined') return;
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore storage quota errors
    }
  }

  private restore(): HeldSale[] {
    if (typeof window === 'undefined') return [];
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as HeldSale[]) : [];
    } catch {
      return [];
    }
  }
}
