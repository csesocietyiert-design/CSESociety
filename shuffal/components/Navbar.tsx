'use client';

import { useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { enableNotificationSound, useMembershipProfileImage, useRealtimeNotifications } from '@/lib/hooks';
import MemberAvatar from './MemberAvatar';

interface NavbarProps {
  user: any;
  onMenuClick: () => void;
}

export default function Navbar({ user, onMenuClick }: NavbarProps) {
  const router = useRouter();
  const { notifications, markAllAsRead } = useRealtimeNotifications(user?.id);
  const todayNotifications = notifications.filter((notification) => {
    const notificationDate = new Date(notification.created_at);
    const today = new Date();
    return notificationDate.getFullYear() === today.getFullYear() &&
      notificationDate.getMonth() === today.getMonth() &&
      notificationDate.getDate() === today.getDate();
  });
  const [showNotifications, setShowNotifications] = useState(false);
  const membershipProfileImage = useMembershipProfileImage(user?.profile_image_url);
  const [currentTime, setCurrentTime] = useState<string>('');
  const [notificationsAcknowledgedAt, setNotificationsAcknowledgedAt] = useState<string | null>(null);
  const notificationButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!showNotifications) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!notificationButtonRef.current?.contains(event.target as Node)) {
        setShowNotifications(false);
      }
    };

    document.addEventListener('pointerdown', closeOnOutsidePointer);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePointer);
  }, [showNotifications]);

  const profileImage = membershipProfileImage || user?.profile_image_url || '';

  useEffect(() => {
    const unlockNotificationSound = () => enableNotificationSound();
    window.addEventListener('pointerdown', unlockNotificationSound, { once: true });
    window.addEventListener('keydown', unlockNotificationSound, { once: true });

    return () => {
      window.removeEventListener('pointerdown', unlockNotificationSound);
      window.removeEventListener('keydown', unlockNotificationSound);
    };
  }, []);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const timeString = now.toLocaleTimeString('en-GB', { 
        hour: '2-digit', 
        minute: '2-digit', 
        second: '2-digit',
        hour12: false
      });
      const dateString = now.toLocaleDateString('en-IN', { 
        month: 'short', 
        day: 'numeric', 
        year: 'numeric' 
      });
      setCurrentTime(`${dateString} | ${timeString}`);
    };
    
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const todayUnreadCount = todayNotifications.filter(n => !n.is_read).length;
  const hasUnseenNotification = todayNotifications.some(
    (notification) => !notification.is_read && (!notificationsAcknowledgedAt || notification.created_at > notificationsAcknowledgedAt)
  );

  const handleNotificationToggle = async () => {
    enableNotificationSound();
    const openingNotifications = !showNotifications;
    setShowNotifications(openingNotifications);

    if (openingNotifications && todayUnreadCount > 0 && user?.id) {
      setNotificationsAcknowledgedAt(new Date().toISOString());
      await markAllAsRead();
    }
  };

  return (
    <nav className="sticky top-0 z-40 px-6 py-4 backdrop-blur-md bg-slate-900/80 border-b border-slate-700/50">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={onMenuClick}
            className="md:hidden p-2 hover:bg-slate-800 rounded-lg transition text-slate-300 hover:text-white"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <div className="flex items-center gap-3">
            <div className="relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-slate-950/40 p-1 shadow-[0_0_14px_rgba(255,255,255,0.12)]">
              <Image
                src="/logo-compact.png"
                alt="CSE Society Logo"
                fill
                sizes="48px"
                className="object-contain p-1"
              />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">CSE Society</h1>
              <p className="text-xs text-slate-300">{user?.name || 'Member'}</p>
              <p className="text-[10px] text-slate-500">Society ID: {user?.cseId || user?.cse_id || 'Not available'}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 sm:gap-6">
          <div className="hidden sm:flex items-center px-3 sm:px-4 py-2 bg-slate-800/50 rounded-lg border border-slate-700 text-xs sm:text-sm">
            <span className="text-slate-400">
              {currentTime}
            </span>
          </div>

          <Link
            href="/certificates"
            aria-label="Certificate verification"
            title="Certificate verification"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 text-sky-200 transition hover:border-sky-400/50 hover:bg-sky-500/20 sm:px-3"
          >
            <svg className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <circle cx="12" cy="8" r="5" strokeWidth="1.8" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="m8.5 12-1 8 4.5-2.5 4.5 2.5-1-8" />
            </svg>
            <span className="hidden text-sm font-semibold sm:inline">Certificates</span>
          </Link>

          <button 
            ref={notificationButtonRef}
            onClick={handleNotificationToggle}
            aria-label="Notifications"
            className="relative p-2 hover:bg-slate-800 rounded-lg transition group"
          >
            <svg className="w-6 h-6 text-slate-300 group-hover:text-white transition" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {hasUnseenNotification && (
              <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-500 px-1.5 py-0.5 text-center text-[10px] font-bold leading-4 text-white ring-2 ring-slate-900">
                {todayUnreadCount}
              </span>
            )}

            {showNotifications && (
              <div className="absolute right-0 mt-2 w-80 bg-slate-800 border border-slate-700 rounded-lg shadow-lg p-4 top-12">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-white font-semibold">Today&apos;s Notifications</h3>
                  <span className="text-xs text-slate-500">{todayNotifications.length} today</span>
                </div>
                <div className="space-y-2 max-h-96 overflow-y-auto text-left">
                  {todayNotifications.length === 0 ? (
                    <p className="text-slate-400 text-sm text-center py-4">No notifications received today</p>
                  ) : (
                    todayNotifications.map((notif) => (
                      <div key={notif.id} className="flex items-start gap-3 border-b border-slate-700/60 px-2 py-3 last:border-0">
                        <time dateTime={notif.created_at} className="w-16 shrink-0 pt-0.5 text-left text-xs leading-4 text-slate-500">
                          {new Date(notif.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                          <span className="block mt-1">
                            {new Date(notif.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </time>
                        <div className="min-w-0 flex-1 border-l border-slate-600 pl-3">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-white">{notif.title}</p>
                            <span className="text-[10px] text-slate-500">
                              {notif.sender_id === user?.id ? 'Sent' : 'Received'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-normal leading-5 text-slate-300">{notif.message}</p>
                          <p className="mt-1 text-[10px] text-slate-500">
                            {notif.sender_id === user?.id ? `To ${notif.target_role || 'member'}` : 'From society'}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </button>

          <button type="button" className="relative z-10 group" aria-label="View profile photo">
            <MemberAvatar
              name={user?.name}
              profileImage={profileImage}
              alt="Profile"
              className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border-2 border-slate-600 bg-gradient-to-br from-blue-500 to-purple-600 text-white font-bold transition duration-200 ease-out group-hover:scale-150 group-hover:border-blue-500 group-hover:ring-2 group-hover:ring-blue-400"
            />
          </button>
        </div>
      </div>
    </nav>
  );
}
