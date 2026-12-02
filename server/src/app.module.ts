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
import { TaskAccountsService } from './tasks/task-accounts.service';
import { TaskBoardsService } from './tasks/task-boards.service';
import { TaskCommentsService } from './tasks/task-comments.service';
import { TaskItemsService } from './tasks/task-items.service';
import { TaskMigrationService } from './tasks/task-migration.service';
import { TasksBusService } from './tasks/tasks-bus.service';
import { TasksStoreContext } from './tasks/tasks-store.context';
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
    TasksStoreContext,
    TaskAccountsService,
    TaskBoardsService,
    TaskCommentsService,
    TaskItemsService,
    TaskMigrationService,
    TasksService,
    SeasonsIntegrationService,
    MediaIntegrationService,
    FlowsIntegrationService,
    TasksMcpExecutor,
  ],
})
export class AppModule {}
