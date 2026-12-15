import { cn } from '@/utils/cn';

const STATUS_STYLES: Record<string, string> = {
  verified: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  available: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  passed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  fulfilled: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  accepted: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  pending: 'bg-amber-50 text-amber-800 border-amber-200',
  submitted: 'bg-amber-50 text-amber-800 border-amber-200',
  under_review: 'bg-amber-50 text-amber-800 border-amber-200',
  cooldown: 'bg-amber-50 text-amber-800 border-amber-200',
  quarantined: 'bg-amber-50 text-amber-800 border-amber-200',
  reserved: 'bg-sky-50 text-sky-800 border-sky-200',
  matching_donors: 'bg-sky-50 text-sky-800 border-sky-200',
  partially_fulfilled: 'bg-sky-50 text-sky-800 border-sky-200',
  invited: 'bg-sky-50 text-sky-800 border-sky-200',
  urgent: 'bg-orange-50 text-orange-800 border-orange-200',
  emergency: 'bg-crimson-100 text-crimson-900 border-crimson-300 font-semibold',
  routine: 'bg-gray-100 text-gray-700 border-gray-200',
  unavailable: 'bg-gray-100 text-gray-700 border-gray-200',
  issued: 'bg-gray-100 text-gray-700 border-gray-200',
  cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
  declined: 'bg-gray-100 text-gray-600 border-gray-200',
  rejected: 'bg-red-50 text-red-800 border-red-200',
  suspended: 'bg-red-50 text-red-800 border-red-200',
  expired: 'bg-red-50 text-red-800 border-red-200',
  discarded: 'bg-red-50 text-red-800 border-red-200',
  failed: 'bg-red-50 text-red-800 border-red-200',
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const normalized = status.toLowerCase();
  const style = STATUS_STYLES[normalized] ?? 'bg-gray-100 text-gray-700 border-gray-200';
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize',
        style,
        className
      )}
    >
      {status.replace(/_/g, ' ')}
    </span>
  );
}
