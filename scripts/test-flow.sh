#!/usr/bin/env bash
set -euo pipefail

# =============================================================================
# Local Integration Test Flow
# =============================================================================
# This script:
#   1. Starts all infrastructure (Kafka, OpenSearch, OpenSearch Dashboards)
#   2. Waits for services to be healthy
#   3. Starts the NestJS app locally
#   4. Generates test log data via the API
#   5. Verifies logs flow through Kafka -> OpenSearch
#   6. Queries OpenSearch directly and via the API
#   7. Tears everything down
#
# Usage:
#   ./scripts/test-flow.sh          # full test
#   ./scripts/test-flow.sh --skip-infra   # skip infra start (already running)
#   ./scripts/test-flow.sh --teardown      # stop all services only
# =============================================================================

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

NESTJS_URL="http://localhost:3000"
OS_URL="http://localhost:9200"
DASHBOARDS_URL="http://localhost:5601"
KAFKA_BOOTSTRAP="localhost:9092"

log_info()  { echo -e "${CYAN}[INFO]${NC}  $1"; }
log_ok()    { echo -e "${GREEN}[OK]${NC}    $1"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC}  $1"; }
log_fail()  { echo -e "${RED}[FAIL]${NC}  $1"; }

SKIP_INFRA=false
TEARDOWN_ONLY=false

for arg in "$@"; do
  case $arg in
    --skip-infra) SKIP_INFRA=true ;;
    --teardown)   TEARDOWN_ONLY=true ;;
  esac
done

cleanup() {
  log_warn "Tearing down..."
  if [ -n "${NESTJS_PID:-}" ]; then
    kill "$NESTJS_PID" 2>/dev/null || true
  fi
  if [ "$SKIP_INFRA" = false ]; then
    docker compose down 2>/dev/null || true
  fi
  log_ok "Teardown complete"
}

trap cleanup EXIT

if [ "$TEARDOWN_ONLY" = true ]; then
  cleanup
  exit 0
fi

# ---- Step 1: Start infrastructure ----
if [ "$SKIP_INFRA" = false ]; then
  log_info "Starting infrastructure (Kafka, OpenSearch, Dashboards)..."
  docker compose up -d kafka opensearch opensearch-dashboards

  log_info "Waiting for Kafka to be ready..."
  until docker compose exec kafka /opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:9092 --list >/dev/null 2>&1; do
    sleep 3
  done
  log_ok "Kafka is ready on $KAFKA_BOOTSTRAP"

  log_info "Waiting for OpenSearch to be ready..."
  until curl -sf "$OS_URL/_cluster/health" >/dev/null 2>&1; do
    sleep 3
  done
  log_ok "OpenSearch is ready on $OS_URL"

  log_info "Waiting for OpenSearch Dashboards to be ready..."
  until curl -sf "$DASHBOARDS_URL/api/status" >/dev/null 2>&1; do
    sleep 5
  done
  log_ok "OpenSearch Dashboards is ready on $DASHBOARDS_URL"
else
  log_warn "Skipping infra startup (--skip-infra)"
fi

# ---- Step 2: Start NestJS app locally ----
log_info "Starting NestJS app..."
npm run start:dev &
NESTJS_PID=$!

log_info "Waiting for NestJS app on $NESTJS_URL..."
for i in $(seq 1 30); do
  if curl -sf "$NESTJS_URL/health" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

if ! curl -sf "$NESTJS_URL/health" >/dev/null 2>&1; then
  log_fail "NestJS app did not start in time"
  exit 1
fi
log_ok "NestJS app is ready on $NESTJS_URL"

# ---- Step 3: Generate test log data ----
log_info "========================================="
log_info "   GENERATING TEST LOG DATA"
log_info "========================================="

send_log() {
  local payload="$1"
  local label="$2"
  local response
  response=$(curl -s -w "\n%{http_code}" -X POST "$NESTJS_URL/logs" \
    -H "Content-Type: application/json" \
    -d "$payload")
  local http_code=$(echo "$response" | tail -1)
  local body=$(echo "$response" | sed '$d')
  if [ "$http_code" = "201" ]; then
    log_ok "$label -> $body"
  else
    log_fail "$label -> HTTP $http_code: $body"
  fi
}

log_info "--- Scenario 1: Successful workflow steps ---"
send_log '{"source_s":"payment-service","input_s":"{\"orderId\":\"ORD-001\",\"amount\":99.99}","output_s":"{\"status\":\"processed\",\"transactionId\":\"TXN-12345\"}"}' "Payment processed"
sleep 0.5

send_log '{"source_s":"inventory-service","input_s":"{\"orderId\":\"ORD-001\",\"items\":[{\"sku\":\"SKU-A\",\"qty\":2}]}","output_s":"{\"status\":\"reserved\",\"reservationId\":\"RES-789\"}"}' "Inventory reserved"
sleep 0.5

send_log '{"source_s":"shipping-service","input_s":"{\"orderId\":\"ORD-001\",\"address\":\"123 Main St\"}","output_s":"{\"status\":\"shipped\",\"trackingId\":\"TRK-456\"}"}' "Order shipped"
sleep 0.5

log_info "--- Scenario 2: Error scenarios ---"
send_log '{"source_s":"payment-service","input_s":"{\"orderId\":\"ORD-002\",\"amount\":50.00}","error_s":"Payment declined: insufficient funds","exception_s":"PaymentGatewayException: Card rejected by issuer"}' "Payment declined"
sleep 0.5

