import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { CashSessionState } from '../models/pos.models';
import { PosSession } from './pos-session';

describe('PosSession', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('stores the active register context only for the browser tab session', () => {
    const state: CashSessionState = {
      companyId: 2,
      warehouseId: 8,
      session: { id: 9, cajaId: 12, codigoCaja: 'CAJA-12', sucursalId: 3, estado: 'ABIERTA', apertura: '', cierre: null, saldoInicial: 0, efectivoEsperado: null, efectivoContado: null, diferencia: null },
    };
    const service = TestBed.inject(PosSession);
    service.set(state);

    expect(service.current()).toEqual(state);
    expect(JSON.parse(sessionStorage.getItem('supermarket-pos.cash-session') || 'null')).toEqual(state);
  });

  it('removes the session context after closing the register', () => {
    const service = TestBed.inject(PosSession);
    service.clear();
    expect(service.current()).toBeNull();
    expect(sessionStorage.getItem('supermarket-pos.cash-session')).toBeNull();
  });
});
