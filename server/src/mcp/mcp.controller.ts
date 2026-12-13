import { Body, Controller, Get, HttpCode, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { TASKS_MCP_TOOLS, TasksMcpExecutor } from './tasks-mcp.executor';

@ApiTags('mcp')
@Controller('mcp')
export class McpController {
  constructor(private readonly executor: TasksMcpExecutor) {}

  @Get('tools')
  @ApiOperation({ summary: 'List Lemon Tasks MCP tool contracts' })
  listTools() {
    return { tools: TASKS_MCP_TOOLS };
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({ summary: 'JSON-RPC 2.0 MCP endpoint for Lemon Tasks' })
  async handleRpc(
    @Body() body: { id?: unknown; method: string; params?: Record<string, any> },
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.executor.handleJsonRpc(body);
    if (result === null) {
      res.status(202);
      return;
    }
    return result;
  }
}
