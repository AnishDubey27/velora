import client from "prom-client";

// Registry + metrics live on globalThis so dev hot-reload and duplicate
// imports don't try to register the same metric twice.
const g = globalThis as typeof globalThis & {
  veloraRegistry?: client.Registry;
  veloraHttpRequestsTotal?: client.Counter<"route" | "method" | "status">;
  veloraHttpRequestDuration?: client.Histogram<"route" | "method">;
};

if (!g.veloraRegistry) {
  const registry = new client.Registry();
  client.collectDefaultMetrics({ register: registry, prefix: "velora_" });

  g.veloraHttpRequestsTotal = new client.Counter({
    name: "velora_http_requests_total",
    help: "API requests by route, method and response status",
    labelNames: ["route", "method", "status"],
    registers: [registry],
  });

  g.veloraHttpRequestDuration = new client.Histogram({
    name: "velora_http_request_duration_seconds",
    help: "API request duration in seconds",
    labelNames: ["route", "method"],
    buckets: [0.1, 0.5, 1, 2.5, 5, 10, 30, 60, 120],
    registers: [registry],
  });

  g.veloraRegistry = registry;
}

export const registry = g.veloraRegistry;
export const httpRequestsTotal = g.veloraHttpRequestsTotal!;
export const httpRequestDuration = g.veloraHttpRequestDuration!;

export function observeApiRequest(
  route: string,
  method: string,
  status: number,
  durationSeconds: number,
) {
  httpRequestsTotal.inc({ route, method, status: String(status) });
  httpRequestDuration.observe({ route, method }, durationSeconds);
}
