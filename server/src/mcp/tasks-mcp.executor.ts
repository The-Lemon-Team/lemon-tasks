import { Injectable } from '@nestjs/common';
import { TaskLinkType, TaskPerformerRole } from '@lemon/tasks-sdk';
import { FlowsIntegrationService } from '../integrations/flows-integration.service';
import { SeasonsIntegrationService } from '../integrations/seasons-integration.service';
import { TasksService } from '../tasks/tasks.service';

export const TASKS_MCP_TOOLS = [
  {
    name: 'tasks_list_boards',
    description: 'List all Task Tracker boards (Trello/Jira-style boards), optionally filtered by towerElement.',
    inputSchema: {
      type: 'object',
      properties: {
        towerElement: { type: 'string' },
      },
    },
  },
  {
    name: 'tasks_get_tower_board',
    description: 'Get the full board workspace attached to a Tower (GENESIS, FIRE, WATER, AIR/WIND, EARTH).',
    inputSchema: {
      type: 'object',
      properties: {
        towerElement: { type: 'string' },
      },
      required: ['towerElement'],
    },
  },
  {
    name: 'tasks_migrate_from_economy',
    description: 'Idempotently migrate SpaceTask bounties from Lemon Economy into the 5 Tower/Issuer boards.',
    inputSchema: {
      type: 'object',
      properties: {
        economyApiUrl: { type: 'string' },
        tasks: { type: 'array', items: { type: 'object' } },
      },
    },
  },
  {
    name: 'tasks_create_board',
    description: 'Create a new Task Tracker board.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        slug: { type: 'string' },
        description: { type: 'string' },
        keyPrefix: { type: 'string' },
        towerElement: { type: 'string' },
        timelineBoardId: { type: 'string' },
      },
      required: ['title'],
    },
  },
  {
    name: 'tasks_list_tasks',
    description: 'List tasks with optional boardId, status, performerActorId, towerElement, or search.',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        status: { type: 'string' },
        performerActorId: { type: 'string' },
        towerElement: { type: 'string' },
        search: { type: 'string' },
      },
    },
  },
  {
    name: 'tasks_get_task',
    description: 'Get full task detail by ID or key (e.g. LT-1), including performers, links, todos, and YouTube-style comments.',
    inputSchema: {
      type: 'object',
      properties: { taskIdOrKey: { type: 'string' } },
      required: ['taskIdOrKey'],
    },
  },
  {
    name: 'tasks_create_task',
    description: 'Create a new task on a board with optional performers, checklist items, and tags.',
    inputSchema: {
      type: 'object',
      properties: {
        boardId: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        status: { type: 'string' },
        priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
        taskKind: { type: 'string', enum: ['TASK', 'STORY', 'BUG', 'EPIC', 'FLOW_TASK'] },
        reporterAccountId: { type: 'string' },
        performers: { type: 'array', items: { type: 'object' } },
        todoItems: { type: 'array', items: { type: 'object' } },
        tags: { type: 'array', items: { type: 'string' } },
      },
      required: ['boardId', 'title'],
    },
  },
  {
    name: 'tasks_update_task',
    description: 'Update task title, description, status, priority, taskKind, todoItems, tags, mediaAttachments, dueDate, or towerElement.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string' },
        title: { type: 'string' },
        description: { type: 'string' },
        status: { type: 'string' },
        priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
        taskKind: { type: 'string', enum: ['TASK', 'STORY', 'BUG', 'EPIC', 'FLOW_TASK'] },
        todoItems: { type: 'array', items: { type: 'object' } },
        tags: { type: 'array', items: { type: 'string' } },
        mediaAttachments: { type: 'array', items: { type: 'object' } },
        dueDate: { type: 'string' },
        towerElement: { type: 'string' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'tasks_delete_task',
    description: 'Delete a task by ID or key.',
    inputSchema: {
      type: 'object',
      properties: { taskId: { type: 'string' } },
      required: ['taskId'],
    },
  },
  {
    name: 'tasks_assign_performer',
    description: 'Attach a hero/account performer to a task.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string' },
        accountId: { type: 'string' },
        actorId: { type: 'string' },
        role: { type: 'string', enum: ['LEAD', 'PERFORMER', 'REVIEWER', 'OBSERVER'] },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'tasks_add_comment',
    description: 'Add a top-level YouTube-style comment or threaded reply to a task.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string' },
        authorAccountId: { type: 'string' },
        body: { type: 'string' },
        parentCommentId: { type: 'string' },
      },
      required: ['taskId', 'authorAccountId', 'body'],
    },
  },
  {
    name: 'tasks_like_comment',
    description: 'Toggle a like on a task comment from an account or actorId.',
    inputSchema: {
      type: 'object',
      properties: {
        commentId: { type: 'string' },
        accountId: { type: 'string' },
      },
      required: ['commentId', 'accountId'],
    },
  },
  {
    name: 'tasks_link_tasks',
    description: 'Attach another task (SUBTASK, BLOCKS, BLOCKED_BY, RELATES_TO, DUPLICATES).',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string' },
        targetTaskId: { type: 'string' },
        linkType: { type: 'string', enum: ['SUBTASK', 'BLOCKS', 'BLOCKED_BY', 'RELATES_TO', 'DUPLICATES'] },
        note: { type: 'string' },
      },
      required: ['taskId', 'targetTaskId', 'linkType'],
    },
  },
  {
    name: 'tasks_toggle_todo',
    description: 'Toggle a checklist / reactive todo item on a task.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string' },
        todoId: { type: 'string' },
        completedBy: { type: 'string' },
      },
      required: ['taskId', 'todoId'],
    },
  },
  {
    name: 'tasks_bind_account',
    description: 'Create or bind a character (actorId / profileId) to a Task Tracker account.',
    inputSchema: {
      type: 'object',
      properties: {
        handle: { type: 'string' },
        displayName: { type: 'string' },
        actorId: { type: 'string' },
        profileId: { type: 'string' },
        towerElement: { type: 'string' },
        roleLabel: { type: 'string' },
      },
      required: ['handle', 'displayName'],
    },
  },
  {
    name: 'tasks_get_character_diary',
    description: 'Get a character task diary (/party/heroes) by actorId or accountId.',
    inputSchema: {
      type: 'object',
      properties: { actorOrAccountId: { type: 'string' } },
      required: ['actorOrAccountId'],
    },
  },
  {
    name: 'tasks_sync_seasons',
    description: 'Sync a task into Lemon Seasons via @lemon/seasons-neurons for feed-app overview.',
    inputSchema: {
      type: 'object',
      properties: { taskId: { type: 'string' } },
      required: ['taskId'],
    },
  },
  {
    name: 'tasks_share_timeline',
    description: 'Share a task snapshot onto a Lemon Universe TimeLine Board.',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string' },
        boardId: { type: 'string' },
        actorId: { type: 'string' },
        noteText: { type: 'string' },
      },
      required: ['taskId', 'boardId'],
    },
  },
  {
    name: 'tasks_trigger_flow_impulse',
    description: 'Emit a lemon-core reactive impulse to auto-complete matching reactive todo items.',
    inputSchema: {
      type: 'object',
      properties: {
        triggerType: { type: 'string' },
        taskId: { type: 'string' },
        flowId: { type: 'string' },
        source: { type: 'string' },
      },
      required: ['triggerType'],
    },
  },
];

