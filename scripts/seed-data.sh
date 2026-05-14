#!/usr/bin/env bash
set -euo pipefail

API="${API_URL:-http://localhost:3000}"

send() {
  local res
  res=$(curl -s -o /dev/null -w "%{http_code}" -X POST "$API/logs" \
    -H "Content-Type: application/json" -d "$1" 2>/dev/null)
  if [ "$res" = "201" ]; then printf "."; else printf "x"; fi
}

echo "Seeding test data to $API ..."

# Order processing success
send '{"source_s":"order-validator","input_s":"{\"orderId\":\"ORD-S001\",\"items\":[{\"sku\":\"W-A\",\"qty\":3}],\"total\":149.97}","output_s":"{\"valid\":true}"}'
send '{"source_s":"inventory-service","input_s":"{\"orderId\":\"ORD-S001\",\"sku\":\"W-A\",\"qty\":3}","output_s":"{\"reserved\":true,\"reservationId\":\"RES-001\"}"}'
send '{"source_s":"payment-service","input_s":"{\"orderId\":\"ORD-S001\",\"amount\":149.97,\"cardLast4\":\"4242\"}","output_s":"{\"transactionId\":\"TXN-001\",\"status\":\"approved\"}"}'
send '{"source_s":"shipping-service","input_s":"{\"orderId\":\"ORD-S001\",\"address\":\"123 Main St\"}","output_s":"{\"trackingId\":\"TRK-001\",\"carrier\":\"FedEx\"}"}'
send '{"source_s":"email-service","input_s":"{\"to\":\"customer@example.com\",\"template\":\"order-confirm\"}","output_s":"{\"sent\":true,\"messageId\":\"MSG-001\"}"}'

# Order processing failure
send '{"source_s":"order-validator","input_s":"{\"orderId\":\"ORD-F001\",\"items\":[{\"sku\":\"W-B\",\"qty\":1}],\"total\":29.99}","output_s":"{\"valid\":true}"}'
send '{"source_s":"inventory-service","input_s":"{\"orderId\":\"ORD-F001\",\"sku\":\"W-B\",\"qty\":1}","output_s":"{\"reserved\":true}"}'
send '{"source_s":"payment-service","input_s":"{\"orderId\":\"ORD-F001\",\"amount\":29.99,\"cardLast4\":\"3311\"}","error_s":"Payment declined: card expired","exception_s":"PaymentGatewayException: Card expired at PaymentService.charge (payment.service.ts:67)"}'
send '{"source_s":"inventory-service","input_s":"{\"orderId\":\"ORD-F001\",\"action\":\"release\"}","output_s":"{\"released\":true}"}'
send '{"source_s":"email-service","input_s":"{\"to\":\"customer@example.com\",\"template\":\"payment-failed\"}","output_s":"{\"sent\":true}"}'

# Auth events
send '{"source_s":"auth-service","input_s":"{\"userId\":\"USR-001\",\"action\":\"login\"}","output_s":"{\"authenticated\":true,\"mfaVerified\":true}"}'
send '{"source_s":"auth-service","input_s":"{\"userId\":\"USR-002\",\"action\":\"login\"}","error_s":"Invalid credentials","exception_s":"AuthException: Wrong password at AuthService.authenticate (auth.service.ts:28)"}'
send '{"source_s":"auth-service","input_s":"{\"userId\":\"USR-003\",\"action\":\"login\"}","error_s":"Account locked after 5 failed attempts","exception_s":"AuthException: Account LOCKED at AuthService.authenticate (auth.service.ts:31)"}'

# Database operations
send '{"source_s":"database-connector","input_s":"{\"query\":\"SELECT * FROM orders\",\"latencyTarget\":100}","output_s":"{\"rows\":234,\"latencyMs\":45}"}'
send '{"source_s":"database-connector","input_s":"{\"query\":\"SELECT * FROM large_table\",\"latencyTarget\":5000}","error_s":"Connection timeout after 30s","exception_s":"ConnectionTimeoutError: Pool exhausted at DatabaseConnector.query (db.connector.ts:89)"}'
send '{"source_s":"database-connector","input_s":"{\"query\":\"INSERT INTO audit_log\"}","error_s":"Deadlock detected","exception_s":"DeadlockException at DatabaseConnector.execute (db.connector.ts:112)"}'

# Workflow orchestrator
send '{"source_s":"workflow-orchestrator","input_s":"{\"workflowId\":\"WF-001\",\"step\":\"validate\"}","output_s":"{\"result\":\"valid\"}"}'
send '{"source_s":"workflow-orchestrator","input_s":"{\"workflowId\":\"WF-001\",\"step\":\"transform\"}","output_s":"{\"result\":\"transformed\",\"rows\":1500}"}'
send '{"source_s":"workflow-orchestrator","input_s":"{\"workflowId\":\"WF-001\",\"step\":\"load\"}","output_s":"{\"result\":\"loaded\",\"records\":1500}"}'
send '{"source_s":"workflow-orchestrator","input_s":"{\"workflowId\":\"WF-001\",\"step\":\"notify\"}","output_s":"{\"result\":\"sent\",\"emails\":3}"}'

# Batch processing
send '{"source_s":"batch-scheduler","input_s":"{\"batchId\":\"BATCH-001\",\"type\":\"daily_report\"}","output_s":"{\"scheduled\":true}"}'
send '{"source_s":"batch-executor","input_s":"{\"batchId\":\"BATCH-001\",\"steps\":[\"extract\",\"transform\",\"load\"]}","output_s":"{\"completed\":3,\"failed\":0,\"durationMs\":45000}"}'

# Data pipeline
send '{"source_s":"data-ingestion","input_s":"{\"source\":\"s3-prod\",\"files\":42}","output_s":"{\"ingested\":42,\"rows\":150000}"}'
send '{"source_s":"data-validation","input_s":"{\"rows\":150000}","output_s":"{\"valid\":148500,\"invalid\":1500}"}'
send '{"source_s":"data-transform","input_s":"{\"rows\":148500}","output_s":"{\"transformed\":147200}"}'
send '{"source_s":"data-load","input_s":"{\"rows\":147200,\"target\":\"opensearch\"}","output_s":"{\"loaded\":147200}"}'

# Rate limiter
send '{"source_s":"rate-limiter","input_s":"{\"clientId\":\"CLI-ABUSE\",\"requestsPerMin\":500}","error_s":"Rate limit exceeded: 500/min (limit: 100)","exception_s":"RateLimitException at RateLimiter.check (rate-limiter.ts:15)"}'

echo ""
echo "Done! $(curl -s "$API/logs?size=1" | python3 -c 'import sys,json; print(f"{json.load(sys.stdin)[\"total\"]} logs indexed")' 2>/dev/null || echo 'Check logs')"
echo ""
echo "Try these queries:"
echo "  curl -s '$API/logs?source_s=payment-service' | python3 -m json.tool"
echo "  curl -s '$API/logs?search=error' | python3 -m json.tool"
echo "  Open http://localhost:5601 -> Query Workbench -> PPL"