import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TasksModalOverlayDirective } from '@lemon/tasks-ui';

@Component({
  selector: 'app-create-board-modal',
  standalone: true,
  imports: [FormsModule, TasksModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './create-board-modal.component.html',
})
export class CreateBoardModalComponent {
  readonly closed = output<void>();
  readonly submitted = output<Record<string, unknown>>();

  title = '';
  keyPrefix = '';
  description = '';
  timelineBoardId = 'board-global-day';

  close(): void {
    this.reset();
    this.closed.emit();
  }

  submit(): void {
    if (!this.title.trim()) return;
    this.submitted.emit({
      title: this.title.trim(),
      keyPrefix: this.keyPrefix.trim().toUpperCase() || undefined,
      description: this.description.trim() || undefined,
      timelineBoardId: this.timelineBoardId.trim() || undefined,
    });
    this.reset();
  }

  private reset(): void {
    this.title = '';
    this.keyPrefix = '';
    this.description = '';
    this.timelineBoardId = 'board-global-day';
  }
}
