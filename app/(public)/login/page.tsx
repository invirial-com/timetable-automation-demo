import { LoginForm } from '@/components/auth/login-form';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ signup?: string; reset?: string }>;
}) {
  const { signup, reset } = await searchParams;
  const banner =
    reset === 'ok'
      ? 'Your password has been reset. Sign in with your new password.'
      : signup === 'ok'
        ? 'Your account is ready. Sign in to get started.'
        : null;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900">TimeTable</h1>
          <p className="mt-2 text-sm text-gray-500">Sign in to manage timesheets</p>
        </div>
        {banner && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {banner}
          </div>
        )}
        <LoginForm />
      </div>
    </div>
  );
}
