import { useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { notificationService } from '@/services/platformService';
import { formatDate } from '@/utils/formatters';

export function NotificationDropdown() {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationService.list(1, 8),
    refetchInterval: 30000,
    retry: false,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => notificationService.markRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllRead = useMutation({
    mutationFn: () => notificationService.markAllRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const unreadCount = data?.unreadCount ?? 0;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications (${unreadCount} unread)`}
        className="relative rounded-lg border border-gray-200 bg-white p-2 text-gray-700 transition-colors hover:bg-gray-50"
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-crimson-700 px-1 text-[11px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 rounded-2xl border border-gray-200 bg-white p-3 shadow-elevated sm:w-96">
          <div className="flex items-center justify-between border-b border-gray-100 pb-2">
            <span className="text-sm font-semibold text-gray-900">Notifications</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllRead.mutate()}
                className="inline-flex items-center gap-1 text-xs font-medium text-crimson-700 hover:text-crimson-800"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="mt-2 max-h-80 space-y-2 overflow-y-auto">
            {!data?.items?.length ? (
              <p className="py-6 text-center text-xs text-gray-500">No notifications yet.</p>
            ) : (
              data.items.map((item) => (
                <div
                  key={item.id}
                  onClick={() => {
                    if (!item.is_read) markRead.mutate(item.id);
                    setOpen(false);
                  }}
                  className={`cursor-pointer rounded-xl border p-3 transition-colors ${
                    item.is_read
                      ? 'border-gray-100 bg-white'
                      : 'border-crimson-100 bg-crimson-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold text-gray-900">{item.title}</p>
                    {!item.is_read && (
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-crimson-700" />
                    )}
                  </div>
                  <p className="mt-1 text-xs text-gray-600">{item.message}</p>
                  {item.delivery_summary && (
                    <p className="mt-1 text-[10px] font-medium text-gray-500">
                      {item.delivery_summary}
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-400">
                    <span>{formatDate(item.created_at)}</span>
                    {item.link && (
                      <Link to={item.link} className="font-medium text-crimson-700 hover:underline">
                        View
                      </Link>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
