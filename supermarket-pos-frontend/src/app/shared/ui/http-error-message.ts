import { HttpErrorResponse } from '@angular/common/http';

export function httpErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  const body: unknown = error.error;
  if (typeof body === 'object' && body !== null) {
    if ('message' in body) {
      const message = (body as { message?: unknown }).message;
      if (typeof message === 'string' && message.trim()) return message.trim();
    }
    if ('resultDTO' in body) {
      const dto = (body as { resultDTO?: unknown }).resultDTO;
      if (typeof dto === 'object' && dto !== null && 'resultMessage' in dto) {
        const resultMessage = (dto as { resultMessage?: unknown }).resultMessage;
        if (typeof resultMessage === 'string' && resultMessage.trim()) return resultMessage.trim();
      }
    }
    const detail = extractValidationDetail(body);
    if (detail) return detail;
  }
  if (error.status === 0) return 'No fue posible conectar con el servidor. Inténtalo de nuevo.';
  if (error.status === 400) return fallback || 'Revisa los datos ingresados e inténtalo de nuevo.';
  if (error.status === 401) return 'Tu sesión expiró. Inicia sesión nuevamente.';
  if (error.status === 403) return 'No tienes acceso a esta operación.';
  if (error.status === 404) return fallback || 'No se encontró el registro solicitado.';
  if (error.status === 409) return fallback || 'La operación entra en conflicto con un registro existente.';
  if (error.status === 422) return fallback || 'Los datos enviados no cumplen las reglas requeridas.';
  if (error.status === 502 || error.status === 503 || error.status === 504) {
    return 'El servicio no está disponible temporalmente. Intenta de nuevo en unos segundos.';
  }
  if (error.status >= 500) return fallback || 'Ocurrió un error interno en el servidor. Inténtalo más tarde.';
  return fallback;
}

function extractValidationDetail(body: object): string | null {
  const candidate =
    ('fieldErrors' in body ? (body as { fieldErrors?: unknown }).fieldErrors : undefined) ??
    ('errors' in body ? (body as { errors?: unknown }).errors : undefined);
  if (!candidate) return null;
  if (Array.isArray(candidate)) {
    const items = candidate
      .map((item) => {
        if (typeof item === 'string') return item.trim();
        if (typeof item === 'object' && item !== null) {
          const rec = item as { defaultMessage?: unknown; message?: unknown };
          if (typeof rec.defaultMessage === 'string') return rec.defaultMessage.trim();
          if (typeof rec.message === 'string') return rec.message.trim();
        }
        return '';
      })
      .filter(Boolean);
    return items.length ? items.join(' · ') : null;
  }
  if (typeof candidate === 'object') {
    const values = Object.values(candidate as Record<string, unknown>)
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim());
    return values.length ? values.join(' · ') : null;
  }
  return null;
}
