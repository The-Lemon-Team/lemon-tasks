import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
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
  @ApiOperation({ summary: 'JSON-RPC 2.0 MCP endpoint for Lemon Tasks' })
  handleRpc(@Body() body: { id?: unknown; method: string; params?: Record<string, any> }) {
    return this.executor.handleJsonRpc(body);
  }
}
