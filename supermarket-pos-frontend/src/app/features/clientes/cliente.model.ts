export interface Cliente {
  id: number;
  empresaId: number;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  nombre: string;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  activo: boolean;
}

export interface ClienteRequest {
  empresaId: number;
  tipoDocumento: string | null;
  numeroDocumento: string | null;
  nombre: string;
  correo: string | null;
  telefono: string | null;
  direccion: string | null;
  activo: boolean | null;
}

export const CLIENTE_DOCUMENT_TYPES = [
  { value: 'CC', label: 'Cédula de ciudadanía (CC)' },
  { value: 'NIT', label: 'NIT' },
  { value: 'CE', label: 'Cédula de extranjería (CE)' },
  { value: 'TI', label: 'Tarjeta de identidad (TI)' },
  { value: 'PAS', label: 'Pasaporte (PAS)' },
  { value: 'DIE', label: 'Documento extranjero (DIE)' },
] as const;
