'use client';

import DashboardShell from '@/app/dashboard/dashboard-shell';
import ProfileContent from '@/components/profile/ProfileContent';

export default function ProfilePage() {
  return <DashboardShell activePage="profile"><ProfileContent /></DashboardShell>;
}
