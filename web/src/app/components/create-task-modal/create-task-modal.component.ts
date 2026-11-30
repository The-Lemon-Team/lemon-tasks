import { ChangeDetectionStrategy, Component, input, OnChanges, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TaskKind, TaskPriority, TaskTrackerAccountView } from '@lemon/tasks-sdk';
import { TasksModalOverlayDirective } from '@lemon/tasks-ui';

@Component({
  selector: 'app-create-task-modal',
  standalone: true,
  imports: [FormsModule, TasksModalOverlayDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './create-task-modal.component.html',
})
export class CreateTaskModalComponent implements OnChanges {
  readonly boardId = input.required<string>();
  readonly defaultStatus = input<string>('TODO');
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly activeAccountId = input<string | null>(null);

  readonly closed = output<void>();
  readonly submitted = output<Record<string, unknown>>();

  title = '';
  description = '';
  status = 'TODO';
  priority: TaskPriority = 'MEDIUM';
  taskKind: TaskKind = 'TASK';
  selectedActorIds: string[] = [];
  tagsRaw = '';
  firstTodo = '';
  firstTodoReactive = false;
  firstTodoTrigger = 'FLOW_EVENT';

  ngOnChanges(): void {
    this.status = this.defaultStatus() || 'TODO';
  }

  togglePerformer(accountId: string): void {
    if (this.selectedActorIds.includes(accountId)) {
      this.selectedActorIds = this.selectedActorIds.filter((id) => id !== accountId);
    } else {
      this.selectedActorIds = [...this.selectedActorIds, accountId];
    }
  }

  close(): void {
    this.resetForm();
    this.closed.emit();
  }

  submit(): void {
    if (!this.title.trim()) return;
    const tags = this.tagsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const todoItems = this.firstTodo.trim()
      ? [
          {
            title: this.firstTodo.trim(),
            completed: false,
            isReactive: this.firstTodoReactive,
            triggerType: this.firstTodoReactive ? this.firstTodoTrigger : 'MANUAL',
          },
        ]
      : [];

    this.submitted.emit({
      boardId: this.boardId(),
      title: this.title.trim(),
      description: this.description.trim() || undefined,
      status: this.status,
      priority: this.priority,
      taskKind: this.taskKind,
      reporterAccountId: this.activeAccountId() || undefined,
      performers: this.selectedActorIds.map((accountId, idx) => ({
        accountId,
        role: idx === 0 ? 'LEAD' : 'PERFORMER',
      })),
      tags,
      todoItems,
    });
    this.resetForm();
  }

  private resetForm(): void {
    this.title = '';
    this.description = '';
    this.priority = 'MEDIUM';
    this.taskKind = 'TASK';
    this.selectedActorIds = [];
    this.tagsRaw = '';
    this.firstTodo = '';
    this.firstTodoReactive = false;
    this.firstTodoTrigger = 'FLOW_EVENT';
  }
}
