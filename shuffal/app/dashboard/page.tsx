'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store';
import LayoutWrapper from '@/components/LayoutWrapper';
import MemberDashboard from '@/components/dashboards/MemberDashboard';
import AdminDashboard from '@/components/dashboards/AdminDashboard';
import RoleDashboard from '@/components/dashboards/RoleDashboard';

export default function DashboardPage() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const userId = user?.id;
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const setUser = useAuthStore((state) => state.setUser);
  const logout = useAuthStore((state) => state.logout);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    if (!hasHydrated) return;
    if (!isAuthenticated || !userId) {
      router.replace('/login');
      return;
    }

    let active = true;
    const refreshSession = async () => {
      try {
        const response = await fetch('/api/auth/session', { cache: 'no-store' });
        const payload = await response.json();
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            logout();
            router.replace('/login');
          } else {
            throw new Error(payload?.error || 'Could not verify your session');
          }
          return;
        }
        if (active) setUser(payload.user);
      } catch (error) {
        if (active) setSessionError(error instanceof Error ? error.message : 'Could not verify your session');
      } finally {
        if (active) setSessionLoaded(true);
      }
    };

    void refreshSession();
    return () => {
      active = false;
    };
  }, [hasHydrated, isAuthenticated, userId, router, logout, setUser]);

  if (!hasHydrated || (isAuthenticated && !sessionLoaded)) {
    return <div className="min-h-screen flex items-center justify-center text-slate-400">Restoring your session...</div>;
  }

  if (sessionError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 text-slate-300">
        <p>{sessionError}</p>
        <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-blue-600 px-4 py-2 text-white">
          Retry
        </button>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-slate-400 mb-4">Redirecting to login...</p>
          <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto"></div>
        </div>
      </div>
    );
  }

  const renderDashboard = () => {
    const role = String(user.role || 'member').trim().toLowerCase();

    if (role === 'admin' || role === 'faculty') {
      return <AdminDashboard user={user} />;
    }
    if (role === 'vice_president' || role === 'general_secretary' || role === 'executive') {
      return <RoleDashboard user={user} group="executive" />;
    }
    if (role === 'technical_secretary' || role === 'cultural_secretary' || role === 'secretary') {
      return <RoleDashboard user={user} group="secretary" />;
    }
    if (role === 'year_representative' || role === 'yearrep') {
      return <RoleDashboard user={user} group="year_representative" />;
    }
    if (role === 'treasurer') {
      return <RoleDashboard user={user} group="treasurer" />;
    }
    return <MemberDashboard user={user} />;
  };

  return (
    <LayoutWrapper user={user}>
      {renderDashboard()}
    </LayoutWrapper>
  );
}
