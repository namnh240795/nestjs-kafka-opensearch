# NestJS Kafka + OpenSearch Logging Service

## Project Overview
- **Project Name**: nestjs-logging-service
- **Type**: NestJS backend service with event-driven architecture
- **Core Functionality**: Workflow logging service that sends logs to Kafka, consumes them via Kafka consumer, and stores/query logs via OpenSearch
- **Target Users**: Developers needing centralized logging with query capabilities

## Architecture

```
┌─────────────┐     ┌─────────┐     ┌──────────────┐     ┌────────────┐
│ NestJS API  │────▶│  Kafka  │────▶│ Kafka        │────▶│ OpenSearch │
│ (Producer)  │     │         │     │ (Consumer)   │     │ (Storage)  │
└─────────────┘     └─────────┘     └──────────────┘     └────────────┘
```

## Infrastructure (Docker Compose)

### Services
1. **Kafka** (KRaft mode - no Zookeeper)
   - Kafka broker on port 9092
   - Topic: `workflow-logs`

2. **OpenSearch**
   - Single node cluster on port 9200
   - Index: `workflow-logs`
   - Security disabled for development

3. **NestJS App**
   - Port 3000

## Functionality Specification

### 1. Logging Workflow API
- [x] `POST /logs` - Create a new workflow log entry
  - Body: `{ workflowId, step, level, message, metadata? }`
  - Sends event to Kafka topic `workflow-logs`
  - Returns: `{ success: true, eventId }`

- [x] `GET /logs` - Query logs from OpenSearch
  - Query params: `workflowId`, `level`, `from`, `to`, `search` (full-text)
  - Returns: `{ logs: [...], total }`

- [x] `GET /logs/:workflowId` - Get all logs for a specific workflow
  - Returns: `{ logs: [...], total }`

- [x] `GET /health` - Health check endpoint

### 2. Kafka Producer (NestJS Service)
- [x] `LoggingProducerService`
  - `sendLog(log: LogEvent)` - Sends log event to Kafka topic
  - Generates UUID for each event
  - Adds timestamp automatically

### 3. Kafka Consumer (NestJS Service)
- [x] `LoggingConsumerService`
  - Subscribes to `workflow-logs` topic
  - Processes messages and indexes to OpenSearch
  - Handles errors gracefully with retry logic

### 4. OpenSearch Service
- [x] `OpenSearchService`
  - `indexLog(log: LogDocument)` - Index a log document
  - `searchLogs(query: LogQuery)` - Search logs with filters
  - `getLogsByWorkflowId(workflowId)` - Get all logs for workflow

### 5. Log Event Schema
```typescript
interface LogEvent {
  eventId: string;       // UUID
  workflowId: string;    // Workflow identifier
  step: string;         // Step name in workflow
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  metadata?: Record<string, any>;
  timestamp: string;    // ISO 8601
}
```

### 6. OpenSearch Index Mapping
- Index: `workflow-logs`
- Fields: eventId, workflowId, step, level, message, metadata, timestamp
- timestamp field is date type with proper format
- Full-text search on message field

## Project Structure
```
/Users/namnguyen/Documents/opensearch-kafka-nestjs
├── docker-compose.yml
├── package.json
├── tsconfig.json
├── nest-cli.json
├── src/
│   ├── main.ts
│   ├── app.module.ts
│   ├── logs/
│   │   ├── logs.module.ts
│   │   ├── logs.controller.ts
│   │   ├── logs.service.ts
│   │   ├── dto/
│   │   │   ├── create-log.dto.ts
│   │   │   └── query-log.dto.ts
│   │   └── interfaces/
│   │       └── log-event.interface.ts
│   ├── kafka/
│   │   ├── kafka.module.ts
│   │   ├── logging-producer.service.ts
│   │   └── logging-consumer.service.ts
│   └── opensearch/
│       ├── opensearch.module.ts
│       └── opensearch.service.ts
└── test/
    └── logs.service.spec.ts
```

## Acceptance Criteria

1. **Docker Compose**
   - [x] Kafka starts successfully on port 9092
   - [x] OpenSearch starts successfully on port 9200
   - [x] NestJS app connects to Kafka and OpenSearch

2. **Log Creation Flow**
   - [x] POST /logs creates a log and sends to Kafka
   - [x] Response returns within 500ms
   - [x] Event is persisted to Kafka topic

3. **Log Consumption Flow**
   - [x] Consumer receives events from Kafka
   - [x] Events are indexed to OpenSearch
   - [x] Consumer handles errors gracefully

4. **Log Query Flow**
   - [x] GET /logs returns logs from OpenSearch
   - [x] Filtering by workflowId works
   - [x] Filtering by level works
   - [x] Full-text search on message works
   - [x] Date range filtering works

5. **Code Quality**
   - [x] TypeScript compiles without errors
   - [x] Unit tests for core services pass
   - [x] No hardcoded configuration values