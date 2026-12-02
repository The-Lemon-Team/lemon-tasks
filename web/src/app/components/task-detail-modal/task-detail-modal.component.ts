import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TaskBoardColumn,
  TaskDetailView,
  TaskLinkType,
  TaskPriority,
  TaskTodoItem,
  TaskTrackerAccountView,
  TaskView,
} from '@lemon/tasks-sdk';
import {
  TaskCardHeroInterestEvent,
  TaskCommentsComponent,
  TasksNativeDialogDirective,
  TaskTodoChecklistComponent,
  TasksViewportSelectDirective,
  accountToSelectOption,
} from '@lemon/tasks-ui';
import { CloudSelectOption, CloudThemedSelectComponent } from '@lemon/universe-ui';
import { TaskDetailHeaderComponent } from './sections/task-detail-header.component';
import { TaskJiraSidebarComponent } from './sections/task-jira-sidebar.component';
import { TaskLinksSectionComponent } from './sections/task-links-section.component';
import { TaskPerformersSectionComponent } from './sections/task-performers-section.component';

@Component({
  selector: 'app-task-detail-modal',
  standalone: true,
  imports: [
    FormsModule,
    TasksNativeDialogDirective,
    TasksViewportSelectDirective,
    TaskCommentsComponent,
    TaskTodoChecklistComponent,
    CloudThemedSelectComponent,
    TaskDetailHeaderComponent,
    TaskPerformersSectionComponent,
    TaskLinksSectionComponent,
    TaskJiraSidebarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-detail-modal.component.html',
})
export class TaskDetailModalComponent {
  readonly task = input<TaskDetailView | null>(null);
  readonly loading = input<boolean>(false);
  readonly error = input<string | null>(null);
  readonly boardTitle = input<string | null>(null);
  readonly columns = input<TaskBoardColumn[]>([]);
  readonly allTasks = input<TaskView[]>([]);
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly activeAccount = input<TaskTrackerAccountView | null>(null);
  readonly assigningPerformer = input<boolean>(false);

  readonly closed = output<void>();
  readonly taskSaved = output<{ taskId: string; patch: Record<string, unknown> }>();
  readonly taskDeleted = output<string>();
  readonly performerAssigned = output<{ taskId: string; accountId: string }>();
  readonly performerRemoved = output<{ taskId: string; accountId: string }>();
  readonly heroInterested = output<TaskCardHeroInterestEvent>();
  readonly heroBlur = output<void>();
  readonly todoToggled = output<{ taskId: string; todoId: string }>();
  readonly todoAdded = output<{
    taskId: string;
    title: string;
    assigneeAccountId?: string;
    isReactive: boolean;
    triggerType: string;
  }>();
  readonly linkAdded = output<{ taskId: string; targetTaskId: string; linkType: TaskLinkType }>();
  readonly linkRemoved = output<{ taskId: string; linkId: string }>();
  readonly linkedTaskSelected = output<string>();
  readonly mediaUploaded = output<{ taskId: string; file: File }>();
  readonly commentAdded = output<{ taskId: string; body: string; parentCommentId?: string }>();
  readonly commentLiked = output<string>();
  readonly commentPinned = output<{ commentId: string; isPinned: boolean }>();
  readonly commentDeleted = output<string>();
  readonly seasonsSynced = output<string>();
  readonly timelineShared = output<{ taskId: string; boardId: string }>();
  readonly impulseTriggered = output<{ taskId: string; triggerType: string }>();

  readonly editing = signal<boolean>(false);
  readonly integrationsOpen = signal<boolean>(false);
  readonly commentsPanelVisible = signal<boolean>(true);

  editTitle = '';
  editDescription = '';
  editStatus = 'TODO';
  editPriority: TaskPriority = 'MEDIUM';

  newTodoTitle = '';
  newTodoAssigneeId = '';
  newTodoReactive = false;
  newTodoTrigger = 'FLOW_EVENT';
  timelineBoardId = 'board-global-day';

  private lastSyncedTaskId: string | null = null;

  constructor() {
    effect(
      () => {
        const t = this.task();
        if (!t) return;
        untracked(() => {
          if (this.lastSyncedTaskId !== t.id) {
            this.editing.set(false);
            this.lastSyncedTaskId = t.id;
          }
          if (!this.editing()) {
            this.editTitle = t.title;
            this.editDescription = t.description || '';
            this.editStatus = t.status;
            this.editPriority = t.priority;
            if (t.timelineBoardId) this.timelineBoardId = t.timelineBoardId;
          }
        });
      },
      { allowSignalWrites: true },
    );
  }

  readonly todoAssigneeOptions = computed<CloudSelectOption<string>[]>(() => [
    { value: '', label: 'Без героя', emoji: '👤' },
    ...this.accounts().map(accountToSelectOption),
  ]);

  readonly coverImageAttachment = computed(() => {
    const attachments = this.task()?.mediaAttachments ?? [];
    return (
      attachments.find(
        (m) =>
          m.kind === 'IMAGE' ||
          Boolean(m.mimeType?.startsWith('image/')) ||
          /\.(png|jpe?g|gif|webp|avif)$/i.test(m.filename || m.url || ''),
      ) ?? null
    );
  });

  scrollToSection(sectionId: string): void {
    if (typeof document === 'undefined') return;
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  updateTodoAssignees(ev: { todoId: string; assigneeAccountIds: string[] }): void {
    const t = this.task();
    if (!t) return;
    const nextTodos = t.todoItems.map((item) =>
      item.id === ev.todoId ? { ...item, assigneeAccountIds: ev.assigneeAccountIds } : item,
    );
    this.reorderTodos(nextTodos);
  }

  saveEdits(): void {
    const t = this.task();
    if (!t || !this.editTitle.trim()) return;
    this.taskSaved.emit({
      taskId: t.id,
      patch: {
        title: this.editTitle.trim(),
        description: this.editDescription.trim(),
        status: this.editStatus,
        priority: this.editPriority,
      },
    });
    this.editing.set(false);
  }

  addTodo(): void {
    const t = this.task();
    const title = this.newTodoTitle.trim();
    if (!t || !title) return;
    this.todoAdded.emit({
      taskId: t.id,
      title,
      assigneeAccountId: this.newTodoAssigneeId || undefined,
      isReactive: this.newTodoReactive,
      triggerType: this.newTodoTrigger,
    });
    this.newTodoTitle = '';
    this.newTodoAssigneeId = '';
    this.newTodoReactive = false;
  }

  onFileSelected(event: Event): void {
    const t = this.task();
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (t && file) {
      this.mediaUploaded.emit({ taskId: t.id, file });
      inputEl.value = '';
    }
  }

  reorderTodos(todoItems: TaskTodoItem[]): void {
    const t = this.task();
    if (!t) return;
    this.taskSaved.emit({
      taskId: t.id,
      patch: { todoItems },
    });
  }
}
