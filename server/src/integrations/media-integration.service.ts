import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { MediaLifecycleAxon } from '@lemon/media-hub-neurons';
import { TaskMediaAttachment } from '@lemon/tasks-sdk';

export interface UploadedBinaryFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

@Injectable()
export class MediaIntegrationService implements OnModuleDestroy {
  private readonly logger = new Logger(MediaIntegrationService.name);
  public readonly mediaHubUrl: string;
  private readonly mediaAxon: MediaLifecycleAxon;
  private readonly localDir: string;

  constructor() {
    this.mediaHubUrl = (process.env.LEMON_MEDIA_HUB_URL || 'http://127.0.0.1:3005').replace(/\/+$/, '');
    this.localDir = path.resolve(process.env.LEMON_TASKS_MEDIA_DIR || 'uploads/media');
    this.mediaAxon = new MediaLifecycleAxon({
      baseUrl: this.mediaHubUrl,
      token: process.env.LEMON_MEDIA_HUB_TOKEN?.trim() || undefined,
      apiKey: process.env.LEMON_MEDIA_HUB_API_KEY?.trim() || undefined,
      folderPath: 'tasks/boards',
      autoConnectSse: false,
    });
  }

  onModuleDestroy(): void {
    this.mediaAxon.stop();
  }

  async getStatus(): Promise<{ connected: boolean; mediaHubUrl: string }> {
    try {
      await this.mediaAxon.apiClient.health();
      return { connected: true, mediaHubUrl: this.mediaHubUrl };
    } catch {
      return { connected: false, mediaHubUrl: this.mediaHubUrl };
    }
  }

  getLocalMediaPath(filename: string): string {
    return path.join(this.localDir, path.basename(filename));
  }

  async uploadAttachment(
    file: UploadedBinaryFile,
    opts?: { folderPath?: string; caption?: string; tags?: string[] },
  ): Promise<TaskMediaAttachment & { source: 'MEDIA_HUB' | 'LOCAL_FALLBACK' }> {
    const folderPath = opts?.folderPath?.trim() || 'tasks/boards';
    const kind = this.inferKind(file.mimetype);

    try {
      const ingested = await this.mediaAxon.addMedia({
        file: file.buffer,
        filename: file.originalname || 'attachment.png',
        mimeType: file.mimetype || 'application/octet-stream',
        folderPath,
        title: opts?.caption,
        description: opts?.caption,
        tags: opts?.tags || ['lemon-tasks'],
        visibility: 'PUBLIC',
        waitForReady: false,
      });

      return {
        id: `media-${ingested.asset.id}`,
        mediaAssetId: ingested.asset.id,
        url: `/api/media/${ingested.asset.id}/file`,
        thumbnailUrl: `/api/media/${ingested.asset.id}/file`,
        filename: ingested.asset.filename || file.originalname,
        mimeType: ingested.asset.mimeType || file.mimetype,
        sizeBytes: ingested.asset.sizeBytes || file.size,
        caption: opts?.caption || ingested.asset.title || null,
        kind,
        source: 'MEDIA_HUB',
      };
    } catch (err) {
      this.logger.debug(
        `Media Hub offline, saving local fallback (${err instanceof Error ? err.message : String(err)})`,
      );
      await fs.mkdir(this.localDir, { recursive: true });
      const ext = path.extname(file.originalname || '') || '.bin';
      const safeName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}${ext}`;
      await fs.writeFile(path.join(this.localDir, safeName), file.buffer);
      return {
        id: `local-${safeName}`,
        mediaAssetId: null,
        url: `/api/media/local/${safeName}`,
        thumbnailUrl: `/api/media/local/${safeName}`,
        filename: file.originalname || safeName,
        mimeType: file.mimetype || 'application/octet-stream',
        sizeBytes: file.size || file.buffer.byteLength,
        caption: opts?.caption ?? null,
        kind,
        source: 'LOCAL_FALLBACK',
      };
    }
  }

  async fetchProxyFile(
    assetId: string,
    query: { variant?: string },
  ): Promise<{ upstream: globalThis.Response } | null> {
    try {
      const headers = this.mediaAxon.apiClient.getAuthHeaders();
      const qs = query.variant ? `?variant=${encodeURIComponent(query.variant)}` : '';
      const upstream = await fetch(
        `${this.mediaHubUrl}/api/assets/${encodeURIComponent(assetId)}/file${qs}`,
        { headers, signal: AbortSignal.timeout(10_000) },
      );
      if (!upstream.ok) return null;
      return { upstream };
    } catch {
      return null;
    }
  }

  async listLibraryAssets(folderPath?: string): Promise<{ connected: boolean; items: any[] }> {
    try {
      const res = await this.mediaAxon.apiClient.listAssets({
        folderPath: folderPath || 'tasks',
        limit: 40,
      });
      return { connected: true, items: res.items || [] };
    } catch {
      return { connected: false, items: [] };
    }
  }

  private inferKind(mime?: string): TaskMediaAttachment['kind'] {
    const clean = (mime || '').toLowerCase();
    if (clean.startsWith('video/')) return 'VIDEO';
    if (clean.startsWith('audio/')) return 'AUDIO';
    if (clean.startsWith('image/')) return 'IMAGE';
    return 'DOCUMENT';
  }
}
