import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { HeroesApiClient } from '@lemon/heroes-sdk';
import { TaskPerformerRole, TaskTrackerAccountView } from '@lemon/tasks-sdk';
import { BindAccountDto } from './tasks.dto';
import { mapHeroDtoToTaskAccount } from './tasks.seed';
import { mapAccountRow, toSlug } from './tasks.store-helpers';
import { TasksStoreContext } from './tasks-store.context';

/** Manages Task Tracker hero/user accounts, @lemon/heroes-sdk sync, and account binding. */
@Injectable()
export class TaskAccountsService {
  private readonly logger = new Logger(TaskAccountsService.name);
  private readonly heroesClient = new HeroesApiClient({
    baseUrl: process.env.LEMON_HEROES_API_URL || 'http://127.0.0.1:3050/api',
    timeoutMs: 1500,
    fallbackToSeeds: true,
  });
  private lastHeroSyncAt = 0;
  private heroSyncPromise: Promise<void> | null = null;

  constructor(private readonly ctx: TasksStoreContext) {}

  async syncHeroesFromSdk(force = false): Promise<TaskTrackerAccountView[]> {
    const nowMs = Date.now();
    if (!force && nowMs - this.lastHeroSyncAt < 30_000) {
      return this.readAccountsFromStore();
    }
    if (!this.heroSyncPromise) {
      this.heroSyncPromise = this.runHeroSync();
    }
    await this.heroSyncPromise;
    return this.readAccountsFromStore();
  }

