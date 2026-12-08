import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import { LoginForm } from '../components/LoginForm.js';

export function LoginPage() {
  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle className="text-xl">Sign in to Restaurant POS Admin</CardTitle>
        <CardDescription>
          Enter your email or username and password to access your authorized workspace.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <LoginForm />
      </CardContent>
    </Card>
  );
}
