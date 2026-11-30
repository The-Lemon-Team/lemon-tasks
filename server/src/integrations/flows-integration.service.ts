import { Injectable, Logger } from '@nestjs/common';
import { CoreCombinatorClient } from '@lemon/core-combinator-sdk';
import { TaskDetailView } from '@lemon/tasks-sdk';
import { TasksBusService } from '../tasks/tasks-bus.service';
import { TasksService } from '../tasks/tasks.service';

@Injectable()
export class FlowsIntegrationService {
  private readonly logger = new Logger(FlowsIntegrationService.name);
  public readonly coreApiUrl: string;
  public readonly timelinesApiUrl: string;
  private readonly combinator: CoreCombinatorClient;

  constructor(
    private readonly tasksService: TasksService,
    private readonly bus: TasksBusService,
  ) {
    this.coreApiUrl = (process.env.LEMON_CORE_API_URL || 'http://127.0.0.1:3000/api').replace(/\/+$/, '');
    this.timelinesApiUrl = (process.env.LEMON_TIMELINES_API_URL || 'http://127.0.0.1:3010/api').replace(/\/+$/, '');
    this.combinator = new CoreCombinatorClient({
      baseUrl: this.coreApiUrl,
      projectSlug: 'lemon-tasks',
    });
  }

  async ensureTaskTrackerFlows(): Promise<{
    connected: boolean;
    coreApiUrl: string;
    neuronPath: string;
    flows?: Record<string, string | undefined>;
    error?: string;
  }> {
    try {
      const neuron = await this.combinator.neurons.ensureCompositeNeuron({
        name: 'Lemon Tasks Reactive Flows',
        path: 'tasks.tracker',
        flows: {
          context: {
            config: {
              service: 'lemon-tasks',
              capabilities: ['kanban', 'reactive-todos', 'comments', 'links', 'diary'],
            },
          },
          observer: {},
          timer: { intervalSeconds: 60 },
        },
      });
      return {
        connected: true,
        coreApiUrl: this.coreApiUrl,
        neuronPath: 'tasks.tracker',
        flows: {
          contextId: neuron.flows?.context?.id,
          observerId: neuron.flows?.observer?.id,
          timerId: neuron.flows?.timer?.id,
        },
      };
    } catch (err) {
      return {
        connected: false,
        coreApiUrl: this.coreApiUrl,
        neuronPath: 'tasks.tracker',
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async bindTaskFlow(
    taskId: string,
    input: { flowId?: string; flowType?: string; flowStatus?: string },
  ): Promise<TaskDetailView> {
    return this.tasksService.updateTask(taskId, {
      lemonCoreFlowId: input.flowId,
      lemonCoreFlowType: input.flowType || 'FSM',
      lemonCoreFlowStatus: input.flowStatus || 'ACTIVE',
    });
  }

  async triggerImpulse(input: {
    triggerType: string;
    taskId?: string;
    flowId?: string;
    source?: string;
    payload?: Record<string, unknown>;
  }) {
    const result = await this.tasksService.applyReactiveImpulse(input.triggerType, {
      taskId: input.taskId,
      flowId: input.flowId,
      source: input.source || 'lemon-core',
    });

    if (input.flowId) {
      try {
        await this.combinator.chronicle.emit(input.flowId, {
          eventType: input.triggerType,
          source: 'lemon-tasks',
          payload: { ...input.payload, matchedCount: result.matchedCount },
        });
      } catch (err) {
        this.logger.debug(`Core chronicle emit skipped: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return result;
  }

  async shareTaskToTimeline(
    taskId: string,
    input: { boardId: string; actorId?: string; noteText?: string },
  ): Promise<{
    shared: boolean;
    timelineBoardId: string;
    timelineNoteId: string | null;
    error?: string;
  }> {
    const task = await this.tasksService.getTask(taskId);
    const performerActor = input.actorId || task.performers[0]?.actorId || 'actor-antigravity-agent';
    const text =
      input.noteText?.trim() ||
      `[${task.key}] ${task.title} (${task.status} · ${task.priority})\n${task.description || ''}`.trim();

    try {
      const res = await fetch(`${this.timelinesApiUrl}/timelines/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          boardId: input.boardId,
          actorId: performerActor,
          type: 'action',
          title: `[${task.key}] ${task.title}`,
          text,
          tags: Array.from(new Set(['lemon-tasks', task.key.toLowerCase(), ...task.tags])),
        }),
        signal: AbortSignal.timeout(5000),
      });

      if (!res.ok) {
        const msg = await res.text();
        return { shared: false, timelineBoardId: input.boardId, timelineNoteId: null, error: msg };
      }

      const createdNote = (await res.json()) as { id?: string };
      const noteId = createdNote.id || null;
      if (noteId) {
        await this.tasksService.recordTimelineShare(task.id, input.boardId, noteId);
      }
      this.bus.emit('tasks', 'task_shared_timeline', {
        taskId: task.id,
        timelineBoardId: input.boardId,
        timelineNoteId: noteId,
      });
      return { shared: true, timelineBoardId: input.boardId, timelineNoteId: noteId };
    } catch (err) {
      return {
        shared: false,
        timelineBoardId: input.boardId,
        timelineNoteId: null,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }
}
