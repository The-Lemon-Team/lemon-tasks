import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import {
  BoardWorkspaceView,
  CharacterTaskDiaryView,
  EconomyTasksMigrationReport,
  ExternalSpaceTaskInput,
  TaskBoardView,
  TaskCommentView,
  TaskDetailView,
  TaskLinkView,
  TaskPerformerRole,
  TaskTrackerAccountView,
  TaskView,
} from '@lemon/tasks-sdk';
import { DatabaseService } from '../database/database.service';
import { TaskAccountsService } from './task-accounts.service';
import { TaskBoardsService } from './task-boards.service';
import { TaskCommentsService } from './task-comments.service';
import { TaskItemsService } from './task-items.service';
import { TaskMigrationService } from './task-migration.service';
import { TasksBusService } from './tasks-bus.service';
import {
  AddCommentDto,
  BindAccountDto,
  CreateBoardDto,
  CreateTaskDto,
  CreateTaskLinkDto,
  ReorderTasksDto,
  UpdateBoardDto,
  UpdateCommentDto,
  UpdateTaskDto,
} from './tasks.dto';
import { TasksStoreContext } from './tasks-store.context';

/**
 * Facade over focused Task Tracker domain services (accounts, boards, tasks, comments, migration).
 * Supports both NestJS DI and direct standalone instantiation `new TasksService(db, bus)` in tests.
 */
@Injectable()
export class TasksService implements OnModuleInit {
  private readonly logger = new Logger(TasksService.name);
  private readonly accountsService: TaskAccountsService;
  private readonly boardsService: TaskBoardsService;
  private readonly commentsService: TaskCommentsService;
  private readonly itemsService: TaskItemsService;
  private readonly migrationService: TaskMigrationService;
  private readonly ctx: TasksStoreContext;

  constructor(
    db: DatabaseService,
    bus: TasksBusService,
    @Optional() ctx?: TasksStoreContext,
    @Optional() accountsService?: TaskAccountsService,
    @Optional() boardsService?: TaskBoardsService,
    @Optional() commentsService?: TaskCommentsService,
    @Optional() itemsService?: TaskItemsService,
    @Optional() migrationService?: TaskMigrationService,
  ) {
    this.ctx = ctx ?? new TasksStoreContext(db, bus);
    this.accountsService = accountsService ?? new TaskAccountsService(this.ctx);
    this.boardsService = boardsService ?? new TaskBoardsService(this.ctx);
    this.commentsService = commentsService ?? new TaskCommentsService(this.ctx, this.accountsService);
    this.itemsService =
      itemsService ??
      new TaskItemsService(this.ctx, this.accountsService, this.boardsService, this.commentsService);
    this.migrationService =
      migrationService ??
      new TaskMigrationService(
        this.ctx,
        this.accountsService,
        this.boardsService,
        this.itemsService,
      );
  }

