# NestJS Kafka + OpenSearch Logging Service

## Architecture

```
                    ┌──────────────┐
  POST /logs ──────▶│   NestJS     │──── Produces ────▶ Kafka Topic
  GET  /logs   ◀────│   API :3000  │                      │
                    └──────────────┘                      │
                                                          ▼
                                                   ┌──────────────┐
                                                   │ Kafka        │
                                                   │ Consumer     │
                                                   └──────┬───────┘
                                                          │ Indexes
                                                          ▼
                                                   ┌──────────────┐
                                                   │ OpenSearch   │
                                                   │   :9200      │
                                                   └──────┬───────┘
                                                          │
                                                   ┌──────▼───────┐
                                                   │ Dashboards   │
                                                   │   :5601      │
                                                   └──────────────┘
```

## Quick Start

### Prerequisites
- Docker & Docker Compose
- Node.js 20+
- npm

### Step 1: Start Infrastructure

```bash
docker compose up -d kafka opensearch opensearch-dashboards
```

Wait for all services to be healthy (~30s):

```bash
docker compose ps
```

### Step 2: Start NestJS App

```bash
npm install
npm run start:dev
```

### Step 3: Seed Test Data

```bash
npm run generate:logs
```

### Step 4: Explore

| Service | URL | Purpose |
|---------|-----|---------|
| NestJS API | http://localhost:3000 | Create & query logs |
| OpenSearch | http://localhost:9200 | Direct search engine |
| OpenSearch Dashboards | http://localhost:5601 | Visual exploration |
| Kafka | localhost:9092 | Message broker |

### Full Automated Test

```bash
./scripts/test-flow.sh
```

### Teardown

```bash
docker compose down
# Or: ./scripts/test-flow.sh --teardown
```

---

## Log Event Schema

Each log entry represents one **step** in a **workflow**. The `source_s` field identifies which service/step produced the log.

```
┌──────────────────────────────────────────────────────────────────┐
│  Log Event                                                       │
├──────────────────┬───────────────────────────────────────────────┤
│  eventId         │  UUID - unique identifier                     │
│  source_s        │  Which service/step produced this log          │
│  input_s         │  Input data (JSON string)                      │
│  output_s        │  Output data on success (JSON string)         │
│  error_s         │  Error message on failure                      │
│  exception_s     │  Exception class + stack trace on failure      │
│  timestamp       │  ISO 8601 timestamp                            │
└──────────────────┴───────────────────────────────────────────────┘
```

### Understanding `source_s` (the workflow step identifier)

The `source_s` field answers: **"Where did this log come from?"** It represents a single step in a larger workflow. Think of it as a service name + step name:

| source_s | Meaning |
|----------|---------|
| `payment-service` | Payment processing step |
| `inventory-service` | Inventory reservation step |
| `shipping-service` | Shipping scheduling step |
| `auth-service` | Authentication / authorization step |
| `workflow-orchestrator` | A workflow engine coordinating steps |
| `email-service` | Email notification step |
| `database-connector` | Database query execution step |
| `batch-scheduler` | Batch job scheduling step |
| `data-validation` | Data quality validation step |

**A single workflow produces multiple logs with different `source_s` values:**

```
Order Processing Workflow (orderId: ORD-1001)
  │
  ├── source_s: "order-validator"     input: {orderId}  → output: {valid: true}
  ├── source_s: "inventory-service"   input: {items}    → output: {reserved: true}
  ├── source_s: "payment-service"     input: {amount}   → output: {transactionId}
  ├── source_s: "shipping-service"    input: {address}  → output: {trackingId}
  └── source_s: "email-service"       input: {email}    → output: {sent: true}

Another Order (orderId: ORD-1003) → FAILS at payment
  │
  ├── source_s: "order-validator"     input: {orderId}  → output: {valid: true}
  ├── source_s: "inventory-service"   input: {items}    → output: {reserved: true}
  └── source_s: "payment-service"     input: {amount}   → error: "Card declined"
                                                    → exception: "PaymentGatewayException..."
```

