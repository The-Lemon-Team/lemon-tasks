import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { Readable } from 'stream';
import { MediaIntegrationService, UploadedBinaryFile } from './media-integration.service';

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.pdf': 'application/pdf',
};

@ApiTags('media')
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaIntegrationService) {}

  @Post('upload')
  @ApiOperation({ summary: 'Upload an image/video/doc attachment via @lemon/media-hub-neurons (with local fallback)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        folderPath: { type: 'string' },
        caption: { type: 'string' },
        tags: { type: 'string' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 20 * 1024 * 1024 } }))
  uploadFile(
    @UploadedFile() file: UploadedBinaryFile | undefined,
    @Body() body: Record<string, string | undefined>,
  ) {
    if (!file || !file.buffer || file.buffer.byteLength === 0) {
      throw new BadRequestException('File is required');
    }
    const tags = body?.tags
      ? body.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : undefined;
    return this.media.uploadAttachment(file, {
      folderPath: body?.folderPath,
      caption: body?.caption,
      tags,
    });
  }

  @Get('library')
  @ApiOperation({ summary: 'Browse task media assets from Lemon Media Hub' })
  listLibrary(@Query('folderPath') folderPath?: string) {
    return this.media.listLibraryAssets(folderPath);
  }

  @Get('local/:filename')
  @ApiOperation({ summary: 'Serve local fallback attachment when Media Hub was offline during upload' })
  async serveLocal(@Param('filename') filename: string, @Res() res: Response): Promise<void> {
    const filePath = this.media.getLocalMediaPath(filename);
    try {
      const stat = await fsPromises.stat(filePath);
      if (!stat.isFile()) throw new NotFoundException('File not found');
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
      res.setHeader('Content-Length', String(stat.size));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      fs.createReadStream(filePath).pipe(res);
    } catch {
      throw new NotFoundException(`Local file '${filename}' not found`);
    }
  }

  @Get(':id/file')
  @ApiOperation({ summary: 'Proxy asset binary stream from Lemon Media Hub' })
  async proxyFile(
    @Param('id') id: string,
    @Query('variant') variant: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const result = await this.media.fetchProxyFile(id, { variant });
    if (!result || !result.upstream.body) {
      throw new NotFoundException(`Media asset '${id}' unavailable`);
    }
    const ct = result.upstream.headers.get('content-type');
    if (ct) res.setHeader('Content-Type', ct);
    Readable.fromWeb(result.upstream.body as any).pipe(res);
  }
}
