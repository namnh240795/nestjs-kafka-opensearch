import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { Client } from '@opensearch-project/opensearch';
import {
  LogDocument,
  LogQuery,
  LogSearchResult,
} from '../logs/interfaces/log-event.interface';

@Injectable()
export class OpenSearchService implements OnModuleInit {
  private readonly logger = new Logger(OpenSearchService.name);
  private client!: Client;
  private readonly indexName = 'workflow-logs';

  async onModuleInit() {
    const node = process.env.OPENSEARCH_NODE || 'http://localhost:9200';
    this.client = new Client({ node });

    await this.createIndexIfNotExists();
  }

  private async createIndexIfNotExists() {
    const exists = await this.client.indices.exists({ index: this.indexName });

    if (!exists) {
      await this.client.indices.create({
        index: this.indexName,
        body: {
          mappings: {
            properties: {
              eventId: { type: 'keyword' },
              source_s: { type: 'text', fields: { keyword: { type: 'keyword', ignore_above: 256 } } },
              input_s: { type: 'text' },
              output_s: { type: 'text' },
              error_s: { type: 'text' },
              exception_s: { type: 'text' },
              timestamp: { type: 'date' },
            },
          },
        },
      });
      this.logger.log(`Created index: ${this.indexName}`);
    }
  }

  async indexLog(log: LogDocument): Promise<void> {
    await this.client.index({
      index: this.indexName,
      id: log.eventId,
      body: log,
      refresh: true,
    });
  }

  async searchLogs(query: LogQuery): Promise<LogSearchResult> {
    const must: Array<Record<string, unknown>> = [];
    const filter: Array<Record<string, unknown>> = [];

    if (query.source_s) {
      must.push({ match: { source_s: query.source_s } });
    }

    if (query.input_s) {
      must.push({ match: { input_s: query.input_s } });
    }

    if (query.output_s) {
      must.push({ match: { output_s: query.output_s } });
    }

    if (query.error_s) {
      must.push({ match: { error_s: query.error_s } });
    }

    if (query.from || query.to) {
      const range: Record<string, string> = {};
      if (query.from) range.gte = query.from;
      if (query.to) range.lte = query.to;
      filter.push({ range: { timestamp: range } });
    }

    if (query.search) {
      must.push({
        multi_match: {
          query: query.search,
          fields: ['source_s', 'input_s', 'output_s', 'error_s', 'exception_s'],
          fuzziness: 'AUTO',
        },
      });
    }

    const page = query.page ?? 1;
    const size = query.size ?? 20;
    const from = (page - 1) * size;

    const result = await this.client.search({
      index: this.indexName,
      body: {
        query: {
          bool: {
            must: must.length > 0 ? must : undefined,
            filter: filter.length > 0 ? filter : undefined,
          },
        },
        sort: [{ timestamp: { order: 'desc' } }],
        from,
        size,
      },
    });

    const hits = result.body.hits.hits;
    const total =
      typeof result.body.hits.total === 'number'
        ? result.body.hits.total
        : result.body.hits.total.value;

    return {
      logs: hits.map((hit: { _source: LogDocument }) => hit._source),
      total,
    };
  }

  async getLogsByWorkflowId(workflowId: string): Promise<LogSearchResult> {
    return this.searchLogs({ search: workflowId });
  }
}