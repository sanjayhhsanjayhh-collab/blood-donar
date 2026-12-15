import React from 'react';
import { Calendar, Building2, MapPin, Phone } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { BloodGroupBadge } from '@/components/shared/BloodGroupBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { BloodRequest } from '@/types';
import { formatComponentLabel, formatDate } from '@/utils/formatters';

export function RequestCard({
  request,
  actions,
}: {
  request: BloodRequest;
  actions?: React.ReactNode;
}) {
  return (
    <Card className="p-5 transition-shadow hover:shadow-elevated">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <BloodGroupBadge bloodGroup={request.blood_group} size="lg" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-gray-900">
                {formatComponentLabel(request.component_type)} · {request.quantity_units} Unit(s)
              </h3>
              <StatusBadge status={request.priority} />
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-600">
              <Building2 className="h-3.5 w-3.5 text-gray-400" />
              {request.hospital_name}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusBadge status={request.verification_status} />
          <StatusBadge status={request.status} />
        </div>
      </div>

      <p className="mt-3 text-sm text-gray-700">{request.request_reason}</p>

      <div className="mt-4 grid gap-2 border-t border-gray-100 pt-3 text-xs text-gray-600 sm:grid-cols-3">
        <span className="flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-gray-400" />
          {request.city}, {request.district}
        </span>
        <span className="flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-gray-400" />
          Required: {formatDate(request.required_date)}
        </span>
        <span className="flex items-center gap-1.5">
          <Phone className="h-3.5 w-3.5 text-gray-400" />
          {request.medical_contact_name}
          {request.medical_contact_phone ? ` (${request.medical_contact_phone})` : ''}
        </span>
      </div>

      {actions && <div className="mt-4 flex flex-wrap gap-2 border-t border-gray-100 pt-3">{actions}</div>}
    </Card>
  );
}
