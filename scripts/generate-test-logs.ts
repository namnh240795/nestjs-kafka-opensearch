import { v4 as uuidv4 } from 'uuid';

const API_URL = process.env.API_URL || 'http://localhost:3000';
const DELAY_MS = parseInt(process.env.DELAY_MS || '150', 10);

interface LogEntry {
  source_s: string;
  input_s?: string;
  output_s?: string;
  error_s?: string;
  exception_s?: string;
}

const uid = () => uuidv4().substring(0, 8);

const SCENARIOS: Record<string, { description: string; logs: LogEntry[] }> = {
  'order-processing-success': {
    description: 'Complete order workflow - all steps succeed',
    logs: [
      { source_s: 'order-validator', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, items: [{ sku: 'WIDGET-A', qty: 3 }], total: 149.97 }), output_s: JSON.stringify({ valid: true }) },
      { source_s: 'inventory-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, sku: 'WIDGET-A', qty: 3 }), output_s: JSON.stringify({ reserved: true, reservationId: `RES-${uid()}` }) },
      { source_s: 'payment-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, amount: 149.97, currency: 'USD', cardLast4: '4242' }), output_s: JSON.stringify({ transactionId: `TXN-${uid()}`, status: 'approved' }) },
      { source_s: 'shipping-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, address: '123 Main St, Portland, OR 97201' }), output_s: JSON.stringify({ trackingId: `TRK-${uid()}`, carrier: 'FedEx', estimatedDelivery: '2026-05-18' }) },
      { source_s: 'email-service', input_s: JSON.stringify({ to: 'customer@example.com', template: 'order-confirmation', orderId: `ORD-${uid()}` }), output_s: JSON.stringify({ sent: true, messageId: `MSG-${uid()}` }) },
    ],
  },
  'order-processing-failure': {
    description: 'Order workflow - payment fails, order cancelled',
    logs: [
      { source_s: 'order-validator', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, items: [{ sku: 'WIDGET-B', qty: 1 }], total: 29.99 }), output_s: JSON.stringify({ valid: true }) },
      { source_s: 'inventory-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, sku: 'WIDGET-B', qty: 1 }), output_s: JSON.stringify({ reserved: true, reservationId: `RES-${uid()}` }) },
      { source_s: 'payment-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, amount: 29.99, currency: 'USD', cardLast4: '3311' }), error_s: 'Payment declined: card expired', exception_s: 'PaymentGatewayException: Card expired (EXP 01/2026) at PaymentService.charge (payment.service.ts:67)' },
      { source_s: 'inventory-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, action: 'release_reservation' }), output_s: JSON.stringify({ released: true, reservationId: `RES-${uid()}` }) },
      { source_s: 'email-service', input_s: JSON.stringify({ to: 'customer@example.com', template: 'payment-failed', orderId: `ORD-${uid()}` }), output_s: JSON.stringify({ sent: true, messageId: `MSG-${uid()}` }) },
    ],
  },
  'payment-errors': {
    description: 'Various payment failure scenarios',
    logs: [
      { source_s: 'payment-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, amount: 250.00, cardLast4: '5566' }), error_s: 'Payment declined: insufficient funds', exception_s: 'PaymentGatewayException: Insufficient funds at PaymentService.charge (payment.service.ts:72)' },
      { source_s: 'payment-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, amount: 89.99, cardLast4: '1234' }), error_s: 'Payment timeout after 30s', exception_s: 'TimeoutError: Gateway did not respond within 30000ms at PaymentService.process (payment.service.ts:45)' },
      { source_s: 'payment-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, amount: 500.00, cardLast4: '9988' }), error_s: 'Payment declined: suspected fraud', exception_s: 'FraudDetectedException: Transaction flagged by risk engine (score: 0.92) at FraudService.evaluate (fraud.service.ts:33)' },
      { source_s: 'payment-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, amount: 12.50, cardLast4: '7777' }), error_s: 'Payment declined: daily limit exceeded', exception_s: 'PaymentGatewayException: Daily transaction limit exceeded ($5,000.00) at PaymentService.charge (payment.service.ts:88)' },
    ],
  },
  'auth-events': {
    description: 'Authentication and authorization events',
    logs: [
      { source_s: 'auth-service', input_s: JSON.stringify({ userId: `USR-${uid()}`, action: 'login', ip: '192.168.1.100' }), output_s: JSON.stringify({ authenticated: true, token: 'jwt-xxx', mfaVerified: true }) },
      { source_s: 'auth-service', input_s: JSON.stringify({ userId: `USR-${uid()}`, action: 'login', ip: '10.0.0.5' }), error_s: 'Invalid credentials', exception_s: 'AuthException: Wrong password at AuthService.authenticate (auth.service.ts:28)' },
      { source_s: 'auth-service', input_s: JSON.stringify({ userId: `USR-${uid()}`, action: 'login', ip: '172.16.0.1' }), error_s: 'Account locked after 5 failed attempts', exception_s: 'AuthException: Account LOCKED - too many failed attempts at AuthService.authenticate (auth.service.ts:31)' },
      { source_s: 'auth-service', input_s: JSON.stringify({ userId: `USR-${uid()}`, action: 'token_refresh', ip: '192.168.1.100' }), output_s: JSON.stringify({ refreshed: true, newToken: 'jwt-yyy' }) },
      { source_s: 'rate-limiter', input_s: JSON.stringify({ clientId: `CLI-${uid()}`, requestsPerMin: 500 }), error_s: 'Rate limit exceeded: 500 requests/min (limit: 100)', exception_s: 'RateLimitException: Client exceeded rate limit at RateLimiter.check (rate-limiter.ts:15)' },
    ],
  },
  'workflow-orchestrator': {
    description: 'Multi-step data pipeline workflow',
    logs: [
      { source_s: 'workflow-orchestrator', input_s: JSON.stringify({ workflowId: 'WF-DATA-001', step: 'validate' }), output_s: JSON.stringify({ result: 'valid', checkedRules: 15 }) },
      { source_s: 'workflow-orchestrator', input_s: JSON.stringify({ workflowId: 'WF-DATA-001', step: 'transform' }), output_s: JSON.stringify({ result: 'transformed', rows: 1500 }) },
      { source_s: 'workflow-orchestrator', input_s: JSON.stringify({ workflowId: 'WF-DATA-001', step: 'load' }), output_s: JSON.stringify({ result: 'loaded', records: 1500 }) },
      { source_s: 'workflow-orchestrator', input_s: JSON.stringify({ workflowId: 'WF-DATA-001', step: 'notify' }), output_s: JSON.stringify({ result: 'sent', emails: 3 }) },
      { source_s: 'workflow-orchestrator', input_s: JSON.stringify({ workflowId: 'WF-DATA-002', step: 'validate' }), output_s: JSON.stringify({ result: 'valid' }) },
      { source_s: 'workflow-orchestrator', input_s: JSON.stringify({ workflowId: 'WF-DATA-002', step: 'transform' }), error_s: 'Transform failed: schema mismatch on field "amount"', exception_s: 'TransformException: Expected number but got string at TransformService.apply (transform.service.ts:54)' },
    ],
  },
  'shipping-and-fulfillment': {
    description: 'Shipping and fulfillment tracking',
    logs: [
      { source_s: 'shipping-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, address: '456 Oak Ave, Portland, OR 97201', weight: 2.5 }), output_s: JSON.stringify({ trackingId: `TRK-${uid()}`, carrier: 'USPS', estimatedDelivery: '2026-05-18' }) },
      { source_s: 'shipping-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, address: '789 Pine Rd, Miami, FL 33101', weight: 15.0 }), output_s: JSON.stringify({ trackingId: `TRK-${uid()}`, carrier: 'FedEx', estimatedDelivery: '2026-05-17' }) },
      { source_s: 'shipping-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, address: 'INVALID ADDRESS', weight: 1.0 }), error_s: 'Invalid shipping address', exception_s: 'AddressValidationException: Address not found by carrier API at ShippingService.validateAddress (shipping.service.ts:41)' },
      { source_s: 'inventory-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, sku: 'WIDGET-C', qty: 50 }), error_s: 'Insufficient stock for WIDGET-C: requested 50, available 3', exception_s: 'StockException: Insufficient inventory at InventoryService.reserve (inventory.service.ts:28)' },
      { source_s: 'inventory-service', input_s: JSON.stringify({ orderId: `ORD-${uid()}`, sku: 'WIDGET-D', qty: 10 }), output_s: JSON.stringify({ reserved: true, warehouse: 'WH-EAST-01' }) },
    ],
  },
  'database-operations': {
    description: 'Database connector operations',
    logs: [
      { source_s: 'database-connector', input_s: JSON.stringify({ query: 'SELECT * FROM orders WHERE id = $1', params: ['ORD-1001'], latencyTarget: 100 }), output_s: JSON.stringify({ rows: 1, latencyMs: 5 }) },
      { source_s: 'database-connector', input_s: JSON.stringify({ query: 'SELECT * FROM orders WHERE status = $1', params: ['pending'], latencyTarget: 500 }), output_s: JSON.stringify({ rows: 234, latencyMs: 45 }) },
      { source_s: 'database-connector', input_s: JSON.stringify({ query: 'UPDATE inventory SET qty = qty - $1 WHERE sku = $2', params: [2, 'WIDGET-A'] }), output_s: JSON.stringify({ rowsAffected: 1, latencyMs: 12 }) },
      { source_s: 'database-connector', input_s: JSON.stringify({ query: 'SELECT * FROM large_table WHERE complex_condition', latencyTarget: 5000 }), error_s: 'Connection timeout after 30s', exception_s: 'ConnectionTimeoutError: Pool exhausted - 0 available connections at DatabaseConnector.query (db.connector.ts:89)' },
      { source_s: 'database-connector', input_s: JSON.stringify({ query: 'INSERT INTO audit_log VALUES (...)', params: [] }), error_s: 'Deadlock detected: try again', exception_s: 'DeadlockException: Transaction deadlock detected at DatabaseConnector.execute (db.connector.ts:112)' },
    ],
  },
  'batch-processing': {
    description: 'Scheduled batch jobs',
    logs: [
      { source_s: 'batch-scheduler', input_s: JSON.stringify({ batchId: 'BATCH-2026-001', type: 'daily_report', schedule: '0 2 * * *' }), output_s: JSON.stringify({ scheduled: true, nextRun: '2026-05-15T02:00:00Z' }) },
      { source_s: 'batch-executor', input_s: JSON.stringify({ batchId: 'BATCH-2026-001', steps: ['extract', 'calculate', 'format', 'distribute'] }), output_s: JSON.stringify({ completed: 4, failed: 0, durationMs: 45000 }) },
      { source_s: 'batch-notifier', input_s: JSON.stringify({ batchId: 'BATCH-2026-001', status: 'completed', recipients: ['admin@company.com'] }), output_s: JSON.stringify({ notified: 1, channels: ['email'] }) },
      { source_s: 'batch-scheduler', input_s: JSON.stringify({ batchId: 'BATCH-2026-002', type: 'hourly_sync', schedule: '0 * * * *' }), output_s: JSON.stringify({ scheduled: true, nextRun: '2026-05-14T12:00:00Z' }) },
      { source_s: 'batch-executor', input_s: JSON.stringify({ batchId: 'BATCH-2026-002', steps: ['sync_customers', 'sync_orders'] }), error_s: 'Batch step "sync_orders" failed after 3 retries', exception_s: 'BatchExecutionException: Step sync_orders failed at BatchExecutor.runStep (batch.executor.ts:76)' },
    ],
  },
  'data-pipeline': {
    description: 'ETL data pipeline processing',
    logs: [
      { source_s: 'data-ingestion', input_s: JSON.stringify({ source: 's3-bucket-prod', files: 42, format: 'csv' }), output_s: JSON.stringify({ ingested: 42, rows: 150000, sizeMB: 230 }) },
      { source_s: 'data-validation', input_s: JSON.stringify({ rows: 150000, rules: ['not_null', 'type_check', 'range'] }), output_s: JSON.stringify({ valid: 148500, invalid: 1500, rulesFailed: ['range'] }) },
      { source_s: 'data-transform', input_s: JSON.stringify({ rows: 148500, transformations: ['normalize', 'deduplicate', 'enrich'] }), output_s: JSON.stringify({ transformed: 147200, deduplicated: 1300 }) },
      { source_s: 'data-load', input_s: JSON.stringify({ rows: 147200, target: 'opensearch', index: 'analytics-v2' }), output_s: JSON.stringify({ loaded: 147200, index: 'analytics-v2', shards: 3 }) },
      { source_s: 'data-ingestion', input_s: JSON.stringify({ source: 's3-bucket-staging', files: 5, format: 'json' }), error_s: 'S3 bucket access denied', exception_s: 'AccessDeniedException: Permission denied on s3-bucket-staging at S3Client.getObject (s3.client.ts:44)' },
    ],
  },
};

async function sendLog(entry: LogEntry): Promise<boolean> {
  const res = await fetch(`${API_URL}/logs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  });
  if (res.status === 201) {
    const data = await res.json();
    console.log(`    [OK] ${entry.source_s} -> eventId: ${data.eventId}`);
    return true;
  }
  const text = await res.text();
  console.error(`    [FAIL] ${entry.source_s} -> HTTP ${res.status}: ${text}`);
  return false;
}

async function queryLogs(params: Record<string, string>): Promise<void> {
  const qs = new URLSearchParams(params).toString();
  try {
    const res = await fetch(`${API_URL}/logs?${qs}`);
    const data = await res.json();
    console.log(`    ${JSON.stringify(params)}`);
    console.log(`    total: ${data.total}, returned: ${data.logs?.length ?? 0}`);
  } catch (err) {
    console.error(`    Query failed: ${err}`);
  }
}

async function main() {
  console.log('╔══════════════════════════════════════════════════════════╗');
  console.log('║  Test Log Data Generator                                ║');
  console.log('║  NestJS -> Kafka -> OpenSearch Pipeline                 ║');
  console.log('╚══════════════════════════════════════════════════════════╝\n');

  const healthRes = await fetch(`${API_URL}/health`).catch(() => null);
  if (!healthRes || !healthRes.ok) {
    console.error(`NestJS app not reachable at ${API_URL}`);
    console.error('Start it first: npm run start:dev\n');
    process.exit(1);
  }
  console.log(`[OK] NestJS app is healthy at ${API_URL}\n`);

  let totalSent = 0;
  let totalOk = 0;

  for (const [name, scenario] of Object.entries(SCENARIOS)) {
    console.log(`── ${name} ──`);
    console.log(`   ${scenario.description} (${scenario.logs.length} logs)`);
    for (const log of scenario.logs) {
      const ok = await sendLog(log);
      if (ok) totalOk++;
      totalSent++;
      await new Promise((r) => setTimeout(r, DELAY_MS));
    }
    console.log('');
  }

  console.log(`[Sent] ${totalOk}/${totalSent} logs accepted`);
  console.log('\nWaiting 5s for Kafka consumer to index into OpenSearch...');
  await new Promise((r) => setTimeout(r, 5000));

  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║  Sample Queries (copy/paste into Dashboards)           ║');
  console.log('╚══════════════════════════════════════════════════════════╝\n');

  console.log('--- Via NestJS API ---');
  await queryLogs({ size: '5' });
  await queryLogs({ source_s: 'payment-service', size: '10' });
  await queryLogs({ search: 'error', size: '10' });
  await queryLogs({ search: 'timeout', size: '5' });

  console.log('\n--- PPL Queries for OpenSearch Dashboards ---');
  const pplExamples = [
    'source = workflow-logs | sort - timestamp | head 10',
    'source = workflow-logs | where source_s = \'payment-service\'',
    'source = workflow-logs | where error_s is not null',
    'source = workflow-logs | stats count() by source_s',
    'source = workflow-logs | where error_s is not null | stats count() by source_s',
    'source = workflow-logs | eval status = if(error_s is not null, \'FAILED\', \'OK\') | stats count() by source_s, status',
  ];
  for (const q of pplExamples) {
    console.log(`  ${q}`);
  }

  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║  OpenSearch Dashboards: http://localhost:5601           ║');
  console.log('║  -> Query Workbench -> PPL tab                         ║');
  console.log('║  -> Discover -> workflow-logs index pattern            ║');
  console.log('╚══════════════════════════════════════════════════════════╝\n');
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});