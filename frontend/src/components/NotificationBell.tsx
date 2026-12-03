import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Check, CheckCheck, ExternalLink, Loader2 } from 'lucide-react';
import { isApiError, notificationsApi } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import type { NotificationItem } from '../types/api';
import { formatDateTime, formatRelativeTime } from '../utils/format';

const POLL_INTERVAL_MS = 45_000;

export function NotificationBell() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const fetchNotifications = useCallback(async (silent = true) => {
    try {
      const res = await notificationsApi.list({ page: 1, page_size: 10 });
      setItems(res.items);
      setUnreadCount(res.unread_count);
    } catch (err) {
      if (!silent) {
        showToast({
          type: 'error',
          title: 'Notifications unavailable',
          message: isApiError(err) ? err.message : 'Could not load notifications.',
        });
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  // Fetch on mount + poll every 45 seconds
  useEffect(() => {
    void fetchNotifications(true);
    const timerId = window.setInterval(() => {
      void fetchNotifications(true);
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(timerId);
  }, [fetchNotifications]);

  // Close dropdown when clicking outside or pressing Escape
  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      void fetchNotifications(false);
    }
  };

  const handleMarkRead = async (notificationId: string) => {
    setMarkingId(notificationId);
    try {
      const updated = await notificationsApi.markRead(notificationId);
      setItems((prev) =>
        prev.map((item) =>
          item.notification_id === notificationId ? updated : item
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      showToast({
        type: 'error',
        message: isApiError(err) ? err.message : 'Failed to mark notification as read.',
      });
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return;
    setMarkingAll(true);
    try {
      const res = await notificationsApi.markAllRead();
      setItems((prev) => prev.map((item) => ({ ...item, is_read: true })));
      setUnreadCount(res.unread_count);
    } catch (err) {
      showToast({
        type: 'error',
        message: isApiError(err) ? err.message : 'Failed to mark all notifications as read.',
      });
    } finally {
      setMarkingAll(false);
    }
  };

  const handleNotificationClick = async (item: NotificationItem) => {
    if (!item.is_read) {
      void handleMarkRead(item.notification_id);
    }
    if (item.application_id) {
      if (user?.role === 'CUSTOMER') {
        setOpen(false);
        navigate(`/customer/applications/${item.application_id}`);
      } else if (user?.role === 'ANALYST' || user?.role === 'MANAGER') {
        setOpen(false);
        navigate(`/analyst/cases/${item.application_id}`);
      }
    }
  };

  const notificationsPagePath = user
    ? `/${user.role.toLowerCase()}/notifications`
    : '/customer/notifications';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
        aria-haspopup="true"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 mt-2 w-80 origin-top-right rounded-2xl border border-slate-200 bg-white shadow-xl ring-1 ring-slate-900/5 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
                  {unreadCount} new
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={markingAll}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 transition-colors hover:bg-indigo-50 disabled:opacity-50"
              >
                {markingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCheck className="h-3.5 w-3.5" />
                )}
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {loading && items.length === 0 ? (
              <div className="flex items-center justify-center py-10 text-sm text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-600" />
                Loading notifications…
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-2 text-sm font-medium text-slate-700">
                  You&apos;re all caught up
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  No notifications yet.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const isClickable = Boolean(
                  item.application_id &&
                    (user?.role === 'CUSTOMER' ||
                      user?.role === 'ANALYST' ||
                      user?.role === 'MANAGER')
                );
                return (
                  <div
                    key={item.notification_id}
                    className={`flex items-start gap-3 px-4 py-3 transition-colors ${
                      item.is_read
                        ? 'bg-white hover:bg-slate-50'
                        : 'bg-indigo-50/40 hover:bg-indigo-50/70'
                    }`}
                  >
                    <div className="mt-1.5 shrink-0">
                      <span
                        className={`block h-2 w-2 rounded-full ${
                          item.is_read ? 'bg-slate-200' : 'bg-indigo-600'
                        }`}
                      />
                    </div>
                    <div
                      className={`min-w-0 flex-1 ${isClickable ? 'cursor-pointer' : ''}`}
                      onClick={
                        isClickable
                          ? () => void handleNotificationClick(item)
                          : undefined
                      }
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {item.title}
                        </p>
                        {isClickable && (
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                        {item.message}
                      </p>
                      <p
                        className="mt-1 text-[11px] text-slate-400"
                        title={formatDateTime(item.created_at)}
                      >
                        {formatRelativeTime(item.created_at)}
                      </p>
                    </div>
                    {!item.is_read && (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(item.notification_id)}
                        disabled={markingId === item.notification_id}
                        title="Mark as read"
                        aria-label="Mark as read"
                        className="mt-0.5 shrink-0 rounded-lg p-1 text-slate-400 transition-colors hover:bg-white hover:text-indigo-600 disabled:opacity-50"
                      >
                        {markingId === item.notification_id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2.5 text-center rounded-b-2xl">
            <Link
              to={notificationsPagePath}
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
