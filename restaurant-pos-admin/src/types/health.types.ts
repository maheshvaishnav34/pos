export interface DatabaseHealth {
  status: 'up' | 'down';
  responseTimeMs?: number;
}

export interface HealthChecks {
  database: DatabaseHealth;
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  checks: HealthChecks;
}
