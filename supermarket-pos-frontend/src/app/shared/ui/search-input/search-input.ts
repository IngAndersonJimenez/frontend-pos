import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';
import { FormsModule } from '@angular/forms';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  selector: 'app-search-input',
  styleUrl: './search-input.scss',
  templateUrl: './search-input.html',
})
export class SearchInput {
  private timer: ReturnType<typeof setTimeout> | undefined;
  protected value = '';

  @Input() placeholder = 'Buscar';
  @Input() label = 'Buscar';
  @Input() debounceMs = 250;
  @Output() searchChange = new EventEmitter<string>();

  protected onInput(value: string): void {
    this.value = value;
    if (this.timer) clearTimeout(this.timer);
    const normalized = value.trim();
    this.timer = setTimeout(() => this.searchChange.emit(normalized), this.debounceMs);
  }

  protected clear(): void {
    this.value = '';
    if (this.timer) clearTimeout(this.timer);
    this.searchChange.emit('');
  }
}
