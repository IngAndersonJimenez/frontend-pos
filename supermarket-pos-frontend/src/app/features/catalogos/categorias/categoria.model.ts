export interface Categoria {
  id: number;
  categoriaPadreId: number | null;
  descripcion: string;
  activo: boolean;
}

export interface CategoriaRequest {
  categoriaPadreId: number | null;
  descripcion: string;
  activo: boolean;
}