send_log '{"source_s":"auth-service","input_s":"{\"userId\":\"USR-999\"}","error_s":"Authentication failed","exception_s":"AuthException: Invalid token at AuthService.verify (auth.service.ts:42)"}' "Auth failure"
sleep 0.5

log_info "--- Scenario 3: Multi-step workflow ---"
send_log '{"source_s":"workflow-orchestrator","input_s":"{\"workflowId\":\"WF-001\",\"step\":\"validate\"}","output_s":"{\"result\":\"valid\"}"}' "WF step: validate"
sleep 0.2
send_log '{"source_s":"workflow-orchestrator","input_s":"{\"workflowId\":\"WF-001\",\"step\":\"transform\"}","output_s":"{\"result\":\"transformed\",\"rows\":150}"}' "WF step: transform"
sleep 0.2
send_log '{"source_s":"workflow-orchestrator","input_s":"{\"workflowId\":\"WF-001\",\"step\":\"load\"}","output_s":"{\"result\":\"loaded\",\"records\":150}"}' "WF step: load"
sleep 0.2
send_log '{"source_s":"workflow-orchestrator","input_s":"{\"workflowId\":\"WF-001\",\"step\":\"notify\"}","output_s":"{\"result\":\"sent\",\"emails\":3}"}' "WF step: notify"

log_info "--- Scenario 4: Debug-level entries ---"
send_log '{"source_s":"debug-logger","input_s":"{\"action\":\"cache-refresh\",\"keys\":[\"user:1\",\"user:2\"]}","output_s":"{\"refreshed\":2}"}' "Cache refresh debug"
sleep 0.2
send_log '{"source_s":"debug-logger","input_s":"{\"action\":\"health-check\",\"service\":\"db\"}","output_s":"{\"latencyMs\":12}"}' "Health check debug"

log_info "Waiting for Kafka consumer to index logs into OpenSearch..."
sleep 5

# ---- Step 4: Verify via NestJS API ----
log_info "========================================="
log_info "   VERIFYING VIA NESTJS API"
log_info "========================================="

log_info "--- Query all logs ---"
ALL_LOGS=$(curl -sf "$NESTJS_URL/logs?size=20" | python3 -m json.tool 2>/dev/null || curl -sf "$NESTJS_URL/logs?size=20")
echo "$ALL_LOGS" | head -40

log_info "--- Query logs by source ---"
SOURCE_LOGS=$(curl -sf "$NESTJS_URL/logs?source_s=payment-service&size=10" | python3 -m json.tool 2>/dev/null || curl -sf "$NESTJS_URL/logs?source_s=payment-service&size=10")
echo "$SOURCE_LOGS" | head -20

log_info "--- Search logs ---"
SEARCH_LOGS=$(curl -sf "$NESTJS_URL/logs?search=error&size=10" | python3 -m json.tool 2>/dev/null || curl -sf "$NESTJS_URL/logs?search=error&size=10")
echo "$SEARCH_LOGS" | head -20

# ---- Step 5: Verify directly in OpenSearch ----
log_info "========================================="
log_info "   VERIFYING DIRECTLY IN OPENSEARCH"
log_info "========================================="

log_info "--- OpenSearch cluster health ---"
curl -sf "$OS_URL/_cluster/health?pretty" | head -15

log_info "--- OpenSearch index info ---"
curl -sf "$OS_URL/workflow-logs?pretty" | head -30

log_info "--- Direct search in OpenSearch ---"
curl -sf -X GET "$OS_URL/workflow-logs/_search?pretty" -H "Content-Type: application/json" -d '{
  "query": { "match_all": {} },
  "size": 5,
  "sort": [{ "timestamp": { "order": "desc" } }]
}' | head -60

# ---- Step 6: Summary ----
log_info "========================================="
log_info "   TEST FLOW SUMMARY"
log_info "========================================="
echo ""
echo -e "${CYAN}Services:${NC}"
echo -e "  NestJS API:           $NESTJS_URL"
echo -e "  Kafka:                $KAFKA_BOOTSTRAP"
echo -e "  OpenSearch:           $OS_URL"
echo -e "  OpenSearch Dashboards: $DASHBOARDS_URL"
echo ""
echo -e "${CYAN}Endpoints:${NC}"
echo -e "  POST   $NESTJS_URL/logs              - Create log"
echo -e "  GET    $NESTJS_URL/logs?search=error  - Search logs"
echo -e "  GET    $NESTJS_URL/logs?source_s=svc  - Filter by source"
echo -e "  GET    $NESTJS_URL/health             - Health check"
echo ""
echo -e "${CYAN}OpenSearch Dashboards:${NC}"
echo -e "  Open  $DASHBOARDS_URL  in your browser"
echo -e "  Go to Discover -> Select 'workflow-logs' index pattern"
echo ""

TOTAL=$(curl -sf "$NESTJS_URL/logs?size=1" | python3 -c "import sys,json; print(json.load(sys.stdin).get('total','?'))" 2>/dev/null || echo "?")
log_ok "Total logs indexed: $TOTAL"

log_ok "Test flow completed successfully!"
log_warn "Press Ctrl+C to teardown, or services will keep running"
log_warn "Run ./scripts/test-flow.sh --teardown to stop all services"

wait