  private async runHeroSync(): Promise<void> {
    try {
      const heroes = await this.heroesClient.listHeroes();
      const nowIso = new Date().toISOString();
      const activeActorIds = new Set<string>();
      for (const hero of heroes) {
        activeActorIds.add(hero.id);
        const mapped = mapHeroDtoToTaskAccount(hero);
        if (!this.ctx.db.isAvailable) {
          this.upsertMemoryHeroAccount(mapped, nowIso);
        } else {
          await this.upsertDbHeroAccount(mapped);
        }
      }
      // Mark hero accounts absent from active Lemon Heroes list as archived (HPB-16)
      if (activeActorIds.size > 0 && this.ctx.db.isAvailable) {
        await this.ctx.db.query(
          `UPDATE task_tracker_accounts
           SET is_archived = CASE
             WHEN actor_id = ANY($1::text[]) THEN FALSE
             WHEN actor_id LIKE 'actor-%' AND actor_id <> 'actor-master-ai' THEN TRUE
             ELSE is_archived
           END,
           updated_at = NOW()
           WHERE actor_id IS NOT NULL`,
          [Array.from(activeActorIds)],
        );
      }
      this.lastHeroSyncAt = Date.now();
    } catch (err) {
      this.logger.debug(
        `Heroes SDK sync skipped: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      this.heroSyncPromise = null;
    }
  }

  private upsertMemoryHeroAccount(
    mapped: ReturnType<typeof mapHeroDtoToTaskAccount>,
    nowIso: string,
  ): void {
    const existing =
      this.ctx.mem.accounts.get(mapped.id) ??
      Array.from(this.ctx.mem.accounts.values()).find(
        (a) => a.actorId && a.actorId === mapped.actorId,
      );
    if (!existing) {
      this.ctx.mem.accounts.set(mapped.id, {
        ...mapped,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      return;
    }
    this.ctx.mem.accounts.set(existing.id, {
      ...existing,
      avatarIcon: mapped.avatarIcon || existing.avatarIcon,
      avatarImageUrl: mapped.avatarImageUrl || existing.avatarImageUrl,
      towerElement: existing.towerElement || mapped.towerElement,
      roleLabel: existing.roleLabel || mapped.roleLabel,
    });
  }

  private async upsertDbHeroAccount(
    mapped: ReturnType<typeof mapHeroDtoToTaskAccount>,
  ): Promise<void> {
    await this.ctx.db.query(
      `INSERT INTO task_tracker_accounts
       (id, handle, display_name, actor_id, profile_id, tower_element, avatar_icon, avatar_image_url, role_label, seasons_stream_slug, seasons_feed_slug)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (id) DO UPDATE SET
         avatar_icon = COALESCE(NULLIF(EXCLUDED.avatar_icon, ''), task_tracker_accounts.avatar_icon),
         avatar_image_url = COALESCE(NULLIF(EXCLUDED.avatar_image_url, ''), task_tracker_accounts.avatar_image_url),
         tower_element = COALESCE(EXCLUDED.tower_element, task_tracker_accounts.tower_element),
         role_label = COALESCE(NULLIF(task_tracker_accounts.role_label, ''), EXCLUDED.role_label)`,
      [
        mapped.id,
        mapped.handle,
        mapped.displayName,
        mapped.actorId,
        mapped.profileId,
        mapped.towerElement,
        mapped.avatarIcon,
        mapped.avatarImageUrl,
        mapped.roleLabel,
        mapped.seasonsStreamSlug,
        mapped.seasonsFeedSlug,
      ],
    );
  }

  async readAccountsFromStore(includeArchived = false): Promise<TaskTrackerAccountView[]> {
    if (!this.ctx.db.isAvailable) {
      return Array.from(this.ctx.mem.accounts.values()).sort((a, b) =>
        a.displayName.localeCompare(b.displayName, 'ru'),
      );
    }
    const res = await this.ctx.db.query(
      includeArchived
        ? `SELECT * FROM task_tracker_accounts ORDER BY display_name ASC`
        : `SELECT * FROM task_tracker_accounts WHERE COALESCE(is_archived, FALSE) = FALSE ORDER BY display_name ASC`,
    );
    return res.rows.map(mapAccountRow);
  }

  async listAccounts(includeArchived = false): Promise<TaskTrackerAccountView[]> {
    if (process.env.LEMON_HEROES_SYNC !== 'false') {
      await this.syncHeroesFromSdk(false);
    }
    return this.readAccountsFromStore(includeArchived);
  }

  async resolveAccount(idOrActorOrHandle: string): Promise<TaskTrackerAccountView> {
    const accounts = await this.listAccounts(true);
    const key = idOrActorOrHandle.trim().toLowerCase();
    const found = accounts.find(
      (a) =>
        a.id.toLowerCase() === key ||
        a.handle.toLowerCase() === key ||
        (a.actorId && a.actorId.toLowerCase() === key) ||
        (a.profileId && a.profileId.toLowerCase() === key),
    );
    if (!found) {
      throw new NotFoundException(`Task tracker account '${idOrActorOrHandle}' not found`);
    }
    return found;
  }

  async bindAccount(dto: BindAccountDto): Promise<TaskTrackerAccountView> {
    const cleanHandle = toSlug(dto.handle, `user-${Date.now()}`);
    const id =
      dto.id?.trim() ||
      (dto.actorId ? `acc-task-${dto.actorId.replace(/^actor-/, '')}` : `acc-${cleanHandle}`);
    const seasonsFeedSlug = dto.actorId
      ? `tasks-diary-${toSlug(dto.actorId)}`
      : `tasks-diary-${cleanHandle}`;
    const now = new Date().toISOString();

    let saved: TaskTrackerAccountView;
    if (!this.ctx.db.isAvailable) {
      const existing = this.ctx.mem.accounts.get(id);
      saved = {
        id,
        handle: cleanHandle,
        displayName: dto.displayName.trim(),
        actorId: dto.actorId?.trim() || existing?.actorId || null,
        profileId: dto.profileId?.trim() || existing?.profileId || null,
        towerElement: dto.towerElement?.trim().toUpperCase() || existing?.towerElement || null,
        avatarIcon: dto.avatarIcon?.trim() || existing?.avatarIcon || null,
        avatarImageUrl: dto.avatarImageUrl?.trim() || existing?.avatarImageUrl || null,
        roleLabel: dto.roleLabel?.trim() || existing?.roleLabel || null,
        seasonsStreamSlug: 'lemon-tasks',
        seasonsFeedSlug,
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      this.ctx.mem.accounts.set(id, saved);
    } else {
      const res = await this.ctx.db.query(
        `INSERT INTO task_tracker_accounts
         (id, handle, display_name, actor_id, profile_id, tower_element, avatar_icon, avatar_image_url, role_label, seasons_stream_slug, seasons_feed_slug)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'lemon-tasks',$10)
         ON CONFLICT (id) DO UPDATE SET
           handle = EXCLUDED.handle,
           display_name = EXCLUDED.display_name,
           actor_id = COALESCE(EXCLUDED.actor_id, task_tracker_accounts.actor_id),
           profile_id = COALESCE(EXCLUDED.profile_id, task_tracker_accounts.profile_id),
           tower_element = COALESCE(EXCLUDED.tower_element, task_tracker_accounts.tower_element),
           avatar_icon = COALESCE(EXCLUDED.avatar_icon, task_tracker_accounts.avatar_icon),
           avatar_image_url = COALESCE(EXCLUDED.avatar_image_url, task_tracker_accounts.avatar_image_url),
           role_label = COALESCE(EXCLUDED.role_label, task_tracker_accounts.role_label),
           updated_at = NOW()
         RETURNING *`,
        [
          id,
          cleanHandle,
          dto.displayName.trim(),
          dto.actorId?.trim() || null,
          dto.profileId?.trim() || null,
          dto.towerElement?.trim().toUpperCase() || null,
          dto.avatarIcon?.trim() || null,
          dto.avatarImageUrl?.trim() || null,
          dto.roleLabel?.trim() || null,
          seasonsFeedSlug,
        ],
      );
      saved = mapAccountRow(res.rows[0]);
    }

    this.ctx.bus.emit('accounts', 'account_bound', { account: saved }, { actorId: saved.actorId });
    return saved;
  }

  async resolvePerformerInputs(
    inputs: Array<{ accountId?: string; actorId?: string; role?: TaskPerformerRole }>,
  ): Promise<Array<{ accountId: string; role: TaskPerformerRole }>> {
    const out: Array<{ accountId: string; role: TaskPerformerRole }> = [];
    const seen = new Set<string>();
    for (const item of inputs) {
      const ref = item.accountId || item.actorId;
      if (!ref) continue;
      const account = await this.resolveAccount(ref);
      if (seen.has(account.id)) continue;
      seen.add(account.id);
      out.push({ accountId: account.id, role: item.role ?? 'PERFORMER' });
    }
    return out;
  }
}
