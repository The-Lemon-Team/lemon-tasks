import { ChangeDetectionStrategy, Component, computed, input, OnChanges, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TaskBoardColumn,
  TaskDetailView,
  TaskLinkType,
  TaskPriority,
  TaskTrackerAccountView,
  TaskView,
} from '@lemon/tasks-sdk';
import { TaskCommentsComponent, TasksModalOverlayDirective } from '@lemon/tasks-ui';

@Component({
  selector: 'app-task-detail-modal',
  standalone: true,
  imports: [FormsModule, TasksModalOverlayDirective, TaskCommentsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-detail-modal.component.html',
})
export class TaskDetailModalComponent implements OnChanges {
  readonly task = input.required<TaskDetailView>();
  readonly columns = input<TaskBoardColumn[]>([]);
  readonly allTasks = input<TaskView[]>([]);
  readonly accounts = input<TaskTrackerAccountView[]>([]);
  readonly activeAccount = input<TaskTrackerAccountView | null>(null);

  readonly closed = output<void>();
  readonly taskSaved = output<{ taskId: string; patch: Record<string, unknown> }>();
  readonly taskDeleted = output<string>();
  readonly performerAssigned = output<{ taskId: string; accountId: string }>();
  readonly performerRemoved = output<{ taskId: string; accountId: string }>();
  readonly todoToggled = output<{ taskId: string; todoId: string }>();
  readonly todoAdded = output<{ taskId: string; title: string; isReactive: boolean; triggerType: string }>();
  readonly linkAdded = output<{ taskId: string; targetTaskId: string; linkType: TaskLinkType }>();
  readonly linkRemoved = output<{ taskId: string; linkId: string }>();
  readonly mediaUploaded = output<{ taskId: string; file: File }>();
  readonly commentAdded = output<{ taskId: string; body: string; parentCommentId?: string }>();
  readonly commentLiked = output<string>();
  readonly commentPinned = output<{ commentId: string; isPinned: boolean }>();
  readonly commentDeleted = output<string>();
  readonly seasonsSynced = output<string>();
  readonly timelineShared = output<{ taskId: string; boardId: string }>();
  readonly impulseTriggered = output<{ taskId: string; triggerType: string }>();

  readonly editing = signal<boolean>(false);
  editTitle = '';
  editDescription = '';
  editStatus = 'TODO';
  editPriority: TaskPriority = 'MEDIUM';

  newTodoTitle = '';
  newTodoReactive = false;
  newTodoTrigger = 'FLOW_EVENT';
  linkTargetId = '';
  linkType: TaskLinkType = 'RELATES_TO';
  selectedPerformerId = '';
  timelineBoardId = 'board-global-day';

  readonly unassignedAccounts = computed(() => {
    const assigned = new Set(this.task().performers.map((p) => p.accountId));
    return this.accounts().filter((a) => !assigned.has(a.id));
  });

  readonly linkableTasks = computed(() => {
    const selfId = this.task().id;
    return this.allTasks().filter((t) => t.id !== selfId);
  });

  ngOnChanges(): void {
    const t = this.task();
    this.editTitle = t.title;
    this.editDescription = t.description || '';
    this.editStatus = t.status;
    this.editPriority = t.priority;
    if (t.timelineBoardId) this.timelineBoardId = t.timelineBoardId;
  }

  saveEdits(): void {
    if (!this.editTitle.trim()) return;
    this.taskSaved.emit({
      taskId: this.task().id,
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
    const title = this.newTodoTitle.trim();
    if (!title) return;
    this.todoAdded.emit({
      taskId: this.task().id,
      title,
      isReactive: this.newTodoReactive,
      triggerType: this.newTodoTrigger,
    });
    this.newTodoTitle = '';
    this.newTodoReactive = false;
  }

  addPerformer(): void {
    if (!this.selectedPerformerId) return;
    this.performerAssigned.emit({ taskId: this.task().id, accountId: this.selectedPerformerId });
    this.selectedPerformerId = '';
  }

  addLink(): void {
    if (!this.linkTargetId) return;
    this.linkAdded.emit({
      taskId: this.task().id,
      targetTaskId: this.linkTargetId,
      linkType: this.linkType,
    });
    this.linkTargetId = '';
  }

  onFileSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const file = inputEl.files?.[0];
    if (file) {
      this.mediaUploaded.emit({ taskId: this.task().id, file });
      inputEl.value = '';
    }
  }
}
