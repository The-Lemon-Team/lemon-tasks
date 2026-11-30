import { ChangeDetectionStrategy, Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TaskLinkType, TaskView } from '@lemon/tasks-sdk';
import { HeroTaskDiaryComponent, TasksBoardComponent } from '@lemon/tasks-ui';
import { AccountBindModalComponent } from './components/account-bind-modal/account-bind-modal.component';
import { CreateBoardModalComponent } from './components/create-board-modal/create-board-modal.component';
import { CreateTaskModalComponent } from './components/create-task-modal/create-task-modal.component';
import { TaskDetailModalComponent } from './components/task-detail-modal/task-detail-modal.component';
import { TasksApiService } from './services/tasks-api.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    FormsModule,
    TasksBoardComponent,
    HeroTaskDiaryComponent,
    TaskDetailModalComponent,
    CreateTaskModalComponent,
    CreateBoardModalComponent,
    AccountBindModalComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.component.html',
})
export class AppComponent implements OnInit, OnDestroy {
  protected readonly api = inject(TasksApiService);

  readonly viewMode = signal<'BOARD' | 'LIST' | 'SEASONS' | 'DIARY'>('BOARD');
  readonly searchQuery = signal<string>('');
  readonly performerFilter = signal<string>('');
  readonly createTaskColumn = signal<string | null>(null);
  readonly createBoardOpen = signal<boolean>(false);
  readonly bindAccountOpen = signal<boolean>(false);
  readonly statusMessage = signal<string | null>(null);

  readonly filteredTasks = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const perf = this.performerFilter();
    return this.api.tasks().filter((t) => {
      if (perf && !t.performers.some((p) => p.accountId === perf || p.actorId === perf)) {
        return false;
      }
      if (!q) return true;
      return `${t.key} ${t.title} ${t.description ?? ''} ${t.tags.join(' ')}`.toLowerCase().includes(q);
    });
  });

  ngOnInit(): void {
    void this.api.loadAll();
    this.api.connectStream();
  }

  ngOnDestroy(): void {
    this.api.disconnectStream();
  }

  async selectBoard(boardId: string): Promise<void> {
    await this.api.loadBoardWorkspace(boardId);
  }

  async openDiaryTab(): Promise<void> {
    this.viewMode.set('DIARY');
    const accId = this.api.activeAccountId();
    if (accId) await this.api.loadDiary(accId);
  }

  async openSeasonsTab(): Promise<void> {
    this.viewMode.set('SEASONS');
    await this.api.loadSeasonsOverview();
  }

  async onAccountChanged(accountId: string): Promise<void> {
    this.api.activeAccountId.set(accountId);
    if (this.viewMode() === 'DIARY') {
      await this.api.loadDiary(accountId);
    }
  }

  async handleCreateTask(payload: Record<string, unknown>): Promise<void> {
    const created = await this.api.createTask(payload);
    this.createTaskColumn.set(null);
    this.statusMessage.set(`Создана задача ${created.key}`);
  }

  async handleCreateBoard(payload: Record<string, unknown>): Promise<void> {
    const board = await this.api.createBoard(payload);
    this.createBoardOpen.set(false);
    this.statusMessage.set(`Создана доска «${board.title}» (${board.keyPrefix})`);
  }

  async handleBindAccount(payload: Record<string, unknown>): Promise<void> {
    const acc = await this.api.bindAccount(payload);
    this.bindAccountOpen.set(false);
    this.statusMessage.set(`Аккаунт «${acc.displayName}» привязан к трекеру`);
  }

  async handleMoveTask(ev: { taskId: string; status: string }): Promise<void> {
    await this.api.updateTask(ev.taskId, { status: ev.status });
  }

  async handleTodoAdded(ev: { taskId: string; title: string; isReactive: boolean; triggerType: string }): Promise<void> {
    const current = this.api.selectedTask();
    if (!current) return;
    const nextTodos = [
      ...current.todoItems,
      { title: ev.title, completed: false, isReactive: ev.isReactive, triggerType: ev.triggerType },
    ];
    await this.api.updateTask(ev.taskId, { todoItems: nextTodos });
  }

  async handleMediaUpload(ev: { taskId: string; file: File }): Promise<void> {
    const uploaded = await this.api.uploadMedia(ev.file);
    const current = this.api.selectedTask();
    if (!current) return;
    await this.api.updateTask(ev.taskId, {
      mediaAttachments: [...current.mediaAttachments, uploaded],
    });
    this.statusMessage.set(`Файл ${uploaded.filename} прикреплён`);
  }

  async handleSeasonsSync(taskId: string): Promise<void> {
    const res = await this.api.syncTaskSeasons(taskId);
    this.statusMessage.set(
      res.synced ? `Синхронизировано в Seasons (${res.feedSlug})` : `Seasons offline: ${res.error || 'fallback'}`,
    );
  }

  async handleShareTimeline(ev: { taskId: string; boardId: string }): Promise<void> {
    const res = await this.api.shareToTimeline(ev.taskId, ev.boardId);
    this.statusMessage.set(
      res.shared ? `Задача опубликована в TimeLines (${res.timelineBoardId})` : `TimeLines offline: ${res.error || 'unavailable'}`,
    );
  }

  async handleImpulse(ev: { taskId: string; triggerType: string }): Promise<void> {
    const res = await this.api.triggerImpulse(ev.triggerType, ev.taskId);
    this.statusMessage.set(`Импульс ${ev.triggerType}: обновлено задач — ${res.matchedCount}`);
  }

  openTaskFromCard(task: TaskView): void {
    void this.api.openTask(task.id);
  }

  async handleLinkAdded(ev: { taskId: string; targetTaskId: string; linkType: TaskLinkType }): Promise<void> {
    await this.api.linkTask(ev.taskId, ev.targetTaskId, ev.linkType);
  }
}
