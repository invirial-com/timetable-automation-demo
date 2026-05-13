import { SignupForm } from '@/components/auth/signup-form';

export default async function SignupPage({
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
          <p className="mt-2 text-sm text-gray-500">Create your account</p>
        </div>
        {token ? (
          <SignupForm token={token} />
        ) : (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 text-sm text-gray-700">
            This page is invite-only. Ask a teammate to send you an invitation.
          </div>
        )}
      </div>
    </div>
  );
}
