import { LoginForm } from '@/components/auth/login-form';
import { getSeedManagers } from '@/lib/integrations/auth/mock';

export default function LoginPage() {
  const managers = getSeedManagers();

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900">TimeTable</h1>
          <p className="mt-2 text-sm text-gray-500">Sign in to manage timesheets</p>
        </div>
        <LoginForm managers={managers} />
      </div>
    </div>
  );
}
