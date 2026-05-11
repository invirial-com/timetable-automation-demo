import CredentialsProvider from 'next-auth/providers/credentials';

// Seed manager accounts for local development
const SEED_MANAGERS = [
  {
    id: '1',
    name: 'Alice Manager',
    email: 'manager-alice@example.com',
  },
  {
    id: '2',
    name: 'Bob Manager',
    email: 'manager-bob@example.com',
  },
  {
    id: '3',
    name: 'Carol Manager',
    email: 'manager-carol@example.com',
  },
];

export const mockAuthProvider = CredentialsProvider({
  name: 'Credentials',
  credentials: {
    email: { label: 'Email', type: 'email' },
  },
  async authorize(credentials) {
    // Simple mock: find the manager by email, no password check
    if (!credentials?.email) return null;

    const manager = SEED_MANAGERS.find(m => m.email === credentials.email);
    if (!manager) return null;

    return {
      id: manager.id,
      name: manager.name,
      email: manager.email,
      role: 'manager', // All mock users are managers
    };
  },
});

export function getSeedManagers() {
  return SEED_MANAGERS;
}
