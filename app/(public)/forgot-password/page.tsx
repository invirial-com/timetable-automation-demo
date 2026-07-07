import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';

export default function ForgotPasswordPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900">TimeTable</h1>
          <p className="mt-2 text-sm text-gray-500">Reset your password</p>
        </div>
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