**Success logs** have `output_s` filled and `error_s` is null.

**Failure logs** have `error_s` + `exception_s` filled and `output_s` is null.

---

## API Reference

### Create a Log

```bash
curl -X POST http://localhost:3000/logs \
  -H "Content-Type: application/json" \
  -d '{
    "source_s": "payment-service",
    "input_s": "{\"orderId\":\"ORD-1001\",\"amount\":59.99}",
    "output_s": "{\"transactionId\":\"TXN-001\",\"status\":\"approved\"}"
  }'
```

### Create an Error Log

```bash
curl -X POST http://localhost:3000/logs \
  -H "Content-Type: application/json" \
  -d '{
    "source_s": "payment-service",
    "input_s": "{\"orderId\":\"ORD-1002\",\"amount\":250.00}",
    "error_s": "Payment declined: insufficient funds",
    "exception_s": "PaymentGatewayException: Card rejected at PaymentService.charge"
  }'
```

### Query Logs

```bash
# All logs (paginated)
curl "http://localhost:3000/logs?size=20"

# Filter by source
curl "http://localhost:3000/logs?source_s=payment-service"

# Full-text search
curl "http://localhost:3000/logs?search=timeout"

# Date range
curl "http://localhost:3000/logs?from=2026-05-14T00:00:00Z&to=2026-05-14T23:59:59Z"

# Combined filters
curl "http://localhost:3000/logs?source_s=auth-service&search=failed&page=1&size=10"
```

### Health Check

```bash
curl http://localhost:3000/health
```

---

## PPL (Piped Processing Language) Guide

PPL is OpenSearch's query language similar to SQL but with a **pipe-based syntax**. Use it in **OpenSearch Dashboards → Query Workbench**.

### Basic Syntax

```sql
source = <index-name> | <command> | <command> ...
```

Data flows left to right through pipes, each command transforming the result.

---

### Viewing Data

**View all logs:**
```sql
source = workflow-logs
```

**Select specific columns:**
```sql
source = workflow-logs | fields source_s, error_s, timestamp
```

**Sort results:**
```sql
source = workflow-logs | sort - timestamp
```

> `-` = descending, `+` = ascending (default)

**Limit rows:**
```sql
source = workflow-logs | head 5
```

---

### Filtering

**Filter by source (exact match):**
```sql
source = workflow-logs | where source_s = 'payment-service'
```

**Filter multiple sources:**
```sql
source = workflow-logs | where source_s = 'payment-service' or source_s = 'auth-service'
```

**Find all errors (field is not null):**
```sql
source = workflow-logs | where error_s is not null
```

**Find successful logs only (no error):**
```sql
source = workflow-logs | where error_s is null
```

**Wildcard search within a field:**
```sql
source = workflow-logs | where like(error_s, '%timeout%')
```

> `%` matches any characters, `_` matches a single character

**Search inside JSON strings (e.g., find a specific order ID):**
```sql
source = workflow-logs | where like(input_s, '%ORD-1001%')
```

**Combine multiple conditions:**
```sql
source = workflow-logs
| where source_s = 'payment-service'
| where error_s is not null
| fields eventId, source_s, error_s, timestamp
```

---

### Aggregation

**Count logs per source:**
```sql
source = workflow-logs | stats count() by source_s
```

**Count errors per source:**
```sql
source = workflow-logs | where error_s is not null | stats count() by source_s
```

**Count with alias:**
```sql
source = workflow-logs | stats count() as total by source_s
```

**Multiple aggregations:**
```sql
source = workflow-logs | stats count() as total, count(error_s) as errors by source_s
```

---

### Derived Fields (eval)

**Add a status column based on presence of error:**
```sql
source = workflow-logs
| eval status = if(error_s is not null, 'FAILED', 'OK')
| fields source_s, status, error_s, timestamp
```

