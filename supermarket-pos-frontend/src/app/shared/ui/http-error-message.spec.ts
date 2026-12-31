import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { httpErrorMessage } from './http-error-message';

describe('httpErrorMessage', () => {
  it('returns backend body.message when present', () => {
    const err = new HttpErrorResponse({
      status: 400,
      error: { message: 'El SKU ya existe.' },
    });
    expect(httpErrorMessage(err, 'Fallback')).toBe('El SKU ya existe.');
  });

  it('returns subscription wrapper resultDTO.resultMessage when present', () => {
    const err = new HttpErrorResponse({
      status: 400,
      error: { resultDTO: { resultMessage: 'No fue posible activar el plan.' } },
    });
    expect(httpErrorMessage(err, 'Fallback')).toBe('No fue posible activar el plan.');
  });

  it('extracts validation field errors from array or map', () => {
    const arrErr = new HttpErrorResponse({
      status: 400,
      error: { errors: [{ defaultMessage: 'El nombre es obligatorio' }, { defaultMessage: 'El precio debe ser positivo' }] },
    });
    expect(httpErrorMessage(arrErr, 'Fallback')).toBe('El nombre es obligatorio · El precio debe ser positivo');

    const mapErr = new HttpErrorResponse({
      status: 422,
      error: { fieldErrors: { sku: 'SKU inválido', precio: 'Mayor a cero' } },
    });
    expect(httpErrorMessage(mapErr, 'Fallback')).toBe('SKU inválido · Mayor a cero');
  });

  it('handles gateway / service unavailable status codes cleanly', () => {
    const err = new HttpErrorResponse({ status: 504, error: null });
    expect(httpErrorMessage(err, 'Fallback')).toContain('temporalmente');
  });

  it('keeps fallback for 404/409/500 when fallback is provided and backend has no message', () => {
    const err = new HttpErrorResponse({ status: 409, error: {} });
    expect(httpErrorMessage(err, 'Registro duplicado')).toBe('Registro duplicado');
    expect(httpErrorMessage(err, '')).toContain('conflicto');
  });
});
