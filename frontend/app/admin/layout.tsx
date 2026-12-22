import type { ReactNode } from 'react';
import { AuthProvider } from '../lib/auth-context';
import AdminShell from './AdminShell';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <AdminShell>{children}</AdminShell>
    </AuthProvider>
  );
}
