import {
  Body,
  Controller,
  Delete,
  Get,
  MessageEvent,
  Param,
  Patch,
  Post,
  Query,
  Sse,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { FlowsIntegrationService } from '../integrations/flows-integration.service';
import { SeasonsIntegrationService } from '../integrations/seasons-integration.service';
import { TasksBusService } from './tasks-bus.service';
import {
  AddCommentDto,
  CreateBoardDto,
  CreateTaskDto,
  CreateTaskLinkDto,
  MigrateEconomyTasksDto,
  PerformerAssignmentDto,
  ReorderTasksDto,
  ShareTaskTimelineDto,
  ToggleCommentLikeDto,
  TriggerFlowImpulseDto,
  UpdateBoardDto,
  UpdateCommentDto,
  UpdateTaskDto,
} from './tasks.dto';
import { TasksService } from './tasks.service';

@ApiTags('tasks')
@Controller()
export class TasksController {
  constructor(
    private readonly tasks: TasksService,
    private readonly bus: TasksBusService,
    private readonly seasons: SeasonsIntegrationService,
    private readonly flows: FlowsIntegrationService,
  ) {}

  @Sse('tasks/stream')
  @ApiOperation({ summary: 'Real-time SSE stream for boards, tasks, comments, accounts, and reactive flows' })
  stream(): Observable<MessageEvent> {
    return this.bus.events$.pipe(
      map((ev) => ({
        type: `${ev.domain}.${ev.event}`,
        data: ev,
      })),
    );
  }

  /* -------------------------------- Boards -------------------------------- */

  @Get('boards')
  @ApiOperation({ summary: 'List all Task Tracker boards (optionally filtered by towerElement)' })
  @ApiQuery({ name: 'towerElement', required: false })
  listBoards(@Query('towerElement') towerElement?: string) {
    return this.tasks.listBoards(towerElement);
  }

  @Get('boards/by-tower/:towerElement')
  @ApiOperation({ summary: 'Get the board workspace attached to a Tower (GENESIS, FIRE, WATER, AIR/WIND, EARTH)' })
  getBoardByTower(@Param('towerElement') towerElement: string) {
    return this.tasks.getBoardByTower(towerElement);
  }

  @Post('boards/migrate/economy')
  @ApiOperation({ summary: 'Idempotently migrate SpaceTask bounties from Lemon Economy into the 5 Tower/Issuer boards' })
  @ApiBody({ type: MigrateEconomyTasksDto })
  migrateEconomyTasks(@Body() dto?: MigrateEconomyTasksDto) {
    return this.tasks.migrateSpaceTasks({
      economyApiUrl: dto?.economyApiUrl,
      tasks: dto?.tasks as any,
    });
  }

  @Get('boards/:boardIdOrSlug')
  @ApiOperation({ summary: 'Get full board workspace (board + tasks + accounts)' })
  getBoardWorkspace(@Param('boardIdOrSlug') boardIdOrSlug: string) {
    return this.tasks.getBoardWorkspace(boardIdOrSlug);
  }

  @Post('boards')
  @ApiOperation({ summary: 'Create a new Task Tracker board' })
  @ApiBody({ type: CreateBoardDto })
  createBoard(@Body() dto: CreateBoardDto) {
    return this.tasks.createBoard(dto);
  }

  @Patch('boards/:boardIdOrSlug')
  @ApiOperation({ summary: 'Update board metadata or configure board tasklists (columns)' })
  @ApiBody({ type: UpdateBoardDto })
  updateBoard(
    @Param('boardIdOrSlug') boardIdOrSlug: string,
    @Body() dto: UpdateBoardDto,
  ) {
    return this.tasks.updateBoard(boardIdOrSlug, dto);
  }

  @Post('boards/:boardIdOrSlug/tasks/reorder')
  @ApiOperation({ summary: 'Atomically reorder and/or move tasks across Trello board columns' })
  @ApiBody({ type: ReorderTasksDto })
  reorderBoardTasks(
    @Param('boardIdOrSlug') boardIdOrSlug: string,
    @Body() dto: ReorderTasksDto,
  ) {
    return this.tasks.reorderBoardTasks(boardIdOrSlug, dto);
  }

  /* --------------------------------- Tasks -------------------------------- */

  @Get('tasks')
  @ApiOperation({ summary: 'List tasks with optional board, status, performer, tower, and search filters' })
  @ApiQuery({ name: 'boardId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'performerActorId', required: false })
  @ApiQuery({ name: 'towerElement', required: false })
  @ApiQuery({ name: 'search', required: false })
  listTasks(
    @Query('boardId') boardId?: string,
    @Query('status') status?: string,
    @Query('performerActorId') performerActorId?: string,
    @Query('towerElement') towerElement?: string,
    @Query('search') search?: string,
  ) {
    return this.tasks.listTasks({ boardId, status, performerActorId, towerElement, search });
  }

  @Get('tasks/seasons/overview')
  @ApiOperation({ summary: 'Get task overview projected via @lemon/seasons-neurons for feed-app' })
  @ApiQuery({ name: 'feedSlug', required: false })
  getSeasonsOverview(@Query('feedSlug') feedSlug?: string) {
    return this.seasons.getFeedOverview(feedSlug);
  }

  @Get('tasks/:idOrKey')
  @ApiOperation({ summary: 'Get full task detail (with performers, links, todos, media, YouTube-style comments)' })
  getTask(@Param('idOrKey') idOrKey: string) {
    return this.tasks.getTask(idOrKey);
  }

  @Post('tasks')
  @ApiOperation({ summary: 'Create a new task on a board' })
  @ApiBody({ type: CreateTaskDto })
  async createTask(@Body() dto: CreateTaskDto) {
    const created = await this.tasks.createTask(dto);
    void this.seasons.syncTaskToSeasons(created);
    return created;
  }

  @Patch('tasks/:id')
  @ApiOperation({ summary: 'Edit task title, description, status, priority, todos, media, or tags' })
  @ApiBody({ type: UpdateTaskDto })
  async updateTask(@Param('id') id: string, @Body() dto: UpdateTaskDto) {
    const updated = await this.tasks.updateTask(id, dto);
    void this.seasons.syncTaskToSeasons(updated);
    return updated;
  }

  @Delete('tasks/:id')
  @ApiOperation({ summary: 'Delete a task' })
  deleteTask(@Param('id') id: string) {
    return this.tasks.deleteTask(id);
  }

  /* ------------------------------ Performers ------------------------------ */

  @Post('tasks/:id/performers')
  @ApiOperation({ summary: 'Attach a hero/account performer to a task' })
  @ApiBody({ type: PerformerAssignmentDto })
  assignPerformer(@Param('id') id: string, @Body() dto: PerformerAssignmentDto) {
    return this.tasks.assignPerformer(id, dto);
  }

  @Delete('tasks/:id/performers/:accountId')
  @ApiOperation({ summary: 'Detach a performer from a task' })
  removePerformer(@Param('id') id: string, @Param('accountId') accountId: string) {
    return this.tasks.removePerformer(id, accountId);
  }

  /* -------------------------------- Todos --------------------------------- */

  @Post('tasks/:id/todos/:todoId/toggle')
  @ApiOperation({ summary: 'Toggle a task checklist / reactive todo item' })
  toggleTodo(
    @Param('id') id: string,
    @Param('todoId') todoId: string,
    @Body() body?: { completedBy?: string },
  ) {
    return this.tasks.toggleTodoItem(id, todoId, body?.completedBy);
  }

  /* ------------------------------ Task Links ------------------------------ */

  @Post('tasks/:id/links')
  @ApiOperation({ summary: 'Attach another task (SUBTASK, BLOCKS, BLOCKED_BY, RELATES_TO, DUPLICATES)' })
  @ApiBody({ type: CreateTaskLinkDto })
  linkTasks(@Param('id') id: string, @Body() dto: CreateTaskLinkDto) {
    return this.tasks.linkTasks(id, dto);
  }

  @Delete('tasks/:id/links/:linkId')
  @ApiOperation({ summary: 'Remove an attached task link' })
  unlinkTasks(@Param('id') id: string, @Param('linkId') linkId: string) {
    return this.tasks.unlinkTasks(id, linkId);
  }

  /* ------------------------ YouTube-Style Comments ------------------------ */

  @Post('tasks/:id/comments')
  @ApiOperation({ summary: 'Add a top-level comment or threaded reply on a task' })
  @ApiBody({ type: AddCommentDto })
  addComment(@Param('id') id: string, @Body() dto: AddCommentDto) {
    return this.tasks.addComment(id, dto);
  }

  @Patch('comments/:commentId')
  @ApiOperation({ summary: 'Edit or pin/unpin a task comment' })
  @ApiBody({ type: UpdateCommentDto })
  updateComment(@Param('commentId') commentId: string, @Body() dto: UpdateCommentDto) {
    return this.tasks.updateComment(commentId, dto);
  }

  @Post('comments/:commentId/like')
  @ApiOperation({ summary: 'Toggle like on a comment by accountId or actorId' })
  @ApiBody({ type: ToggleCommentLikeDto })
  toggleCommentLike(@Param('commentId') commentId: string, @Body() dto: ToggleCommentLikeDto) {
    return this.tasks.toggleCommentLike(commentId, dto.accountId);
  }

  @Delete('comments/:commentId')
  @ApiOperation({ summary: 'Delete a comment (and its child replies)' })
  deleteComment(@Param('commentId') commentId: string) {
    return this.tasks.deleteComment(commentId);
  }

  /* ------------------- Seasons / Core Flows / TimeLines ------------------- */

  @Post('tasks/:id/sync-seasons')
  @ApiOperation({ summary: 'Sync task + todoList + media into Lemon Seasons via @lemon/seasons-neurons' })
  syncTaskSeasons(@Param('id') id: string) {
    return this.seasons.syncTaskToSeasons(id);
  }

  @Post('tasks/:id/bind-flow')
  @ApiOperation({ summary: 'Bind a lemon-core Flow ID/type/status to a task' })
  bindTaskFlow(
    @Param('id') id: string,
    @Body() body: { flowId?: string; flowType?: string; flowStatus?: string },
  ) {
    return this.flows.bindTaskFlow(id, body);
  }

  @Post('tasks/:id/share-timeline')
  @ApiOperation({ summary: 'Share a task snapshot onto a Lemon Universe TimeLine Board' })
  @ApiBody({ type: ShareTaskTimelineDto })
  shareTimeline(@Param('id') id: string, @Body() dto: ShareTaskTimelineDto) {
    return this.flows.shareTaskToTimeline(id, dto);
  }

  @Post('flows/ensure')
  @ApiOperation({ summary: 'Ensure Lemon Tasks reactive composite neuron in lemon-core' })
  ensureCoreFlows() {
    return this.flows.ensureTaskTrackerFlows();
  }

  @Post('flows/impulse')
  @ApiOperation({ summary: 'Trigger a lemon-core impulse to auto-complete matching reactive todoItems' })
  @ApiBody({ type: TriggerFlowImpulseDto })
  triggerFlowImpulse(@Body() dto: TriggerFlowImpulseDto) {
    return this.flows.triggerImpulse(dto);
  }
}
