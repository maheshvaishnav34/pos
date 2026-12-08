import { PageHeader } from '@/components/shared/PageHeader.js';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import { env } from '@/config/env.js';

export interface ModulePlaceholderProps {
  title: string;
  description: string;
  stepLabel: string;
  endpoints: string[];
}

export function ModulePlaceholderPage({
  title,
  description,
  stepLabel,
  endpoints,
}: ModulePlaceholderProps) {
  return (
    <section aria-labelledby="main-content">
      <PageHeader title={title} description={description} />
      <Card>
        <CardHeader>
          <CardTitle>{stepLabel} — Scaffold Ready</CardTitle>
          <CardDescription>
            Core Admin Shell, RBAC guards, IndexedDB cache, and Axios envelope client are wired.
            Complete this module in its dedicated implementation step.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="font-medium text-[var(--ink-secondary)]">
            Connected Backend Prefix: <code className="text-xs">{env.VITE_API_BASE_URL}</code>
          </p>
          <ul className="list-inside list-disc space-y-1 text-xs text-[var(--ink-muted)]">
            {endpoints.map((ep) => (
              <li key={ep}>
                <code>{ep}</code>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </section>
  );
}
