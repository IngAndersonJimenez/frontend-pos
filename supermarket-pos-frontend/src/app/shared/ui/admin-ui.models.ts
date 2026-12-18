export interface DataTableColumn {
  key: string;
  label: string;
  kind?: 'text' | 'status';
}

export interface DataTableAction {
  id: string;
  label: string;
  disabled?: boolean;
}

export interface PageResult<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
}
