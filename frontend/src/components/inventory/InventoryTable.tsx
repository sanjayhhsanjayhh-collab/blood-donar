import { BloodUnit } from '@/types';
import { BloodGroupBadge } from '@/components/shared/BloodGroupBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import { daysUntil, formatComponentLabel, formatDate } from '@/utils/formatters';

export function InventoryTable({
  units,
  onReserve,
  onIssue,
  onReconcile,
  onEdit,
  readOnly = false,
}: {
  units: BloodUnit[];
  onReserve?: (unit: BloodUnit) => void;
  onIssue?: (unit: BloodUnit) => void;
  onReconcile?: (unit: BloodUnit) => void;
  onEdit?: (unit: BloodUnit) => void;
  readOnly?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-card">
      <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
        <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-600">
          <tr>
            <th className="px-4 py-3.5">Unit ID</th>
            <th className="px-4 py-3.5">Blood / Component</th>
            <th className="px-4 py-3.5">Avail / Res / Iss</th>
            <th className="px-4 py-3.5">Collection</th>
            <th className="px-4 py-3.5">Expiration</th>
            <th className="px-4 py-3.5">Storage</th>
            <th className="px-4 py-3.5">Status</th>
            {!readOnly && <th className="px-4 py-3.5 text-right">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {units.map((u) => {
            const expDays = daysUntil(u.expiration_date);
            const isExpired = expDays <= 0 || u.status === 'expired';
            const expiringSoon = !isExpired && expDays <= 5;
            return (
              <tr key={u.id} className="hover:bg-gray-50/70">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-gray-900">
                  {u.unit_identifier}
                </td>
                <td className="whitespace-nowrap px-4 py-3">
                  <div className="flex items-center gap-2">
                    <BloodGroupBadge bloodGroup={u.blood_group} size="sm" />
                    <span className="text-xs font-medium text-gray-700">
                      {formatComponentLabel(u.component_type)}
                    </span>
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 font-medium text-gray-900">
                  <span className="text-emerald-700">{u.units_available}</span> /{' '}
                  <span className="text-sky-700">{u.units_reserved}</span> /{' '}
                  <span className="text-gray-500">{u.units_issued}</span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                  {formatDate(u.collection_date)}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs">
                  <span
                    className={
                      isExpired
                        ? 'font-semibold text-red-700'
                        : expiringSoon
                          ? 'font-semibold text-amber-700'
                          : 'text-gray-700'
                    }
                  >
                    {formatDate(u.expiration_date)}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs text-gray-600">{u.storage_location}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={u.status} />
                    <StatusBadge status={u.quality_status} />
                  </div>
                </td>
                {!readOnly && (
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="flex justify-end gap-1.5">
                      {onReserve && u.units_available > 0 && !isExpired && u.quality_status === 'passed' && (
                        <Button size="sm" variant="secondary" onClick={() => onReserve(u)}>
                          Reserve
                        </Button>
                      )}
                      {onIssue &&
                        (u.units_available > 0 || u.units_reserved > 0) &&
                        !isExpired &&
                        u.quality_status === 'passed' && (
                          <Button size="sm" onClick={() => onIssue(u)}>
                            Issue
                          </Button>
                        )}
                      {onReconcile && (
                        <Button size="sm" variant="outline" onClick={() => onReconcile(u)}>
                          Reconcile
                        </Button>
                      )}
                      {onEdit && (
                        <Button size="sm" variant="ghost" onClick={() => onEdit(u)}>
                          Edit
                        </Button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
