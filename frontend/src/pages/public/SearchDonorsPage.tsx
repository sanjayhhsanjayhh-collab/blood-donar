import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { PublicLayout } from '@/layouts/PublicLayout';
import { DonorCard } from '@/components/donors/DonorCard';
import { DonorFilterValues, SearchFilters } from '@/components/donors/SearchFilters';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Pagination } from '@/components/shared/DialogAndPagination';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label, Select, Textarea } from '@/components/ui/input';
import { donorService } from '@/services/donorService';
import { requestService } from '@/services/requestService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { DiscoverableDonor } from '@/types';

const DEFAULT_FILTERS: DonorFilterValues = {
  bloodGroup: '',
  city: '',
  district: '',
  pinCode: '',
  availability: '',
  intervalEligibleOnly: false,
  sortBy: 'recent',
};

export function SearchDonorsPage() {
  const [filters, setFilters] = useState<DonorFilterValues>(DEFAULT_FILTERS);
  const [page, setPage] = useState(1);
  const [contactTarget, setContactTarget] = useState<DiscoverableDonor | null>(null);
  const [selectedRequestId, setSelectedRequestId] = useState('');
  const [reportTarget, setReportTarget] = useState<DiscoverableDonor | null>(null);
  const [reportReason, setReportReason] = useState('');

  const { user } = useAuth();
  const { toast } = useToast();

  const canSendContact =
    user?.role === 'admin' ||
    (user?.role === 'hospital' && user?.organization_verification_status === 'verified');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['donor-search', filters, page],
    queryFn: () =>
      donorService.search({
        ...filters,
        verifiedOnly: true,
        page,
        limit: 12,
      }),
  });

  const { data: orgRequests } = useQuery({
    queryKey: ['hospital-verified-requests-for-contact'],
    queryFn: () => requestService.list({ verificationStatus: 'verified', limit: 25 }),
    enabled: Boolean(canSendContact),
  });

  const contactMutation = useMutation({
    mutationFn: () => donorService.requestContact(contactTarget!.id, selectedRequestId),
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Privacy-safe contact invitation sent',
        description: 'The donor has been notified and can respond from their dashboard.',
      });
      setContactTarget(null);
      setSelectedRequestId('');
    },
    onError: (err) => {
      toast({ variant: 'error', title: 'Could not send request', description: err.message });
    },
  });

  const reportMutation = useMutation({
    mutationFn: () => donorService.reportDonor(reportTarget!.id, reportReason),
    onSuccess: () => {
      toast({
        variant: 'info',
        title: 'Report submitted',
        description: 'Administrators have received this report for review.',
      });
      setReportTarget(null);
      setReportReason('');
    },
    onError: (err) => {
      toast({ variant: 'error', title: 'Report failed', description: err.message });
    },
  });

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Search Verified Donors</h1>
          <p className="mt-2 text-sm text-gray-600">
            Discover verified donors who have opted in to discovery. Exact home addresses and
            personal phone numbers are never publicly exposed.
          </p>
        </div>

        <SearchFilters
          values={filters}
          onChange={(next) => {
            setFilters(next);
            setPage(1);
          }}
          onReset={() => {
            setFilters(DEFAULT_FILTERS);
            setPage(1);
          }}
        />

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-crimson-100 bg-crimson-50/70 px-4 py-2.5 text-xs text-crimson-900">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            Displayed interval indicators do not certify medical eligibility. Qualified healthcare
            staff must screen donors before collection.
          </span>
        </div>

        <div className="mt-6">
          {Number(data?.pendingDonorsCount ?? 0) > 0 && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900">
              {data?.pendingDonorsCount} registered donor profile(s) are currently awaiting
              administrator verification before appearing in public search.
            </div>
          )}
          {isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : isError ? (
            <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
          ) : !data?.items?.length ? (
            <EmptyState
              title="No matching verified donors found"
              description="Only administrator-verified donors with Public Discovery Consent enabled appear here. Newly registered donors must be verified by an admin first, or try broadening your filters."
              actionLabel="Clear filters"
              onAction={() => {
                setFilters(DEFAULT_FILTERS);
                setPage(1);
              }}
            />
          ) : (
            <>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {data.items.map((donor) => (
                  <DonorCard
                    key={donor.id}
                    donor={donor}
                    canRequestContact={Boolean(canSendContact)}
                    onRequestContact={(d) => setContactTarget(d)}
                    onReport={user ? (d) => setReportTarget(d) : undefined}
                  />
                ))}
              </div>
              <Pagination meta={data.pagination} onPageChange={setPage} />
            </>
          )}
        </div>
      </div>

      {/* Privacy-Safe Contact Modal */}
      <Dialog
        open={Boolean(contactTarget)}
        onOpenChange={(open) => !open && setContactTarget(null)}
        title="Privacy-Safe Donor Outreach"
        description="Contact invitations are routed securely through LIFE LINK without exposing personal phone numbers."
      >
        {canSendContact ? (
          <div className="space-y-4">
            <div>
              <Label htmlFor="select-req">Link to Verified Blood Request</Label>
              <Select
                id="select-req"
                value={selectedRequestId}
                onChange={(e) => setSelectedRequestId(e.target.value)}
              >
                <option value="">Select a verified request...</option>
                {(orgRequests?.items ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.blood_group} · {r.component_type} ({r.quantity_units}u) — {r.city}
                  </option>
                ))}
              </Select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setContactTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={!selectedRequestId || contactMutation.isPending}
                onClick={() => contactMutation.mutate()}
              >
                {contactMutation.isPending ? 'Sending...' : 'Send Match Invitation'}
              </Button>
            </div>
          </div>
        ) : user ? (
          <div className="space-y-4 text-sm text-gray-600">
            <p>
              To protect donor privacy, only verified hospitals, blood banks, and administrators can
              send match invitations linked to a verified blood request.
              {user.role === 'hospital' &&
                ' Your organization is currently pending administrator verification.'}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setContactTarget(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-sm text-gray-600">
            <p>
              To protect donor privacy, only verified hospitals, blood banks, and administrators can
              send match invitations linked to a verified blood request.
            </p>
            <div className="flex justify-end gap-2">
              <Link to="/login">
                <Button>Sign in as Verified Hospital</Button>
              </Link>
            </div>
          </div>
        )}
      </Dialog>

      {/* Report Donor Modal */}
      <Dialog
        open={Boolean(reportTarget)}
        onOpenChange={(open) => !open && setReportTarget(null)}
        title="Report Donor Profile"
        description="Flag inaccurate information or suspicious behavior for administrator review."
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="report-reason">Reason</Label>
            <Textarea
              id="report-reason"
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the concern..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReportTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={reportReason.trim().length < 5 || reportMutation.isPending}
              onClick={() => reportMutation.mutate()}
            >
              Submit Report
            </Button>
          </div>
        </div>
      </Dialog>
    </PublicLayout>
  );
}
