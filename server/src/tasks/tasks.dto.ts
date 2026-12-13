import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
const TASK_KINDS = ['TASK', 'STORY', 'BUG', 'EPIC', 'FLOW_TASK'] as const;
const PERFORMER_ROLES = ['LEAD', 'PERFORMER', 'REVIEWER', 'OBSERVER'] as const;
const LINK_TYPES = ['SUBTASK', 'BLOCKS', 'BLOCKED_BY', 'RELATES_TO', 'DUPLICATES'] as const;

export class BoardColumnDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  color?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  order?: number;
}

export class CreateBoardDto {
  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  keyPrefix?: string;

  @ApiPropertyOptional({ type: [BoardColumnDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BoardColumnDto)
  columns?: BoardColumnDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  towerElement?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  seasonsStreamSlug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  seasonsFeedSlug?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  defaultFlowId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timelineBoardId?: string;
}

export class UpdateBoardDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ type: [BoardColumnDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BoardColumnDto)
  columns?: BoardColumnDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  towerElement?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  defaultFlowId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timelineBoardId?: string;
}

export class TaskTodoRewardDto {
  @ApiProperty({ example: 'WP' })
  @IsString()
  currency: string;

  @ApiProperty({ example: 150 })
  @IsNumber()
  @Min(0)
  amount: number;
}

export class TaskTodoItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  completed?: boolean;

  @ApiPropertyOptional({ enum: ['LOW', 'MEDIUM', 'HIGH'] })
  @IsOptional()
  @IsIn(['LOW', 'MEDIUM', 'HIGH'])
  priority?: 'LOW' | 'MEDIUM' | 'HIGH';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isReactive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  triggerType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  triggerDescription?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetFilter?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  author?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  assigneeAccountIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assigneeAccountId?: string;

  @ApiPropertyOptional({ type: [TaskTodoRewardDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskTodoRewardDto)
  rewards?: TaskTodoRewardDto[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  payoutTxIds?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  paidAt?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  economyPoolId?: string | null;
}

export class TaskMediaAttachmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mediaAssetId?: string;

  @ApiProperty()
  @IsString()
  url: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  thumbnailUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  filename?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mimeType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sizeBytes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  caption?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  kind?: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT';
}

export class PerformerAssignmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  accountId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  actorId?: string;

  @ApiPropertyOptional({ enum: PERFORMER_ROLES })
  @IsOptional()
  @IsIn(PERFORMER_ROLES)
  role?: (typeof PERFORMER_ROLES)[number];
}

export class CreateTaskDto {
  @ApiProperty()
  @IsString()
  boardId: string;

  @ApiProperty()
  @IsString()
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ enum: PRIORITIES })
  @IsOptional()
  @IsIn(PRIORITIES)
  priority?: (typeof PRIORITIES)[number];

  @ApiPropertyOptional({ enum: TASK_KINDS })
  @IsOptional()
  @IsIn(TASK_KINDS)
  taskKind?: (typeof TASK_KINDS)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reporterAccountId?: string;

  @ApiPropertyOptional({ type: [PerformerAssignmentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PerformerAssignmentDto)
  performers?: PerformerAssignmentDto[];

  @ApiPropertyOptional({ type: [TaskTodoItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskTodoItemDto)
  todoItems?: TaskTodoItemDto[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  tags?: string[];

  @ApiPropertyOptional({ type: [TaskMediaAttachmentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskMediaAttachmentDto)
  mediaAttachments?: TaskMediaAttachmentDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lemonCoreFlowId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  towerElement?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dueDate?: string;
}

export class UpdateTaskDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ enum: PRIORITIES })
  @IsOptional()
  @IsIn(PRIORITIES)
  priority?: (typeof PRIORITIES)[number];

  @ApiPropertyOptional({ enum: TASK_KINDS })
  @IsOptional()
  @IsIn(TASK_KINDS)
  taskKind?: (typeof TASK_KINDS)[number];

  @ApiPropertyOptional({ type: [TaskTodoItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskTodoItemDto)
  todoItems?: TaskTodoItemDto[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  tags?: string[];

  @ApiPropertyOptional({ type: [TaskMediaAttachmentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskMediaAttachmentDto)
  mediaAttachments?: TaskMediaAttachmentDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lemonCoreFlowId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lemonCoreFlowType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  lemonCoreFlowStatus?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  towerElement?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  dueDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}

export class ReorderTaskItemDto {
  @ApiProperty()
  @IsString()
  id: string;

  @ApiProperty()
  @IsString()
  status: string;

  @ApiProperty()
  @IsInt()
  @Min(0)
  position: number;
}

export class ReorderTasksDto {
  @ApiProperty({ type: [ReorderTaskItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReorderTaskItemDto)
  items: ReorderTaskItemDto[];
}

export class AddCommentDto {
  @ApiProperty()
  @IsString()
  authorAccountId: string;

  @ApiProperty()
  @IsString()
  body: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  parentCommentId?: string;

  @ApiPropertyOptional({ type: [TaskMediaAttachmentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TaskMediaAttachmentDto)
  mediaAttachments?: TaskMediaAttachmentDto[];
}

export class UpdateCommentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  body?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;
}

export class ToggleCommentLikeDto {
  @ApiProperty()
  @IsString()
  accountId: string;
}

export class CreateTaskLinkDto {
  @ApiProperty()
  @IsString()
  targetTaskId: string;

  @ApiProperty({ enum: LINK_TYPES })
  @IsIn(LINK_TYPES)
  linkType: (typeof LINK_TYPES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class BindAccountDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiProperty()
  @IsString()
  handle: string;

  @ApiProperty()
  @IsString()
  displayName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  actorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  profileId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  towerElement?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  avatarIcon?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  avatarImageUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  roleLabel?: string;
}

export class TriggerFlowImpulseDto {
  @ApiProperty()
  @IsString()
  triggerType: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  source?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  taskId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  flowId?: string;

  @ApiPropertyOptional()
  payload?: Record<string, unknown>;
}

export class ShareTaskTimelineDto {
  @ApiProperty()
  @IsString()
  boardId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  actorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  noteText?: string;
}

export class MigrateEconomyTasksDto {
  @ApiPropertyOptional({ description: 'Lemon Economy API URL (defaults to LEMON_ECONOMY_API_URL or http://127.0.0.1:3020/api)' })
  @IsOptional()
  @IsString()
  economyApiUrl?: string;

  @ApiPropertyOptional({ type: [Object], description: 'Optional explicit SpaceTask list to migrate without remote fetch' })
  @IsOptional()
  @IsArray()
  tasks?: Record<string, unknown>[];
}
