import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { CreateLogDto } from './dto/create-log.dto';
import { QueryLogDto } from './dto/query-log.dto';
import { LogEvent, LogSearchResult } from './interfaces/log-event.interface';
import { LoggingProducerService } from '../kafka/logging-producer.service';
import { OpenSearchService } from '../opensearch/opensearch.service';

@Injectable()
export class LogsService {
  constructor(
    private readonly producerService: LoggingProducerService,
    private readonly openSearchService: OpenSearchService,
  ) {}

  async createLog(dto: CreateLogDto): Promise<{ success: boolean; eventId: string }> {
    const eventId = uuidv4();
    const timestamp = new Date().toISOString();

    const logEvent: LogEvent = {
      eventId,
      source_s: dto.source_s,
      input_s: dto.input_s,
      output_s: dto.output_s,
      error_s: dto.error_s,
      exception_s: dto.exception_s,
      timestamp,
    };

    await this.producerService.sendLog(logEvent);

    return { success: true, eventId };
  }

  async queryLogs(query: QueryLogDto): Promise<LogSearchResult> {
    return this.openSearchService.searchLogs({
      source_s: query.source_s,
      input_s: query.input_s,
      output_s: query.output_s,
      error_s: query.error_s,
      from: query.from,
      to: query.to,
      search: query.search,
      page: query.page ? parseInt(query.page, 10) : undefined,
      size: query.size ? parseInt(query.size, 10) : undefined,
    });
  }

  async getLogsByWorkflowId(workflowId: string): Promise<LogSearchResult> {
    return this.openSearchService.getLogsByWorkflowId(workflowId);
  }
}