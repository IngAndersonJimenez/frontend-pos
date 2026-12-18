import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { DataTableAction, DataTableColumn } from '../admin-ui.models';
import { StatusBadge } from '../status-badge/status-badge';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatusBadge],
  selector: 'app-data-table',
  styleUrl: './data-table.scss',
  templateUrl: './data-table.html',
})
export class DataTable {
  @Input() columns: DataTableColumn[] = [];
  @Input() rows: object[] = [];
  @Input() actions: DataTableAction[] = [];
  @Input() loading = false;
  @Input() emptyMessage = 'No hay registros para mostrar.';
  @Input() page = 0;
  @Input() pageSize = 10;
  @Input() totalElements = 0;
  @Input() totalPages = 0;
  @Input() pageSizeOptions: number[] = [10, 20, 50];
  @Output() actionSelected = new EventEmitter<{ action: string; row: object }>();
  @Output() pageChange = new EventEmitter<{ page: number; size: number }>();

  protected cell(row: object, key: string): unknown {
    return (row as Record<string, unknown>)[key];
  }

  protected selectAction(action: string, row: object): void {
    this.actionSelected.emit({ action, row });
  }

  protected changeSize(size: string): void {
    this.pageChange.emit({ page: 0, size: Number(size) });
  }

  protected onPageSizeChanged(event: Event): void {
    this.changeSize((event.target as HTMLSelectElement).value);
  }

  protected movePage(page: number): void {
    if (page >= 0 && page < this.totalPages && page !== this.page) {
      this.pageChange.emit({ page, size: this.pageSize });
    }
  }
}
