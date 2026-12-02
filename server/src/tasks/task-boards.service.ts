import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  normalizeTowerElement,
  TaskBoardColumn,
  TaskBoardView,
  TOWER_BOARD_IDS,
} from '@lemon/tasks-sdk';
import { CreateBoardDto, UpdateBoardDto } from './tasks.dto';
import { DEFAULT_BOARD_COLUMNS, TOWER_BOARDS_SEED } from './tasks.seed';
import { mapBoardRow, toSlug } from './tasks.store-helpers';
import { TasksStoreContext } from './tasks-store.context';

/** Manages Task Tracker boards, tasklists (columns), and tower board resolution. */
@Injectable()
export class TaskBoardsService {
  constructor(private readonly ctx: TasksStoreContext) {}

  async listBoards(towerElement?: string): Promise<TaskBoardView[]> {
    const normalizedFilter = towerElement?.trim()
      ? normalizeTowerElement(towerElement) ?? towerElement.trim().toUpperCase()
      : null;

    let boards: TaskBoardView[];
    if (!this.ctx.db.isAvailable) {
      const counts = new Map<string, number>();
      for (const t of this.ctx.mem.tasks.values()) {
        counts.set(t.boardId, (counts.get(t.boardId) ?? 0) + 1);
      }
      boards = Array.from(this.ctx.mem.boards.values()).map((b) => ({
        ...b,
        tasksCount: counts.get(b.id) ?? 0,
      }));
    } else {
      const [boardsRes, countsRes] = await Promise.all([
        this.ctx.db.query(`SELECT * FROM task_boards ORDER BY created_at ASC`),
        this.ctx.db.query<{ board_id: string; cnt: string }>(
          `SELECT board_id, COUNT(*)::text AS cnt FROM tasks GROUP BY board_id`,
        ),
      ]);
      const counts = new Map<string, number>();
      for (const row of countsRes.rows) {
        counts.set(row.board_id, Number(row.cnt));
      }
      boards = boardsRes.rows.map((r) => mapBoardRow(r, counts.get(r.id) ?? 0));
    }

    if (!normalizedFilter) return boards;
    return boards.filter((b) => (b.towerElement || '').toUpperCase() === normalizedFilter);
  }

  async findBoardOrThrow(boardIdOrSlug: string): Promise<TaskBoardView> {
    const boards = await this.listBoards();
    const key = boardIdOrSlug.trim().toLowerCase();
    const board = boards.find((b) => b.id.toLowerCase() === key || b.slug.toLowerCase() === key);
    if (!board) throw new NotFoundException(`Board '${boardIdOrSlug}' not found`);
    return board;
  }

  async findTowerBoardIdOrThrow(towerElement: string): Promise<string> {
    const normalized = normalizeTowerElement(towerElement) ?? towerElement.trim().toUpperCase();
    const boards = await this.listBoards();
    const expectedId =
      normalized in TOWER_BOARD_IDS
        ? TOWER_BOARD_IDS[normalized as keyof typeof TOWER_BOARD_IDS]
        : null;
    const board =
      boards.find((b) => (b.towerElement || '').toUpperCase() === normalized) ??
      (expectedId ? boards.find((b) => b.id === expectedId) : undefined);
    if (!board) {
      throw new NotFoundException(`Board for tower '${towerElement}' not found`);
    }
    return board.id;
  }

  async ensureTowerBoards(): Promise<string[]> {
    const existing = await this.listBoards();
    const existingIds = new Set(existing.map((b) => b.id));
    const ensured: string[] = [];
    const now = new Date().toISOString();

    for (const b of TOWER_BOARDS_SEED) {
      if (existingIds.has(b.id)) continue;
      if (!this.ctx.db.isAvailable) {
        this.ctx.mem.boards.set(b.id, {
          ...b,
          columns: b.columns.map((c) => ({ ...c })),
          tasksCount: 0,
          createdAt: now,
          updatedAt: now,
        });
      } else {
        await this.ctx.db.query(
          `INSERT INTO task_boards
           (id, slug, title, description, key_prefix, columns, tower_element, seasons_stream_slug, seasons_feed_slug, default_flow_id, timeline_board_id)
           VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11)
           ON CONFLICT (id) DO NOTHING`,
          [
            b.id,
            b.slug,
            b.title,
            b.description,
            b.keyPrefix,
            JSON.stringify(b.columns),
            b.towerElement,
            b.seasonsStreamSlug,
            b.seasonsFeedSlug,
            b.defaultFlowId,
            b.timelineBoardId,
          ],
        );
      }
      ensured.push(b.id);
    }

    return ensured;
  }

