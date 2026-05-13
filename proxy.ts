import { withAuth } from 'next-auth/middleware';

export default withAuth({
  pages: {
    signIn: '/login',
  },
  callbacks: {
    // Token loses its uid when the user is disabled (see jwt callback in lib/auth.ts).
    authorized: ({ token }) => Boolean(token?.uid),
  },
});

export const config = {
  matcher: ['/dashboard/:path*', '/teams/:path*', '/reports/:path*', '/invitations/:path*', '/accounts/:path*'],
};
