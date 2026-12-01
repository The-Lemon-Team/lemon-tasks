import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BindAccountDto } from './tasks.dto';
import { TasksService } from './tasks.service';

@ApiTags('accounts')
@Controller('accounts')
export class AccountsController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  @ApiOperation({ summary: 'List all Task Tracker accounts (synced with @lemon/heroes-sdk & Lemon Heroes API)' })
  listAccounts() {
    return this.tasks.listAccounts();
  }

  @Post('sync-heroes')
  @ApiOperation({ summary: 'Force-sync all heroes from Lemon Heroes API / @lemon/heroes-sdk into Task Tracker accounts' })
  syncHeroes() {
    return this.tasks.syncHeroesFromSdk(true);
  }

  @Post('bind')
  @ApiOperation({ summary: 'Create or bind a character (actorId / profileId) to a Task Tracker account' })
  @ApiBody({ type: BindAccountDto })
  bindAccount(@Body() dto: BindAccountDto) {
    return this.tasks.bindAccount(dto);
  }

  @Get(':actorOrAccountId/diary')
  @ApiOperation({ summary: 'Get the Character Task Diary for /party/heroes (assigned tasks, comments, activity, stats)' })
  getCharacterDiary(@Param('actorOrAccountId') actorOrAccountId: string) {
    return this.tasks.getCharacterDiary(actorOrAccountId);
  }
}
