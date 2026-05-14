# nestjs-kafka-opensearch

NestJS logging service with Kafka and OpenSearch — event-driven workflow logging with full-text search and PPL queries.

```
POST /logs ──▶ NestJS ──▶ Kafka ──▶ Consumer ──▶ OpenSearch ──▶ Dashboards
GET  /logs ◀── NestJS ◀──────────────── OpenSearch ◀─────────── :5601
```

## Quick Start

```bash
# 1. Start infrastructure
docker compose up -d kafka opensearch opensearch-dashboards

# 2. Start the app
npm install && npm run start:dev

# 3. Seed test data
npm run generate:logs
# or: ./scripts/seed-data.sh

# 4. Explore
open http://localhost:5601    # Dashboards (no login)
open http://localhost:3000     # API
```

## Ports

| Service | Port |
|---------|------|
| NestJS API | 3000 |
| Kafka | 9092 |
| OpenSearch | 9200 |
| Dashboards | 5601 |

## API

```bash
# Create log
curl -X POST http://localhost:3000/logs \
  -H "Content-Type: application/json" \
  -d '{"source_s":"payment-service","input_s":"{\"orderId\":\"ORD-001\"}","output_s":"{\"status\":\"ok\"}"}'

# Query logs
curl "http://localhost:3000/logs?source_s=payment-service"
curl "http://localhost:3000/logs?search=error"
```

## Log Schema

| Field | Description |
|-------|-------------|
| `source_s` | Which service/step produced this log |
| `input_s` | Input data (JSON string) |
| `output_s` | Output on success (JSON string) |
| `error_s` | Error message on failure |
| `exception_s` | Exception + stack trace on failure |
| `timestamp` | ISO 8601 timestamp |

## PPL Query Examples (use in Dashboards → Query Workbench)

```sql
-- All errors
source = workflow-logs | where error_s is not null

- By source
source = workflow-logs | where source_s = 'payment-service'

-- Count per source
source = workflow-logs | stats count() by source_s

-- Error rate per source
source = workflow-logs | eval status = if(error_s is not null, 'FAILED', 'OK') | stats count() by source_s, status
```

**Full documentation, PPL syntax guide, and API reference → [GUIDE.md](GUIDE.md)**