**Compare success vs failure count per source:**
```sql
source = workflow-logs
| eval status = if(error_s is not null, 'FAILED', 'OK')
| stats count() by source_s, status
```

---

### Deduplication

**Get one log per source:**
```sql
source = workflow-logs | dedup source_s | fields source_s, timestamp
```

---

### Renaming Columns

```sql
source = workflow-logs
| rename source_s as source, error_s as error, timestamp as time
| fields source, error, time
| head 10
```

---

### Time-based Queries

**Last hour:**
```sql
source = workflow-logs | where timestamp >= date_sub(now(), interval 1 HOUR)
```

**Last 24 hours:**
```sql
source = workflow-logs | where timestamp >= date_sub(now(), interval 24 HOUR)
```

**Specific date range:**
```sql
source = workflow-logs | where timestamp >= '2026-05-14 00:00:00' and timestamp <= '2026-05-14 23:59:59'
```

---

### Full Pipeline Examples

**Top 5 most recent errors with cleaned-up columns:**
```sql
source = workflow-logs
| where error_s is not null
| sort - timestamp
| head 5
| fields source_s, error_s, timestamp
```

**Error rate breakdown by source, sorted by count:**
```sql
source = workflow-logs
| where error_s is not null
| stats count() as error_count by source_s
| sort - error_count
```

**Find all payment-related activity, categorize as success or failure:**
```sql
source = workflow-logs
| where source_s = 'payment-service'
| eval result = if(error_s is not null, concat('FAILED: ', error_s), 'OK')
| fields eventId, result, input_s, timestamp
| sort - timestamp
```

**Track a workflow step-by-step:**
```sql
source = workflow-logs
| where like(input_s, '%WF-5001%')
| sort timestamp
| fields source_s, input_s, output_s, error_s, timestamp
```

---

## OpenSearch Dashboards Setup

1. Open **http://localhost:5601**
2. Go to **Management → Index Patterns**
3. Create index pattern: `workflow-logs`
4. Select `timestamp` as the time field
5. Go to **Discover** to explore logs visually

### Using Query Workbench

1. Open **http://localhost:5601**
2. Go to **Query Workbench** (left sidebar)
3. Select **PPL** tab
4. Paste any PPL query from above and click **Run**

---

## Generating Test Data

### Using the TypeScript script (recommended)

```bash
# Ensure NestJS app is running first
npm run generate:logs
```

This generates 4 scenarios with realistic data:
- **Order Processing** (5 steps: validate → inventory → payment → shipping → notification)
- **Data Pipeline** (4 steps: ingestion → validation → transform → load)
- **Error Scenarios** (4 error entries: payment declined, auth failed, DB timeout, rate limit)
- **Batch Processing** (3 steps: schedule → execute → notify)

### Using curl directly

```bash
# Create a single log
curl -X POST http://localhost:3000/logs \
  -H "Content-Type: application/json" \
  -d '{"source_s":"my-service","input_s":"{\"key\":\"value\"}","output_s":"{\"result\":\"ok\"}"}'
```

### Using the shell script (full automated test)

```bash
./scripts/test-flow.sh              # Start infra + app + seed + verify
./scripts/test-flow.sh --skip-infra # Skip infra start (already running)
./scripts/test-flow.sh --teardown   # Stop all services
```

---

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | NestJS API port |
| `KAFKA_BROKER` | `localhost:9092` | Kafka broker address |
| `OPENSEARCH_NODE` | `http://localhost:9200` | OpenSearch node URL |

Create a `.env` file from `.env.example`:

```bash
cp .env.example .env
```

---

## Port Reference

| Service | Port | Purpose |
|---------|------|---------|
| NestJS API | 3000 | REST API for logs |
| Kafka | 9092 | Message broker |
| Kafka Controller | 9093 | KRaft controller |
| OpenSearch | 9200 | Search engine REST API |
| OpenSearch Dashboards | 5601 | Web UI for OpenSearch |