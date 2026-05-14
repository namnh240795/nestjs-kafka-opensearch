import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('E2E: Full Pipeline (NestJS -> Kafka -> OpenSearch)', () => {
  let app: INestApplication;

  const API_URL = process.env.API_URL || 'http://localhost:3000';
  const OS_URL = process.env.OPENSEARCH_NODE || 'http://localhost:9200';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    await new Promise((r) => setTimeout(r, 3000));
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Health Check', () => {
    it('GET /health should return ok', async () => {
      const res = await request(app.getHttpServer()).get('/health').expect(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.timestamp).toBeDefined();
    });
  });

  describe('Log Creation Flow (NestJS -> Kafka)', () => {
    it('POST /logs should create a log and return eventId', async () => {
      const res = await request(app.getHttpServer())
        .post('/logs')
        .send({
          source_s: 'e2e-test-service',
          input_s: JSON.stringify({ action: 'test', data: 42 }),
          output_s: JSON.stringify({ result: 'success' }),
        })
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.eventId).toBeDefined();
      expect(typeof res.body.eventId).toBe('string');
    });

    it('POST /logs should accept minimal payload', async () => {
      const res = await request(app.getHttpServer())
        .post('/logs')
        .send({ source_s: 'minimal-test' })
        .expect(201);

      expect(res.body.success).toBe(true);
    });

    it('POST /logs should accept error fields', async () => {
      const res = await request(app.getHttpServer())
        .post('/logs')
        .send({
          source_s: 'error-producer',
          input_s: JSON.stringify({ userId: 'USR-001' }),
          error_s: 'Division by zero',
          exception_s: 'ZeroDivisionError: Cannot divide by zero',
        })
        .expect(201);

      expect(res.body.success).toBe(true);
    });

    it('POST /logs should reject missing source_s', async () => {
      await request(app.getHttpServer())
        .post('/logs')
        .send({ input_s: 'test' })
        .expect(400);
    });
  });

  describe('Log Query Flow (OpenSearch -> NestJS)', () => {
    it('GET /logs should return paginated results', async () => {
      await new Promise((r) => setTimeout(r, 3000));

      const res = await request(app.getHttpServer())
        .get('/logs?size=10')
        .expect(200);

      expect(res.body.logs).toBeDefined();
      expect(Array.isArray(res.body.logs)).toBe(true);
      expect(typeof res.body.total).toBe('number');
    });

    it('GET /logs should filter by source_s', async () => {
      const res = await request(app.getHttpServer())
        .get('/logs?source_s=e2e-test-service&size=50')
        .expect(200);

      expect(res.body.logs).toBeDefined();
      if (res.body.logs.length > 0) {
        expect(res.body.logs.every((l: any) => l.source_s === 'e2e-test-service')).toBe(true);
      }
    });

    it('GET /logs should support full-text search', async () => {
      const res = await request(app.getHttpServer())
        .get('/logs?search=error&size=20')
        .expect(200);

      expect(res.body.logs).toBeDefined();
      expect(typeof res.body.total).toBe('number');
    });

    it('GET /logs should support pagination', async () => {
      const page1 = await request(app.getHttpServer())
        .get('/logs?page=1&size=2')
        .expect(200);

      const page2 = await request(app.getHttpServer())
        .get('/logs?page=2&size=2')
        .expect(200);

      expect(page1.body.logs).toBeDefined();
      expect(page2.body.logs).toBeDefined();
      expect(page1.body.total).toBe(page2.body.total);
    });
  });

  describe('Direct OpenSearch Verification', () => {
    it('OpenSearch cluster should be healthy', async () => {
      const res = await fetch(`${OS_URL}/_cluster/health`);
      const data = await res.json();
      expect(['green', 'yellow']).toContain(data.status);
    });

    it('workflow-logs index should exist and contain documents', async () => {
      const res = await fetch(`${OS_URL}/workflow-logs/_count`);
      const data = await res.json();
      expect(data.count).toBeGreaterThan(0);
    }, 10000);

    it('should find e2e test logs in OpenSearch', async () => {
      const res = await fetch(`${OS_URL}/workflow-logs/_search`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: { term: { source_s: 'e2e-test-service' } },
          size: 5,
        }),
      });
      const data = await res.json();
      expect(data.hits.total.value).toBeGreaterThan(0);
    }, 10000);
  });
});