import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { DatabaseService } from './database/database.service';
import { MediaIntegrationService } from './integrations/media-integration.service';
import { SeasonsIntegrationService } from './integrations/seasons-integration.service';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly db: DatabaseService,
    private readonly seasons: SeasonsIntegrationService,
    private readonly media: MediaIntegrationService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Health check for Lemon Tasks API and connected neurons' })
  async getHealth() {
    const [seasonsStatus, mediaStatus] = await Promise.all([
      this.seasons.getStatus(),
      this.media.getStatus(),
    ]);
    return {
      status: 'ok',
      service: 'lemon-tasks-api',
      dbConnected: this.db.isAvailable,
      seasons: seasonsStatus,
      mediaHub: mediaStatus,
      timestamp: new Date().toISOString(),
    };
  }
}
