import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as crypto from 'crypto';
import { TasksStreamEvent } from '@lemon/tasks-sdk';
import { connect, NatsConnection, StringCodec } from 'nats';
import { Observable, Subject } from 'rxjs';

/**
 * Local SSE event stream + NATS StackBus publisher (`lemon.lemon-tasks.<domain>.<event>`).
 */
@Injectable()
export class TasksBusService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TasksBusService.name);
  private readonly subject = new Subject<TasksStreamEvent>();
  private readonly codec = StringCodec();
  private nc: NatsConnection | null = null;

  get events$(): Observable<TasksStreamEvent> {
    return this.subject.asObservable();
  }

  async onModuleInit(): Promise<void> {
    const natsUrl = process.env.NATS_URL;
    if (!natsUrl) return;
    try {
      this.nc = await connect({ servers: natsUrl, timeout: 2500 });
      this.logger.log(`Connected Tasks NATS relay to ${natsUrl}`);
    } catch (err) {
      this.logger.warn(
        `NATS relay unavailable (${err instanceof Error ? err.message : String(err)}); running local SSE only.`,
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.nc) {
      await this.nc.close().catch(() => {});
      this.nc = null;
    }
  }

  emit(
    domain: TasksStreamEvent['domain'],
    event: string,
    payload: Record<string, unknown>,
    opts?: { boardId?: string | null; taskId?: string | null; actorId?: string | null },
  ): TasksStreamEvent {
    const packet: TasksStreamEvent = {
      eventId: crypto.randomUUID(),
      domain,
      event,
      boardId: opts?.boardId ?? null,
      taskId: opts?.taskId ?? null,
      actorId: opts?.actorId ?? null,
      payload,
      timestamp: new Date().toISOString(),
    };

    this.subject.next(packet);

    if (this.nc && !this.nc.isClosed()) {
      const topic = `lemon.lemon-tasks.${domain}.${event}`;
      const envelope = {
        eventId: packet.eventId,
        topic,
        projectSlug: 'lemon-tasks',
        domain,
        event,
        sourceApp: 'lemon-tasks',
        timestamp: packet.timestamp,
        tags: ['lemon-tasks', domain, event],
        payload,
      };
      try {
        this.nc.publish(topic, this.codec.encode(JSON.stringify(envelope)));
      } catch (err) {
        this.logger.debug(`NATS publish skipped: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    return packet;
  }
}
