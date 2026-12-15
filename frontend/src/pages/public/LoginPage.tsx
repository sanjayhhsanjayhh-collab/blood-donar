import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { PublicLayout } from '@/layouts/PublicLayout';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label } from '@/components/ui/input';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { authService } from '@/services/authService';
import { useState } from 'react';

const loginSchema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const { data: setupStatus } = useQuery({
    queryKey: ['setup-status'],
    queryFn: () => authService.getSetupStatus(),
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      const profile = await login(values.email, values.password);
      toast({ variant: 'success', title: `Welcome back, ${profile.full_name}` });
      const target =
        profile.role === 'admin' ? '/admin' : profile.role === 'hospital' ? '/hospital' : '/donor';
      navigate(target);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Unable to sign in');
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-md px-4 py-16 sm:px-6">
        <Card className="p-7">
          <h1 className="text-2xl font-bold text-gray-900">Sign in to LIFE LINK</h1>
          <p className="mt-1 text-sm text-gray-600">
            Access your Donor, Hospital, or Administrator workspace.
          </p>

          {serverError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <div>
              <Label htmlFor="login-email">Email</Label>
              <Input id="login-email" type="email" autoComplete="email" {...register('email')} />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>
            <div>
              <Label htmlFor="login-password">Password</Label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                {...register('password')}
              />
              {errors.password && (
                <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-gray-600">
            Need an account?{' '}
            <Link to="/register" className="font-semibold text-crimson-700 hover:underline">
              Register now
            </Link>
          </p>

          {setupStatus && !setupStatus.hasAdmin && (
            <div className="mt-5 rounded-xl border border-crimson-200 bg-crimson-50/70 p-3.5 text-xs text-crimson-950">
              <p className="flex items-center gap-1.5 font-semibold">
                <ShieldCheck className="h-4 w-4 text-crimson-700" /> First-Run Setup
              </p>
              <p className="mt-1">
                No administrator account exists yet.{' '}
                <Link
                  to="/register?role=admin"
                  className="font-semibold text-crimson-800 underline"
                >
                  Create the initial Administrator account
                </Link>{' '}
                to verify hospitals, donors, and requests.
              </p>
            </div>
          )}
        </Card>
      </div>
    </PublicLayout>
  );
}
