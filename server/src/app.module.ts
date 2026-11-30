import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module';
import { HealthController } from './health.controller';
import { FlowsIntegrationService } from './integrations/flows-integration.service';
import { MediaIntegrationService } from './integrations/media-integration.service';
import { MediaController } from './integrations/media.controller';
import { SeasonsIntegrationService } from './integrations/seasons-integration.service';
import { McpController } from './mcp/mcp.controller';
import { TasksMcpExecutor } from './mcp/tasks-mcp.executor';
import { AccountsController } from './tasks/accounts.controller';
import { TasksBusService } from './tasks/tasks-bus.service';
import { TasksController } from './tasks/tasks.controller';
import { TasksService } from './tasks/tasks.service';

@Module({
  imports: [DatabaseModule],
  controllers: [
    HealthController,
    TasksController,
    AccountsController,
    MediaController,
    McpController,
  ],
  providers: [
    TasksBusService,
    TasksService,
    SeasonsIntegrationService,
    MediaIntegrationService,
    FlowsIntegrationService,
    TasksMcpExecutor,
  ],
})
export class AppModule {}