  async onModuleInit(): Promise<void> {
    if (!this.ctx.db.isAvailable) return;
    try {
      await this.migrationService.seedDbIfEmpty();
    } catch (err) {
      this.logger.warn(`Tasks seed warning: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /* -------------------------------- Accounts -------------------------------- */

  syncHeroesFromSdk(force = false): Promise<TaskTrackerAccountView[]> {
    return this.accountsService.syncHeroesFromSdk(force);
  }

  listAccounts(): Promise<TaskTrackerAccountView[]> {
    return this.accountsService.listAccounts();
  }

  resolveAccount(idOrActorOrHandle: string): Promise<TaskTrackerAccountView> {
    return this.accountsService.resolveAccount(idOrActorOrHandle);
  }

  bindAccount(dto: BindAccountDto): Promise<TaskTrackerAccountView> {
    return this.accountsService.bindAccount(dto);
  }

  async getCharacterDiary(actorOrAccountId: string): Promise<CharacterTaskDiaryView> {
    const account = await this.accountsService.resolveAccount(actorOrAccountId);
    const allTasks = await this.itemsService.listTasks();
    const assignedTasks = allTasks.filter((t) =>
      t.performers.some(
        (p) =>
          p.accountId === account.id ||
          (account.actorId && p.actorId === account.actorId),
      ),
    );
    const reportedTasks = allTasks.filter((t) => t.reporterAccountId === account.id);
    const [recentComments, activity] = await Promise.all([
      this.commentsService.listCommentsByAccount(account.id),
      this.ctx.listActivityForAccount(account.id),
    ]);

    let todosTotal = 0;
    let todosCompleted = 0;
    for (const t of assignedTasks) {
      todosTotal += t.todoItems.length;
      todosCompleted += t.todoItems.filter((item) => item.completed).length;
    }

    return {
      account,
      assignedTasks,
      reportedTasks,
      recentComments,
      activity,
      stats: {
        assignedTotal: assignedTasks.length,
        assignedOpen: assignedTasks.filter((t) => t.status === 'BACKLOG' || t.status === 'TODO').length,
        assignedInProgress: assignedTasks.filter(
          (t) => t.status === 'IN_PROGRESS' || t.status === 'IN_REVIEW',
        ).length,
        assignedDone: assignedTasks.filter((t) => t.status === 'DONE').length,
        todosTotal,
        todosCompleted,
        commentsCount: recentComments.length,
      },
    };
  }

  /* --------------------------------- Boards --------------------------------- */

  listBoards(towerElement?: string): Promise<TaskBoardView[]> {
    return this.boardsService.listBoards(towerElement);
  }

  async getBoardByTower(towerElement: string): Promise<BoardWorkspaceView> {
    const boardId = await this.boardsService.findTowerBoardIdOrThrow(towerElement);
    return this.getBoardWorkspace(boardId);
  }

  migrateSpaceTasks(input?: {
    economyApiUrl?: string;
    tasks?: ExternalSpaceTaskInput[];
    sourceUrl?: string;
  }): Promise<EconomyTasksMigrationReport> {
    return this.migrationService.migrateSpaceTasks(input);
  }

  async getBoardWorkspace(boardIdOrSlug: string): Promise<BoardWorkspaceView> {
    const board = await this.boardsService.findBoardOrThrow(boardIdOrSlug);
    const [tasks, accounts] = await Promise.all([
      this.itemsService.listTasks({ boardId: board.id }),
      this.accountsService.listAccounts(),
    ]);
    return { board, tasks, accounts };
  }

  createBoard(dto: CreateBoardDto): Promise<TaskBoardView> {
    return this.boardsService.createBoard(dto);
  }

  updateBoard(boardIdOrSlug: string, dto: UpdateBoardDto): Promise<TaskBoardView> {
    return this.boardsService.updateBoard(boardIdOrSlug, dto);
  }

  /* ---------------------------------- Tasks --------------------------------- */

  listTasks(filter?: {
    boardId?: string;
    status?: string;
    performerActorId?: string;
    towerElement?: string;
    search?: string;
  }): Promise<TaskView[]> {
    return this.itemsService.listTasks(filter);
  }

  getTask(taskIdOrKey: string): Promise<TaskDetailView> {
    return this.itemsService.getTask(taskIdOrKey);
  }

  createTask(dto: CreateTaskDto): Promise<TaskDetailView> {
    return this.itemsService.createTask(dto);
  }

  updateTask(taskId: string, dto: UpdateTaskDto): Promise<TaskDetailView> {
    return this.itemsService.updateTask(taskId, dto);
  }

  reorderBoardTasks(boardIdOrSlug: string, dto: ReorderTasksDto): Promise<{ updatedCount: number }> {
    return this.itemsService.reorderBoardTasks(boardIdOrSlug, dto);
  }

  deleteTask(taskId: string): Promise<{ deleted: boolean; id: string }> {
    return this.itemsService.deleteTask(taskId);
  }

  assignPerformer(
    taskId: string,
    input: { accountId?: string; actorId?: string; role?: TaskPerformerRole },
  ): Promise<TaskDetailView> {
    return this.itemsService.assignPerformer(taskId, input);
  }

  removePerformer(taskId: string, accountOrActorId: string): Promise<TaskDetailView> {
    return this.itemsService.removePerformer(taskId, accountOrActorId);
  }

  toggleTodoItem(taskId: string, todoId: string, completedBy?: string): Promise<TaskDetailView> {
    return this.itemsService.toggleTodoItem(taskId, todoId, completedBy);
  }

  linkTasks(taskId: string, dto: CreateTaskLinkDto): Promise<TaskLinkView> {
    return this.itemsService.linkTasks(taskId, dto);
  }

  unlinkTasks(taskId: string, linkId: string): Promise<{ deleted: boolean; id: string }> {
    return this.itemsService.unlinkTasks(taskId, linkId);
  }

  /* -------------------------------- Comments -------------------------------- */

  listCommentsForTask(taskId: string): Promise<TaskCommentView[]> {
    return this.commentsService.listCommentsForTask(taskId);
  }

  addComment(taskId: string, dto: AddCommentDto): Promise<TaskCommentView> {
    return this.commentsService.addComment(taskId, dto);
  }

  updateComment(commentId: string, dto: UpdateCommentDto): Promise<TaskCommentView> {
    return this.commentsService.updateComment(commentId, dto);
  }

  toggleCommentLike(commentId: string, accountOrActorId: string): Promise<TaskCommentView> {
    return this.commentsService.toggleCommentLike(commentId, accountOrActorId);
  }

  deleteComment(commentId: string): Promise<{ deleted: boolean; id: string }> {
    return this.commentsService.deleteComment(commentId);
  }

  /* ------------------------------ Integrations ------------------------------ */

  recordSeasonsSync(
    taskId: string,
    seasonsNoteId: string,
    seasonsFeedSlug: string,
  ): Promise<TaskDetailView> {
    return this.itemsService.recordSeasonsSync(taskId, seasonsNoteId, seasonsFeedSlug);
  }

  recordTimelineShare(
    taskId: string,
    timelineBoardId: string,
    timelineNoteId: string,
  ): Promise<TaskDetailView> {
    return this.itemsService.recordTimelineShare(taskId, timelineBoardId, timelineNoteId);
  }

  applyReactiveImpulse(
    triggerType: string,
    opts?: { taskId?: string; flowId?: string; source?: string },
  ): Promise<{ matchedCount: number; updatedTaskIds: string[] }> {
    return this.itemsService.applyReactiveImpulse(triggerType, opts);
  }
}
