import { type NextAuthOptions } from 'next-auth';
import { mockAuthProvider } from './integrations/auth/mock';
import { realGoogleProvider } from './integrations/auth/google';

const useRealAuth = process.env.MOCK_INTEGRATIONS !== 'true';

export const authOptions: NextAuthOptions = {
  providers: useRealAuth ? [realGoogleProvider] : [mockAuthProvider],
  pages: {
    signIn: '/login',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.role = user.role || 'manager';
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.role = token.role as string;
      }
      return session;
    },
  },
};
