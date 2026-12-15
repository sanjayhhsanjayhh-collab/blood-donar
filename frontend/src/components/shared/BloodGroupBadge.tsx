import { cn } from '@/utils/cn';
import { BloodGroup } from '@/types';

export function BloodGroupBadge({
  bloodGroup,
  size = 'md',
  className,
}: {
  bloodGroup: BloodGroup | string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center justify-center rounded-lg border border-crimson-200 bg-crimson-50 font-bold tracking-tight text-crimson-800',
        size === 'sm' && 'px-2 py-0.5 text-xs',
        size === 'md' && 'px-2.5 py-1 text-sm',
        size === 'lg' && 'px-3.5 py-1.5 text-base',
        className
      )}
    >
      {bloodGroup}
    </span>
  );
}
