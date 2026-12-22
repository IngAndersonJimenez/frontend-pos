import { Categoria } from '../categorias/categoria.model';

export interface ResolvedCategoryHierarchy {
  parentId: number | null;
  parentName: string;
  subcategoryId: number | null;
  subcategoryName: string;
}

export function getRootCategories(categorias: Categoria[]): Categoria[] {
  return categorias.filter((c) => c.categoriaPadreId === null || c.categoriaPadreId === undefined);
}

export function getSubcategoriesFor(parentId: number | null, categorias: Categoria[]): Categoria[] {
  if (parentId === null || parentId === undefined) return [];
  return categorias.filter((c) => c.categoriaPadreId === parentId);
}

export function resolveCategoryHierarchy(
  categoriaId: number | null | undefined,
  categorias: Categoria[],
): ResolvedCategoryHierarchy {
  if (!categoriaId) {
    return { parentId: null, parentName: '—', subcategoryId: null, subcategoryName: '—' };
  }
  const byId = new Map(categorias.map((c) => [c.id, c]));
  const current = byId.get(categoriaId);
  if (!current) {
    return { parentId: categoriaId, parentName: `#${categoriaId}`, subcategoryId: null, subcategoryName: '—' };
  }
  if (current.categoriaPadreId === null || current.categoriaPadreId === undefined) {
    return {
      parentId: current.id,
      parentName: current.descripcion,
      subcategoryId: null,
      subcategoryName: '—',
    };
  }

  const visited = new Set<number>([current.id]);
  const chain: Categoria[] = [current];
  let cursor = current;
  while (cursor.categoriaPadreId != null && !visited.has(cursor.categoriaPadreId)) {
    const parent = byId.get(cursor.categoriaPadreId);
    if (!parent) break;
    visited.add(parent.id);
    chain.unshift(parent);
    cursor = parent;
  }

  const root = chain[0];
  const subTrail = chain
    .slice(1)
    .map((c) => c.descripcion)
    .join(' / ');

  return {
    parentId: root.id,
    parentName: root.descripcion,
    subcategoryId: current.id,
    subcategoryName: subTrail || '—',
  };
}
