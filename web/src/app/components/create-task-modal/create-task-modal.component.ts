import { ChangeDetectionStrategy, Component, computed, input, OnChanges, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TaskBoardColumn, TaskKind, TaskPriority, TaskTrackerAccountView } from '@lemon/tasks-sdk';
import {
  TasksModalOverlayDirective,
  TasksViewportSelectDirective,
  basicAccountToSelectOption,
  resolveBasicHeroAvatarIcon,
  resolveBasicHeroImageUrl,
} from '@lemon/tasks-ui/core';
import {
  ActorAvatarComponent,
  CloudSelectOption,
  CloudThemedSelectComponent,
} from '@lemon/universe-ui';

@Component({
  selector: 'app-create-task-modal',
  standalone: true,
  imports: [
    FormsModule,
    TasksModalOverlayDirective,
    TasksViewportSelectDirective,
    ActorAvatarComponent,
    CloudThemedSelectComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './create-task-modal.component.html',
})
export class CreateTaskModalComponent implements OnChanges {
  readonly boardId = input.required<string>();
  readonly defaultStatus = input<string>('TODO');
  readonly columns = input<TaskBoardColumn[]>([]);
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly activeAccountId = input<string | null>(null);

  readonly effectiveColumns = computed<TaskBoardColumn[]>(() => {
    const cols = this.columns();
    if (cols.length > 0) {
      return [...cols].sort((a, b) => a.order - b.order);
    }
    return [
      { id: 'BACKLOG', title: 'Бэклог', color: 'slate', order: 0 },
      { id: 'TODO', title: 'К выполнению', color: 'sky', order: 1 },
      { id: 'IN_PROGRESS', title: 'В работе', color: 'amber', order: 2 },
      { id: 'IN_REVIEW', title: 'На проверке', color: 'indigo', order: 3 },
      { id: 'DONE', title: 'Готово', color: 'emerald', order: 4 },
    ];
  });

  readonly closed = output<void>();
  readonly submitted = output<Record<string, unknown>>();

  title = '';
  description = '';
  status = 'TODO';
  priority: TaskPriority = 'MEDIUM';
  taskKind: TaskKind = 'TASK';
  selectedActorIds: string[] = [];
  heroSearchQuery = signal<string>('');
  tagsRaw = '';
  firstTodo = '';
  firstTodoAssigneeId = '';
  firstTodoReactive = false;
  firstTodoTrigger = 'FLOW_EVENT';

  readonly filteredAccounts = computed(() => {
    const q = this.heroSearchQuery().trim().toLowerCase();
    const list = this.accounts();
    if (!q) return list;
    return list.filter(
      (a) =>
        a.displayName.toLowerCase().includes(q) ||
        a.handle.toLowerCase().includes(q) ||
        (a.towerElement?.toLowerCase().includes(q) ?? false),
    );
  });

  readonly todoAssigneeOptions = computed<CloudSelectOption<string>[]>(() => [
    { value: '', label: 'Без героя на пункт', emoji: '👤' },
    ...this.accounts().map(basicAccountToSelectOption),
  ]);

  avatarIconFor(acc: TaskTrackerAccountView): string {
    return resolveBasicHeroAvatarIcon(acc.avatarIcon, acc.actorId, acc.handle);
  }

  avatarImageFor(acc: TaskTrackerAccountView): string | null {
    return resolveBasicHeroImageUrl(acc.avatarImageUrl);
  }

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
            ...(this.firstTodoAssigneeId ? { assigneeAccountIds: [this.firstTodoAssigneeId] } : {}),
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
    this.heroSearchQuery.set('');
    this.tagsRaw = '';
    this.firstTodo = '';
    this.firstTodoAssigneeId = '';
    this.firstTodoReactive = false;
    this.firstTodoTrigger = 'FLOW_EVENT';
  }
}
