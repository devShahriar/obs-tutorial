const express = require('express');
const client = require('prom-client');

const app = express();
const PORT = 4000;

// ──────────────────────────────────────────────
// Collect default Node.js metrics (GC, heap, event loop, etc.)
// ──────────────────────────────────────────────
client.collectDefaultMetrics({ prefix: 'demo_app_' });

// ──────────────────────────────────────────────
// Custom metrics
// ──────────────────────────────────────────────
const httpRequestsTotal = new client.Counter({
  name: 'demo_app_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status'],
});

const httpRequestDuration = new client.Histogram({
  name: 'demo_app_http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
});

const activeConnections = new client.Gauge({
  name: 'demo_app_active_connections',
  help: 'Number of active connections',
});

const ordersTotal = new client.Counter({
  name: 'demo_app_orders_total',
  help: 'Total number of orders placed',
  labelNames: ['status'],
});

// ──────────────────────────────────────────────
// Middleware - track request duration
// ──────────────────────────────────────────────
app.use((req, res, next) => {
  activeConnections.inc();
  const end = httpRequestDuration.startTimer({ method: req.method, route: req.path });
  res.on('finish', () => {
    httpRequestsTotal.inc({ method: req.method, route: req.path, status: res.statusCode });
    activeConnections.dec();
    end();
  });
  next();
});

// ──────────────────────────────────────────────
// Routes
// ──────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({ message: 'Demo ecommerce API', endpoints: ['/products', '/orders', '/health', '/metrics'] });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.get('/products', (req, res) => {
  // Simulate random latency (50-300ms)
  const delay = Math.random() * 250 + 50;
  setTimeout(() => {
    res.json([
      { id: 1, name: 'Laptop', price: 999 },
      { id: 2, name: 'Phone', price: 699 },
      { id: 3, name: 'Tablet', price: 499 },
    ]);
  }, delay);
});

app.post('/orders', express.json(), (req, res) => {
  // Simulate order processing with occasional failures
  const delay = Math.random() * 500 + 100;
  setTimeout(() => {
    if (Math.random() < 0.1) {
      ordersTotal.inc({ status: 'failed' });
      return res.status(500).json({ error: 'Order processing failed' });
    }
    ordersTotal.inc({ status: 'success' });
    res.status(201).json({ orderId: Math.floor(Math.random() * 100000), status: 'created' });
  }, delay);
});

// ──────────────────────────────────────────────
// Metrics endpoint for Prometheus
// ──────────────────────────────────────────────
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});

// ──────────────────────────────────────────────
// Traffic simulator - generates fake traffic
// ──────────────────────────────────────────────
function simulateTraffic() {
  const http = require('http');
  const routes = ['/', '/products', '/health'];

  setInterval(() => {
    // GET requests
    const route = routes[Math.floor(Math.random() * routes.length)];
    http.get(`http://localhost:${PORT}${route}`, () => {}).on('error', () => {});

    // Occasional POST /orders
    if (Math.random() < 0.3) {
      const postReq = http.request(`http://localhost:${PORT}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }, () => {});
      postReq.write(JSON.stringify({ product: 'Laptop', qty: 1 }));
      postReq.end();
      postReq.on('error', () => {});
    }
  }, 1000 + Math.random() * 2000); // every 1-3 seconds
}

// ──────────────────────────────────────────────
// Start server
// ──────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Demo app running on http://localhost:${PORT}`);
  console.log(`Metrics at http://localhost:${PORT}/metrics`);
  console.log('Traffic simulator started - generating fake requests...');
  simulateTraffic();
});
