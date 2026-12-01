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
  TaskPerformerView,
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
  performerToStackItem,
  resolveHeroAvatarIcon,
  resolveHeroImageUrl,
  resolveHeroProfile,
} from '@lemon/tasks-ui';
import {
  ActorAvatarComponent,
  CloudSelectOption,
  CloudThemedSelectComponent,
  HeroAvatarStackComponent,
  HeroAvatarStackItem,
} from '@lemon/universe-ui';

const LINK_TYPE_OPTIONS: Array<{ value: TaskLinkType; label: string }> = [
  { value: 'RELATES_TO', label: 'Связана с' },
  { value: 'SUBTASK', label: 'Подзадача' },
  { value: 'BLOCKS', label: 'Блокирует' },
  { value: 'BLOCKED_BY', label: 'Заблокирована' },
  { value: 'DUPLICATES', label: 'Дублирует' },
];

@Component({
  selector: 'app-task-detail-modal',
  standalone: true,
  imports: [
    FormsModule,
    TasksNativeDialogDirective,
    TasksViewportSelectDirective,
    TaskCommentsComponent,
    TaskTodoChecklistComponent,
    ActorAvatarComponent,
    HeroAvatarStackComponent,
    CloudThemedSelectComponent,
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

  protected readonly linkTypeOptions = LINK_TYPE_OPTIONS;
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
  linkType: TaskLinkType = 'RELATES_TO';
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

  readonly unassignedAccounts = computed(() => {
    const t = this.task();
    if (!t) return [];
    const assigned = new Set(t.performers.map((p) => p.accountId));
    return this.accounts().filter((a) => !assigned.has(a.id));
  });

  readonly unassignedHeroOptions = computed<CloudSelectOption<string>[]>(() =>
    this.unassignedAccounts().map(accountToSelectOption),
  );

  readonly todoAssigneeOptions = computed<CloudSelectOption<string>[]>(() => [
    { value: '', label: 'Без героя', emoji: '👤' },
    ...this.accounts().map(accountToSelectOption),
  ]);

  readonly performerStack = computed<HeroAvatarStackItem[]>(() =>
    (this.task()?.performers ?? []).map(performerToStackItem),
  );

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

  quickMoveStatus(nextStatus: string): void {
    const t = this.task();
    if (!t || !nextStatus || nextStatus === t.status) return;
    this.editStatus = nextStatus;
    this.taskSaved.emit({
      taskId: t.id,
      patch: { status: nextStatus },
    });
  }

  quickChangePriority(nextPriority: TaskPriority): void {
    const t = this.task();
    if (!t || !nextPriority || nextPriority === t.priority) return;
    this.editPriority = nextPriority;
    this.taskSaved.emit({
      taskId: t.id,
      patch: { priority: nextPriority },
    });
  }

  scrollToSection(sectionId: string): void {
    if (typeof document === 'undefined') return;
    const el = document.getElementById(sectionId);
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  readonly linkableTaskOptions = computed<CloudSelectOption<string>[]>(() => {
    const t = this.task();
    if (!t) return [];
    const linkedIds = new Set(t.links.map((l) => l.peerTask?.id || l.targetTaskId));
    return this.allTasks()
      .filter((other) => other.id !== t.id && !linkedIds.has(other.id))
      .map((other) => ({
        value: other.id,
        label: `${other.key} · ${other.title}`,
        badge: other.status,
      }));
  });

  performerAvatarIcon(p: TaskPerformerView): string {
    return resolveHeroAvatarIcon(p.avatarIcon, p.actorId, p.handle);
  }

  performerAvatarImage(p: TaskPerformerView): string | null {
    return resolveHeroImageUrl(p.avatarImageUrl, p.actorId, p.handle);
  }

  onPerformerChipInterest(event: Event, performer: TaskPerformerView, immediate = false): void {
    const account = this.accounts().find((a) => a.id === performer.accountId) ?? null;
    const profile = resolveHeroProfile({
      id: performer.accountId,
      performer,
      account,
    });
    this.heroInterested.emit({
      profile,
      anchorEl: (event.currentTarget as HTMLElement | null) ?? null,
      immediate,
    });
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

  onPerformerSelected(accountId: string | null): void {
    const t = this.task();
    if (!t || !accountId || this.assigningPerformer()) return;
    this.performerAssigned.emit({ taskId: t.id, accountId });
  }

  onLinkTargetSelected(targetTaskId: string | null): void {
    const t = this.task();
    if (!t || !targetTaskId) return;
    this.linkAdded.emit({
      taskId: t.id,
      targetTaskId,
      linkType: this.linkType,
    });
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
