import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card.js';
import { ForgotPasswordForm } from '../components/ForgotPasswordForm.js';

export function ForgotPasswordPage() {
  return (
    <Card className="shadow-md">
      <CardHeader>
        <CardTitle className="text-xl">Forgot your password?</CardTitle>
        <CardDescription>
          Enter the email address associated with your account to request password reset
          instructions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ForgotPasswordForm />
      </CardContent>
    </Card>
  );
}
