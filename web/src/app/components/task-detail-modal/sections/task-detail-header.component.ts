import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TaskMediaAttachment } from '@lemon/tasks-sdk';

@Component({
  selector: 'app-task-detail-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-detail-header.component.html',
})
export class TaskDetailHeaderComponent {
  readonly boardTitle = input<string | null>(null);
  readonly taskTitle = input.required<string>();
  readonly coverImage = input<TaskMediaAttachment | null>(null);
  readonly editing = input<boolean>(false);

  readonly closed = output<void>();
  readonly editingToggle = output<void>();
  readonly deleted = output<void>();
}
