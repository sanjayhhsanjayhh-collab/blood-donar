import { MapPin, ShieldCheck, Clock, Send, Flag } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BloodGroupBadge } from '@/components/shared/BloodGroupBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { DiscoverableDonor } from '@/types';
import { formatDate } from '@/utils/formatters';

export function DonorCard({
  donor,
  onRequestContact,
  onReport,
  canRequestContact = false,
}: {
  donor: DiscoverableDonor;
  onRequestContact?: (donor: DiscoverableDonor) => void;
  onReport?: (donor: DiscoverableDonor) => void;
  canRequestContact?: boolean;
}) {
  return (
    <Card className="flex flex-col justify-between p-5 transition-shadow hover:shadow-elevated">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <BloodGroupBadge bloodGroup={donor.bloodGroup} size="lg" />
            <div>
              <h3 className="text-base font-semibold text-gray-900">{donor.displayName}</h3>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-600">
                <MapPin className="h-3.5 w-3.5 text-gray-400" />
                {donor.city}, {donor.district} ({donor.pinPrefix})
              </p>
            </div>
          </div>
          <StatusBadge status={donor.availabilityStatus} />
        </div>

        <div className="mt-4 space-y-2 border-t border-gray-100 pt-3 text-xs text-gray-600">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
              <ShieldCheck className="h-3.5 w-3.5" /> Verified Donor Profile
            </span>
            <span>Last donation: {formatDate(donor.lastDonationDate)}</span>
          </div>
          <div className="flex items-start gap-1.5 rounded-lg bg-gray-50 p-2.5 text-[11px] text-gray-600">
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-crimson-700" />
            <span>{donor.intervalCheck.intervalNotice}</span>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
        <span className="text-[11px] text-gray-500">Privacy-protected contact</span>
        <div className="flex items-center gap-2">
          {onReport && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onReport(donor)}
              aria-label={`Report ${donor.displayName}`}
            >
              <Flag className="h-3.5 w-3.5 text-gray-500" />
            </Button>
          )}
          {onRequestContact && (
            <Button
              size="sm"
              variant={canRequestContact ? 'default' : 'secondary'}
              onClick={() => onRequestContact(donor)}
            >
              <Send className="h-3.5 w-3.5" /> Request Contact
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