@Injectable()
export class TasksMcpExecutor {
  constructor(
    private readonly tasks: TasksService,
    private readonly seasons: SeasonsIntegrationService,
    private readonly flows: FlowsIntegrationService,
  ) {}

  async handleJsonRpc(body: { id?: unknown; method: string; params?: Record<string, any> }) {
    const isNotification =
      body?.id === undefined && typeof body?.method === 'string' && body.method.startsWith('notifications/');
    if (isNotification || (body?.id === undefined && typeof body?.method === 'string' && body.method === 'initialized')) {
      return null;
    }

    const id = body?.id ?? null;
    try {
      switch (body?.method) {
        case 'initialize': {
          const requestedVersion = String(body?.params?.protocolVersion ?? '');
          const protocolVersion =
            requestedVersion === '2025-03-26' || requestedVersion === '2024-11-05'
              ? requestedVersion
              : '2024-11-05';
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion,
              capabilities: { tools: {} },
              serverInfo: { name: 'lemon-tasks-mcp', version: '0.1.0' },
            },
          };
        }
        case 'ping':
          return { jsonrpc: '2.0', id, result: {} };
        case 'tools/list':
          return { jsonrpc: '2.0', id, result: { tools: TASKS_MCP_TOOLS } };
        case 'tools/call': {
          const name = String(body.params?.name || '');
          const args = (body.params?.arguments ?? {}) as Record<string, any>;
          const data = await this.executeTool(name, args);
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
              structuredContent: data,
            },
          };
        }
        default:
          if (body?.id === undefined) return null;
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Method not found: ${body?.method}` },
          };
      }
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
      };
    }
  }

  async executeTool(name: string, args: Record<string, any>): Promise<unknown> {
    switch (name) {
      case 'tasks_list_boards':
        return this.tasks.listBoards(args.towerElement);
      case 'tasks_get_tower_board':
        return this.tasks.getBoardByTower(String(args.towerElement));
      case 'tasks_migrate_from_economy':
        return this.tasks.migrateSpaceTasks({
          economyApiUrl: args.economyApiUrl,
          tasks: args.tasks,
        });
      case 'tasks_create_board':
        return this.tasks.createBoard(args as any);
      case 'tasks_list_tasks':
        return this.tasks.listTasks(args as any);
      case 'tasks_get_task':
        return this.tasks.getTask(String(args.taskIdOrKey));
      case 'tasks_create_task': {
        const created = await this.tasks.createTask(args as any);
        void this.seasons.syncTaskToSeasons(created);
        return created;
      }
      case 'tasks_update_task': {
        const { taskId, ...patch } = args;
        return this.tasks.updateTask(String(taskId), patch as any);
      }
      case 'tasks_delete_task':
        return this.tasks.deleteTask(String(args.taskId));
      case 'tasks_assign_performer':
        return this.tasks.assignPerformer(String(args.taskId), {
          accountId: args.accountId,
          actorId: args.actorId,
          role: args.role as TaskPerformerRole,
        });
      case 'tasks_add_comment':
        return this.tasks.addComment(String(args.taskId), {
          authorAccountId: String(args.authorAccountId),
          body: String(args.body),
          parentCommentId: args.parentCommentId,
        });
      case 'tasks_like_comment':
        return this.tasks.toggleCommentLike(String(args.commentId), String(args.accountId));
      case 'tasks_link_tasks':
        return this.tasks.linkTasks(String(args.taskId), {
          targetTaskId: String(args.targetTaskId),
          linkType: args.linkType as TaskLinkType,
          note: args.note,
        });
      case 'tasks_toggle_todo':
        return this.tasks.toggleTodoItem(String(args.taskId), String(args.todoId), args.completedBy);
      case 'tasks_bind_account':
        return this.tasks.bindAccount(args as any);
      case 'tasks_get_character_diary':
        return this.tasks.getCharacterDiary(String(args.actorOrAccountId));
      case 'tasks_sync_seasons':
        return this.seasons.syncTaskToSeasons(String(args.taskId));
      case 'tasks_share_timeline':
        return this.flows.shareTaskToTimeline(String(args.taskId), {
          boardId: String(args.boardId),
          actorId: args.actorId,
          noteText: args.noteText,
        });
      case 'tasks_trigger_flow_impulse':
        return this.flows.triggerImpulse({
          triggerType: String(args.triggerType),
          taskId: args.taskId,
          flowId: args.flowId,
          source: args.source,
        });
      default:
        throw new Error(`Unknown MCP tool: ${name}`);
    }
  }
}
