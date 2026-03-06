# Prometheus + Grafana Infrastructure Monitoring Tutorial

## Architecture

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│ Node Exporter│────▶│  Prometheus  │────▶│   Grafana    │
│ (host metrics)│    │  (scrape &   │     │ (dashboards) │
└──────────────┘     │   store)     │     └──────────────┘
┌──────────────┐     │              │     ┌──────────────┐
│   cAdvisor   │────▶│              │────▶│ Alertmanager │
│ (containers) │     └──────────────┘     │(notifications)│
└──────────────┘                          └──────────────┘
```

## Components

| Service        | Port | Purpose                          |
|----------------|------|----------------------------------|
| Prometheus     | 9090 | Metrics collection & storage     |
| Grafana        | 3000 | Visualization & dashboards       |
| Node Exporter  | 9100 | Host/OS metrics (CPU, RAM, disk) |
| cAdvisor       | 8080 | Container metrics                |
| Alertmanager   | 9093 | Alert routing & notifications    |

## Quick Start

### 1. Start the stack

```bash
cd obs-tutorial
docker-compose up -d
```

### 2. Verify all services are running

```bash
docker-compose ps
```

### 3. Access the UIs

- **Grafana**: http://localhost:3000 (admin / admin123)
- **Prometheus**: http://localhost:9090
- **Alertmanager**: http://localhost:9093

### 4. Check Prometheus targets

Go to http://localhost:9090/targets — all targets should show as **UP**.

## What's Pre-configured

### Grafana
- Prometheus datasource (auto-provisioned)
- Node Exporter dashboard with panels for:
  - CPU usage
  - Memory usage
  - Disk usage
  - Network traffic
  - System load
  - Disk I/O

### Prometheus Alert Rules
- **HighCpuUsage** — CPU > 80% for 5 min
- **HighMemoryUsage** — Memory > 85% for 5 min
- **DiskSpaceRunningLow** — Disk > 85% for 5 min
- **InstanceDown** — Target unreachable for 1 min
- **ContainerHighCpu** — Container CPU > 80% for 5 min
- **ContainerHighMemory** — Container memory > 85% for 5 min
- **ContainerRestarting** — Container restarted 3+ times in 15 min

## Adding Your Application

### Expose a /metrics endpoint in your app

Example with Node.js (prom-client):

```js
const client = require('prom-client');
const express = require('express');
const app = express();

client.collectDefaultMetrics();

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});
```

### Add the target in prometheus.yml

```yaml
- job_name: "my-app"
  static_configs:
    - targets: ["my-app:8080"]
  metrics_path: /metrics
```

### Reload Prometheus (no restart needed)

```bash
curl -X POST http://localhost:9090/-/reload
```

## Configure Alertmanager for Slack

Edit `alertmanager/alertmanager.yml` and uncomment the Slack config:

```yaml
receivers:
  - name: "default"
    slack_configs:
      - api_url: "https://hooks.slack.com/services/YOUR/SLACK/WEBHOOK"
        channel: "#alerts"
```

Then restart alertmanager:

```bash
docker-compose restart alertmanager
```

## Useful PromQL Queries

```promql
# CPU usage percentage
100 - (avg by(instance) (irate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)

# Available memory in GB
node_memory_MemAvailable_bytes / 1024 / 1024 / 1024

# Disk usage percentage
(1 - (node_filesystem_avail_bytes / node_filesystem_size_bytes)) * 100

# Network receive rate (Mbps)
irate(node_network_receive_bytes_total{device!="lo"}[5m]) * 8 / 1024 / 1024

# Container CPU usage
sum by(name) (rate(container_cpu_usage_seconds_total{name!=""}[5m])) * 100

# Container memory usage in MB
container_memory_usage_bytes{name!=""} / 1024 / 1024
```

## File Structure

```
obs-tutorial/
├── docker-compose.yml                  # All services
├── prometheus/
│   ├── prometheus.yml                  # Scrape config & targets
│   └── alert-rules.yml                # Alert rules
├── grafana/
│   └── provisioning/
│       ├── datasources/
│       │   └── datasource.yml          # Auto-configure Prometheus
│       └── dashboards/
│           ├── dashboard.yml           # Dashboard provider config
│           └── node-exporter.json      # Pre-built dashboard
├── alertmanager/
│   └── alertmanager.yml                # Alert routing config
└── TUTORIAL.md                         # This file
```

## Cleanup

```bash
docker-compose down -v   # -v removes volumes (persistent data)
```
