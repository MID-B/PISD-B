import type { ReactNode } from 'react';
import AuthTabGuard from '@/components/AuthTabGuard';

export default function ProfileLayout({ children }: { children: ReactNode }) {
  return <AuthTabGuard>{children}</AuthTabGuard>;
}
