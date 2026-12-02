import { Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { TaskActivityEntryView } from '@lemon/tasks-sdk';
import { DatabaseService } from '../database/database.service';
import { TasksBusService } from './tasks-bus.service';
import {
  createSeededMemoryStore,
  mapActivityRow,
  MemoryTasksStore,
} from './tasks.store-helpers';

export interface ActivityEntryInput {
  taskId: string | null;
  boardId: string | null;
  actorAccountId: string | null;
  eventType: string;
  summary: string;
  payload: Record<string, unknown>;
}

export interface TaskMetaRef {
  id: string;
  boardId: string;
  key: string;
}

/**
 * Shared persistence context holding PostgreSQL access, in-memory fallback store,
 * event bus, and cross-domain activity logging helpers.
 */
@Injectable()
export class TasksStoreContext {
  readonly mem: MemoryTasksStore = createSeededMemoryStore();

  constructor(
    readonly db: DatabaseService,
    readonly bus: TasksBusService,
  ) {}

  async requireTaskMeta(taskIdOrKey: string): Promise<TaskMetaRef> {
    const key = taskIdOrKey.trim().toLowerCase();
    if (!this.db.isAvailable) {
      for (const t of this.mem.tasks.values()) {
        if (t.id.toLowerCase() === key || t.key.toLowerCase() === key) {
          return { id: t.id, boardId: t.boardId, key: t.key };
        }
      }
      throw new NotFoundException(`Task '${taskIdOrKey}' not found`);
    }
    const res = await this.db.query<{ id: string; board_id: string; task_key: string }>(
      `SELECT id, board_id, task_key FROM tasks WHERE LOWER(id) = $1 OR LOWER(task_key) = $1 LIMIT 1`,
      [key],
    );
    if (res.rows.length === 0) {
      throw new NotFoundException(`Task '${taskIdOrKey}' not found`);
    }
    const row = res.rows[0];
    return { id: row.id, boardId: row.board_id, key: row.task_key };
  }

  async listActivityForAccount(accountId: string): Promise<TaskActivityEntryView[]> {
    if (!this.db.isAvailable) {
      return this.mem.activity.filter((a) => a.actorAccountId === accountId).slice(0, 40);
    }
    const res = await this.db.query(
      `SELECT * FROM task_activity_log WHERE actor_account_id = $1 ORDER BY created_at DESC LIMIT 40`,
      [accountId],
    );
    return res.rows.map(mapActivityRow);
  }

  async recordActivity(entry: ActivityEntryInput): Promise<void> {
    const id = `act-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    if (!this.db.isAvailable) {
      this.mem.activity.unshift({ id, ...entry, createdAt: now });
      if (this.mem.activity.length > 300) this.mem.activity.length = 300;
      return;
    }
    await this.db.query(
      `INSERT INTO task_activity_log (id, task_id, board_id, actor_account_id, event_type, summary, payload)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`,
      [
        id,
        entry.taskId,
        entry.boardId,
        entry.actorAccountId,
        entry.eventType,
        entry.summary,
        JSON.stringify(entry.payload),
      ],
    );
  }
}