  async createBoard(dto: CreateBoardDto): Promise<TaskBoardView> {
    const slug = toSlug(dto.slug || dto.title, `board-${Date.now()}`);
    const id = `board-${slug}`;
    const keyPrefix =
      (dto.keyPrefix?.trim() || slug.replace(/[^a-z0-9]/gi, '').slice(0, 3) || 'LT').toUpperCase();
    const columns =
      dto.columns && dto.columns.length > 0
        ? dto.columns.map((c, idx) => ({
            id: c.id.trim().toUpperCase(),
            title: c.title.trim(),
            color: c.color || 'slate',
            order: c.order ?? idx,
          }))
        : DEFAULT_BOARD_COLUMNS;
    const seasonsStreamSlug = dto.seasonsStreamSlug?.trim() || 'lemon-tasks';
    const seasonsFeedSlug = dto.seasonsFeedSlug?.trim() || `tasks-board-${slug}`;
    const now = new Date().toISOString();
    const normalizedTower = dto.towerElement?.trim()
      ? normalizeTowerElement(dto.towerElement) ?? dto.towerElement.trim().toUpperCase()
      : null;

    let created: TaskBoardView;
    if (!this.ctx.db.isAvailable) {
      if (this.ctx.mem.boards.has(id)) {
        throw new BadRequestException(`Board '${slug}' already exists`);
      }
      created = {
        id,
        slug,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        keyPrefix,
        columns,
        towerElement: normalizedTower,
        seasonsStreamSlug,
        seasonsFeedSlug,
        defaultFlowId: dto.defaultFlowId?.trim() || null,
        timelineBoardId: dto.timelineBoardId?.trim() || null,
        tasksCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      this.ctx.mem.boards.set(id, created);
    } else {
      const res = await this.ctx.db.query(
        `INSERT INTO task_boards
         (id, slug, title, description, key_prefix, columns, tower_element, seasons_stream_slug, seasons_feed_slug, default_flow_id, timeline_board_id)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10,$11)
         RETURNING *`,
        [
          id,
          slug,
          dto.title.trim(),
          dto.description?.trim() || null,
          keyPrefix,
          JSON.stringify(columns),
          normalizedTower,
          seasonsStreamSlug,
          seasonsFeedSlug,
          dto.defaultFlowId?.trim() || null,
          dto.timelineBoardId?.trim() || null,
        ],
      );
      created = mapBoardRow(res.rows[0], 0);
    }

    this.ctx.bus.emit('tasks', 'board_created', { board: created }, { boardId: created.id });
    return created;
  }

  async updateBoard(boardIdOrSlug: string, dto: UpdateBoardDto): Promise<TaskBoardView> {
    const existing = await this.findBoardOrThrow(boardIdOrSlug);
    const nextTitle = dto.title !== undefined ? dto.title.trim() || existing.title : existing.title;
    const nextDescription =
      dto.description !== undefined ? dto.description.trim() || null : existing.description;
    const nextColumns =
      dto.columns !== undefined ? this.normalizeBoardColumns(dto.columns) : existing.columns;
    const nextTower =
      dto.towerElement !== undefined
        ? dto.towerElement.trim().toUpperCase() || null
        : existing.towerElement;
    const nextDefaultFlow =
      dto.defaultFlowId !== undefined ? dto.defaultFlowId.trim() || null : existing.defaultFlowId;
    const nextTimelineBoard =
      dto.timelineBoardId !== undefined
        ? dto.timelineBoardId.trim() || null
        : existing.timelineBoardId;
    const validColumnIds = new Set(nextColumns.map((c) => c.id));
    const fallbackStatus = nextColumns[0].id;
    const now = new Date().toISOString();

    let updated: TaskBoardView;
    if (!this.ctx.db.isAvailable) {
      updated = {
        ...existing,
        title: nextTitle,
        description: nextDescription,
        columns: nextColumns,
        towerElement: nextTower,
        defaultFlowId: nextDefaultFlow,
        timelineBoardId: nextTimelineBoard,
        updatedAt: now,
      };
      this.ctx.mem.boards.set(existing.id, updated);

      if (dto.columns !== undefined) {
        for (const [taskId, task] of this.ctx.mem.tasks.entries()) {
          if (task.boardId === existing.id && !validColumnIds.has(task.status)) {
            this.ctx.mem.tasks.set(taskId, { ...task, status: fallbackStatus, updatedAt: now });
          }
        }
      }
    } else {
      const res = await this.ctx.db.query(
        `UPDATE task_boards
         SET title = $2,
             description = $3,
             columns = $4::jsonb,
             tower_element = $5,
             default_flow_id = $6,
             timeline_board_id = $7,
             updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          existing.id,
          nextTitle,
          nextDescription,
          JSON.stringify(nextColumns),
          nextTower,
          nextDefaultFlow,
          nextTimelineBoard,
        ],
      );
      if (dto.columns !== undefined) {
        const keepIds = Array.from(validColumnIds);
        await this.ctx.db.query(
          `UPDATE tasks
           SET status = $2, updated_at = NOW()
           WHERE board_id = $1 AND NOT (status = ANY($3::text[]))`,
          [existing.id, fallbackStatus, keepIds],
        );
      }
      updated = mapBoardRow(res.rows[0], existing.tasksCount);
    }

    this.ctx.bus.emit('tasks', 'board_updated', { board: updated }, { boardId: updated.id });
    return updated;
  }

  private normalizeBoardColumns(raw: NonNullable<UpdateBoardDto['columns']>): TaskBoardColumn[] {
    const allowedColors = new Set(['slate', 'sky', 'amber', 'indigo', 'emerald', 'rose']);
    const seen = new Set<string>();
    const normalized: TaskBoardColumn[] = [];
    for (let idx = 0; idx < raw.length; idx++) {
      const col = raw[idx];
      const title = col.title?.trim();
      if (!title) continue;
      let baseId = (col.id || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '');
      if (!baseId) {
        baseId = `LIST_${idx + 1}`;
      }
      let candidateId = baseId;
      let suffix = 2;
      while (seen.has(candidateId)) {
        candidateId = `${baseId}_${suffix++}`;
      }
      seen.add(candidateId);
      const color = col.color && allowedColors.has(col.color) ? col.color : 'slate';
      normalized.push({
        id: candidateId,
        title,
        color,
        order: normalized.length,
      });
    }
    if (normalized.length === 0) {
      throw new BadRequestException('Board must contain at least one tasklist column');
    }
    return normalized;
  }
}
