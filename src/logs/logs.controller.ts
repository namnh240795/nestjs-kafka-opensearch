import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { LogsService } from './logs.service';
import { CreateLogDto } from './dto/create-log.dto';
import { QueryLogDto } from './dto/query-log.dto';

@Controller('logs')
export class LogsController {
  constructor(private readonly logsService: LogsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createLog(@Body() dto: CreateLogDto) {
    return this.logsService.createLog(dto);
  }

  @Get()
  async queryLogs(@Query() query: QueryLogDto) {
    return this.logsService.queryLogs(query);
  }

  @Get('workflow/:workflowId')
  async getLogsByWorkflowId(@Param('workflowId') workflowId: string) {
    return this.logsService.getLogsByWorkflowId(workflowId);
  }
}

@Controller('health')
export class HealthController {
  @Get()
  health() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}