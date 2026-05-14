import { Test, TestingModule } from '@nestjs/testing';
import { LogsService } from '../src/logs/logs.service';
import { LoggingProducerService } from '../src/kafka/logging-producer.service';
import { OpenSearchService } from '../src/opensearch/opensearch.service';
import { CreateLogDto } from '../src/logs/dto/create-log.dto';

describe('LogsService', () => {
  let service: LogsService;
  let producerService: jest.Mocked<LoggingProducerService>;
  let openSearchService: jest.Mocked<OpenSearchService>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LogsService,
        {
          provide: LoggingProducerService,
          useValue: {
            sendLog: jest.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: OpenSearchService,
          useValue: {
            searchLogs: jest.fn().mockResolvedValue({ logs: [], total: 0 }),
            getLogsByWorkflowId: jest.fn().mockResolvedValue({ logs: [], total: 0 }),
          },
        },
      ],
    }).compile();

    service = module.get<LogsService>(LogsService);
    producerService = module.get(LoggingProducerService);
    openSearchService = module.get(OpenSearchService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createLog', () => {
    it('should create a log and send to kafka', async () => {
      const dto: CreateLogDto = {
        source_s: 'step-1',
        input_s: '{"key":"value"}',
        output_s: '{"result":"success"}',
        error_s: undefined,
        exception_s: undefined,
      };

      const result = await service.createLog(dto);

      expect(result.success).toBe(true);
      expect(result.eventId).toBeDefined();
      expect(producerService.sendLog).toHaveBeenCalledWith(
        expect.objectContaining({
          source_s: 'step-1',
          input_s: '{"key":"value"}',
          output_s: '{"result":"success"}',
        }),
      );
    });
  });

  describe('queryLogs', () => {
    it('should query logs from openSearch', async () => {
      const mockLogs = [
        { eventId: '1', source_s: 'step-1', input_s: '{"key":"value"}', output_s: '{"result":"success"}', timestamp: '2024-01-01' },
      ];
      openSearchService.searchLogs.mockResolvedValue({ logs: mockLogs, total: 1 });

      const result = await service.queryLogs({ source_s: 'step-1' });

      expect(result.logs).toEqual(mockLogs);
      expect(result.total).toBe(1);
      expect(openSearchService.searchLogs).toHaveBeenCalled();
    });
  });

  describe('getLogsByWorkflowId', () => {
    it('should get logs by workflow id', async () => {
      const mockLogs = [
        { eventId: '1', source_s: 'step-1', input_s: '{"key":"value"}', output_s: '{"result":"success"}', timestamp: '2024-01-01' },
      ];
      openSearchService.getLogsByWorkflowId.mockResolvedValue({ logs: mockLogs, total: 1 });

      const result = await service.getLogsByWorkflowId('wf-123');

      expect(result.logs).toEqual(mockLogs);
      expect(openSearchService.getLogsByWorkflowId).toHaveBeenCalledWith('wf-123');
    });
  });
});