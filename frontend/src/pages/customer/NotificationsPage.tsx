import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Check, CheckCheck, ExternalLink, Loader2 } from 'lucide-react';
import { isApiError, notificationsApi } from '../../api/client';
import { AlertBanner, EmptyState, LoadingSpinner } from '../../components/Feedback';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type { NotificationItem } from '../../types/api';
import { formatDateTime } from '../../utils/format';

export function NotificationsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await notificationsApi.list({
        unread_only: unreadOnly || undefined,
        page: 1,
        page_size: 50,
      });
      setItems(res.items);
      setUnreadCount(res.unread_count);
    } catch (err) {
      setError(
        isApiError(err) ? err.message : 'Unable to load notifications.'
      );
    } finally {
      setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (notificationId: string) => {
    setMarkingId(notificationId);
    try {
      const updated = await notificationsApi.markRead(notificationId);
      setItems((prev) =>
        unreadOnly
          ? prev.filter((item) => item.notification_id !== notificationId)
          : prev.map((item) =>
              item.notification_id === notificationId ? updated : item
            )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      showToast({
        type: 'error',
        message: isApiError(err)
          ? err.message
          : 'Failed to mark notification as read.',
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
      setUnreadCount(res.unread_count);
      if (unreadOnly) {
        setItems([]);
      } else {
        setItems((prev) => prev.map((item) => ({ ...item, is_read: true })));
      }
      showToast({
        type: 'success',
        message: 'All notifications marked as read.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        message: isApiError(err)
          ? err.message
          : 'Failed to mark all notifications as read.',
      });
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Updates on your credit limit applications, information requests, and
            decisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Unread only ({unreadCount})</span>
          </label>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              disabled={markingAll}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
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
      </div>

      {error && (
        <AlertBanner
          variant="error"
          title="Could not load notifications"
          message={error}
        />
      )}

      {loading ? (
        <LoadingSpinner label="Loading notifications…" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title={unreadOnly ? 'No unread notifications' : 'No notifications yet'}
          description={
            unreadOnly
              ? 'You have read all of your notifications.'
              : 'Notifications about your credit applications will appear here.'
          }
        />
      ) : (
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {items.map((item) => (
            <div
              key={item.notification_id}
              className={`flex flex-col gap-3 p-5 sm:flex-row sm:items-start sm:justify-between ${
                item.is_read ? 'bg-white' : 'bg-indigo-50/40'
              }`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-2 h-2 w-2 shrink-0 rounded-full ${
                    item.is_read ? 'bg-slate-200' : 'bg-indigo-600'
                  }`}
                />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {item.title}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{item.message}</p>
                  <p className="mt-1.5 text-xs text-slate-400">
                    {formatDateTime(item.created_at)}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 pl-5 sm:pl-0">
                {item.application_id &&
                  (user?.role === 'CUSTOMER' ||
                    user?.role === 'ANALYST' ||
                    user?.role === 'MANAGER') && (
                    <Link
                      to={
                        user.role === 'CUSTOMER'
                          ? `/customer/applications/${item.application_id}`
                          : `/analyst/cases/${item.application_id}`
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <span>
                        {user.role === 'CUSTOMER'
                          ? 'View Application'
                          : 'Inspect Case'}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  )}
                {!item.is_read && (
                  <button
                    type="button"
                    disabled={markingId === item.notification_id}
                    onClick={() => void handleMarkRead(item.notification_id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    {markingId === item.notification_id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    <span>Mark read</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
