import { TooltipProvider } from '@/components/ui/tooltip.js';
import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { AuthBootstrapProvider } from './providers/AuthBootstrapProvider.js';
import { QueryProvider } from './providers/QueryProvider.js';
import { appRouter } from './routes.js';

export function App() {
  return (
    <QueryProvider>
      <TooltipProvider delayDuration={250}>
        <AuthBootstrapProvider>
          <RouterProvider router={appRouter} />
          <Toaster richColors position="top-right" closeButton />
        </AuthBootstrapProvider>
      </TooltipProvider>
    </QueryProvider>
  );
}
