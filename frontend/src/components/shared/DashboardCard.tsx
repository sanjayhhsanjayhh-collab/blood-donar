import React from 'react';
import { Card } from '@/components/ui/card';
import { cn } from '@/utils/cn';

export function DashboardCard({
  title,
  value,
  subtitle,
  icon,
  tone = 'neutral',
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  tone?: 'neutral' | 'crimson' | 'emerald' | 'amber';
}) {
  return (
    <Card className="p-5 transition-shadow hover:shadow-elevated">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-gray-900">{value}</p>
          {subtitle && <p className="mt-1 text-xs text-gray-500">{subtitle}</p>}
        </div>
        {icon && (
          <div
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-xl',
              tone === 'crimson' && 'bg-crimson-50 text-crimson-700',
              tone === 'emerald' && 'bg-emerald-50 text-emerald-700',
              tone === 'amber' && 'bg-amber-50 text-amber-700',
              tone === 'neutral' && 'bg-gray-100 text-gray-700'
            )}
          >
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}
