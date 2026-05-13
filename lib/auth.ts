import { type NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { verifyLoginTicket } from './auth/login-tickets';
import { verifyOtp } from './db/queries/otps';
import { getUserById, recordLogin } from './db/queries/users';

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: 'OTP',
      credentials: {
        ticket: { label: 'Ticket', type: 'text' },
        code: { label: 'Code', type: 'text' },
      },
      async authorize(credentials) {
        if (!credentials?.ticket || !credentials?.code) return null;

        const payload = verifyLoginTicket(credentials.ticket);
        if (!payload) return null;

        const result = await verifyOtp(payload.userId, 'login', credentials.code.trim());
        if (!result.ok) return null;

        const user = await getUserById(payload.userId);
        if (!user || user.disabledAt) return null;

        await recordLogin(user.id);

        return { id: user.id, name: user.name, email: user.email };
      },
    }),
  ],
  session: { strategy: 'jwt' },
  pages: {
    signIn: '/login',
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.uid = user.id;
        return token;
      }
      // On every subsequent request, re-check the user is still active.
      if (token.uid) {
        const current = await getUserById(token.uid as string);
        if (!current || current.disabledAt) {
          // Returning an empty object invalidates the session — next request
          // sees no user and the protected layout redirects to /login.
          return {};
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.uid) {
        session.user.id = token.uid as string;
      }
      return session;
    },
  },
};
