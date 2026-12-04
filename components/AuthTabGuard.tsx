'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import MidDashboardSkeleton from '@/app/dashboard/skeleton';
import SmkiDashboardSkeleton from '@/app/smki/dashboard/skeleton';
import AccountMaintainSkeleton from '@/app/smki/account-maintain/skeleton';

export default function AuthTabGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    let active = true;

    const checkTabSession = async () => {
      const tabAuth = sessionStorage.getItem('tab-auth');

      if (tabAuth !== 'true') {
        await supabase.auth.signOut();

        if (active) {
          window.location.replace('/login');
        }

        return;
      }

      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        sessionStorage.removeItem('tab-auth');

        if (active) {
          window.location.replace('/login');
        }

        return;
      }

      if (active) {
        setIsChecking(false);
      }
    };

    checkTabSession();

    return () => {
      active = false;
    };
  }, [router]);

  if (isChecking) {
    if (pathname?.startsWith('/dashboard')) {
      return <MidDashboardSkeleton />;
    }

    if (pathname?.startsWith('/smki/account-maintain')) {
      return <AccountMaintainSkeleton />;
    }

    if (pathname?.startsWith('/smki')) {
      return <SmkiDashboardSkeleton />;
    }

    return null;
  }

  return <>{children}</>;
}