import Link from 'next/link';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-gray-900">TimeTable</h1>
          <p className="mt-2 text-sm text-gray-500">Reset your password</p>
        </div>
        {token ? (
          <ResetPasswordForm token={token} />
        ) : (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-4 text-sm text-gray-700">
            <p>This reset link is missing or invalid.</p>
            <Link href="/forgot-password" className="inline-block text-indigo-600 hover:underline">
              Request a new reset link
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
