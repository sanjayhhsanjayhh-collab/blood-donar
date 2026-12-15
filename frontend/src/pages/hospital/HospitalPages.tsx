import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Building2, ClipboardList, Package, Plus, ScanSearch, Users } from 'lucide-react';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { DashboardCard } from '@/components/shared/DashboardCard';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Pagination } from '@/components/shared/DialogAndPagination';
import { DonorCard } from '@/components/donors/DonorCard';
import { DonorFilterValues, SearchFilters } from '@/components/donors/SearchFilters';
import { RequestCard } from '@/components/requests/RequestCard';
import { InventoryTable } from '@/components/inventory/InventoryTable';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { organizationService } from '@/services/platformService';
import { requestService } from '@/services/requestService';
import { donorService } from '@/services/donorService';
import { inventoryService } from '@/services/inventoryService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { BLOOD_COMPONENTS, BLOOD_GROUPS } from '@/utils/bloodCompatibility';
import { BloodRequest, BloodUnit, DiscoverableDonor } from '@/types';
import { formatComponentLabel, formatDate } from '@/utils/formatters';

export function HospitalDashboard() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['hospital-org-me'],
    queryFn: () => organizationService.getMe(),
  });

  const org = data?.organization as Record<string, unknown> | undefined;

  return (
    <DashboardLayout title="Hospital & Blood Bank Dashboard">
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <div className="space-y-6">
          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-crimson-50 text-crimson-700">
                  <Building2 className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-lg font-semibold text-gray-900">{String(org?.name ?? '')}</h2>
                  <p className="text-xs text-gray-600">
                    License: {String(org?.license_number ?? '')} · {String(org?.city ?? '')},{' '}
                    {String(org?.district ?? '')}
                  </p>
                </div>
              </div>
              <StatusBadge status={String(org?.verification_status ?? 'pending')} />
            </div>
            {org?.verification_status !== 'verified' && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Your organization is pending administrator verification. Inventory management and
                  donor outreach unlock once verified.
                </span>
              </div>
            )}
          </Card>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DashboardCard
              title="Active Requests"
              value={data?.requestStats?.active_requests ?? 0}
              subtitle={`${data?.requestStats?.pending_verification ?? 0} pending verification`}
              icon={<ClipboardList className="h-5 w-5" />}
              tone="crimson"
            />
            <DashboardCard
              title="Fulfilled Requests"
              value={data?.requestStats?.fulfilled_requests ?? 0}
              subtitle="Completed requests"
              tone="emerald"
            />
            <DashboardCard
              title="Units Available"
              value={data?.inventoryStats?.total_available ?? 0}
              subtitle={`${data?.inventoryStats?.total_reserved ?? 0} reserved`}
              icon={<Package className="h-5 w-5" />}
            />
            <DashboardCard
              title="Expiring Within 5 Days"
              value={data?.inventoryStats?.expiring_soon ?? 0}
              subtitle="Requires priority review"
              tone="amber"
            />
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}

export function HospitalRequestsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  const [matchesTarget, setMatchesTarget] = useState<BloodRequest | null>(null);

  const [form, setForm] = useState({
    bloodGroup: 'O+',
    componentType: 'packed_rbc',
    quantityUnits: 2,
    city: 'Mumbai',
    district: 'Mumbai City',
    requiredDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    priority: 'urgent',
    medicalContactName: '',
    medicalContactPhone: '',
    requestReason: '',
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['hospital-requests'],
    queryFn: () => requestService.list({ limit: 30 }),
  });

  const { data: matchDetails, isLoading: matchesLoading } = useQuery({
    queryKey: ['request-matches', matchesTarget?.id],
    queryFn: () => requestService.listMatches(matchesTarget!.id),
    enabled: Boolean(matchesTarget),
  });

  const { user } = useAuth();
  const isVerifiedOrg =
    user?.role === 'admin' ||
    (user?.role === 'hospital' && user?.organization_verification_status === 'verified');

  const createMutation = useMutation({
    mutationFn: () => requestService.create(form),
    onSuccess: (res) => {
      toast({
        variant: 'success',
        title: 'Blood request submitted',
        description:
          res.request.verification_status === 'verified'
            ? `Automatically matched & notified ${res.autoMatchedCount ?? 0} compatible donor(s) via In-app, Email & Phone.`
            : 'Request is queued for administrative verification.',
      });
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ['hospital-requests'] });
      queryClient.invalidateQueries({ queryKey: ['hospital-verified-requests-select'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Submission blocked', description: err.message }),
  });

  const statusMutation = useMutation({
    mutationFn: (args: { id: string; status: string; fulfilledUnits?: number }) =>
      requestService.updateStatus(args.id, {
        status: args.status,
        fulfilledUnits: args.fulfilledUnits,
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Request status updated' });
      queryClient.invalidateQueries({ queryKey: ['hospital-requests'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Update failed', description: err.message }),
  });

  const autoMatchMutation = useMutation({
    mutationFn: (requestId: string) => requestService.autoMatchDonors(requestId),
    onSuccess: (res) => {
      toast({
        variant: 'success',
        title: 'Compatible donors matched & notified',
        description: `${res.matchedCount} new invitation(s) sent (${res.totalCompatibleDonors} compatible verified donor(s) alerted via In-app, Email & Phone).`,
      });
      queryClient.invalidateQueries({ queryKey: ['hospital-requests'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Auto-match failed', description: err.message }),
  });

  const completeDonationMutation = useMutation({
    mutationFn: (args: { requestId: string; matchId: string }) =>
      requestService.completeMatchDonation(args.requestId, args.matchId, { unitsDonated: 1 }),
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Donation recorded',
        description: 'Donor history, cooldown interval, and request fulfillment were updated.',
      });
      queryClient.invalidateQueries({ queryKey: ['request-matches', matchesTarget?.id] });
      queryClient.invalidateQueries({ queryKey: ['hospital-requests'] });
      queryClient.invalidateQueries({ queryKey: ['hospital-org-me'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Could not record donation', description: err.message }),
  });

  return (
    <DashboardLayout title="Hospital Blood Requests">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600">
          {isVerifiedOrg
            ? 'Requests from your verified facility are automatically cleared and sent to compatible matching donor profiles.'
            : 'Your organization is pending admin verification; submitted requests require verification until approved.'}
        </p>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New Blood Request
        </Button>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !data?.items?.length ? (
        <EmptyState
          title="No blood requests submitted"
          description="Create a verified hospital blood request when units or compatible donors are needed."
          actionLabel="Create Request"
          onAction={() => setCreateOpen(true)}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.items.map((req) => (
            <RequestCard
              key={req.id}
              request={req}
              actions={
                <>
                  {req.verification_status === 'verified' &&
                    ['verified', 'matching_donors', 'partially_fulfilled'].includes(req.status) && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            navigate(
                              `/hospital/find-donors?requestId=${req.id}&bloodGroup=${encodeURIComponent(req.blood_group)}&city=${encodeURIComponent(req.city)}`
                            )
                          }
                        >
                          <Users className="h-3.5 w-3.5" /> Find Donors
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={autoMatchMutation.isPending}
                          onClick={() => autoMatchMutation.mutate(req.id)}
                        >
                          Notify Matched Donors
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setMatchesTarget(req)}>
                          Matches ({req.accepted_matches_count ?? 0}/{req.matches_count ?? 0})
                        </Button>
                        <Button
                          size="sm"
                          onClick={() =>
                            statusMutation.mutate({
                              id: req.id,
                              status: 'fulfilled',
                              fulfilledUnits: req.quantity_units,
                            })
                          }
                        >
                          Mark Fulfilled
                        </Button>
                      </>
                    )}
                  {!['fulfilled', 'cancelled', 'rejected'].includes(req.status) && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => statusMutation.mutate({ id: req.id, status: 'cancelled' })}
                    >
                      Cancel Request
                    </Button>
                  )}
                </>
              }
            />
          ))}
        </div>
      )}

      <Dialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Submit Blood Request"
        description="Duplicate active requests for the same clinical contact and date are automatically blocked."
      >
        <form
          onSubmit={(e: React.FormEvent) => {
            e.preventDefault();
            createMutation.mutate();
          }}
          className="space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="cr-bg">Blood Group</Label>
              <Select
                id="cr-bg"
                value={form.bloodGroup}
                onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="cr-comp">Component</Label>
              <Select
                id="cr-comp"
                value={form.componentType}
                onChange={(e) => setForm({ ...form, componentType: e.target.value })}
              >
                {BLOOD_COMPONENTS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="cr-qty">Units Needed</Label>
              <Input
                id="cr-qty"
                type="number"
                min={1}
                max={100}
                value={form.quantityUnits}
                onChange={(e) => setForm({ ...form, quantityUnits: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label htmlFor="cr-priority">Priority</Label>
              <Select
                id="cr-priority"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="routine">Routine</option>
                <option value="urgent">Urgent</option>
                <option value="emergency">Emergency</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="cr-date">Required Date</Label>
              <Input
                id="cr-date"
                type="date"
                required
                value={form.requiredDate}
                onChange={(e) => setForm({ ...form, requiredDate: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="cr-city">City</Label>
              <Input
                id="cr-city"
                required
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="cr-district">District</Label>
              <Input
                id="cr-district"
                required
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="cr-contact-name">Medical Contact Name</Label>
              <Input
                id="cr-contact-name"
                required
                value={form.medicalContactName}
                onChange={(e) => setForm({ ...form, medicalContactName: e.target.value })}
              />
            </div>
          </div>
          <div>
            <Label htmlFor="cr-contact-phone">Medical Contact Phone</Label>
            <Input
              id="cr-contact-phone"
              required
              value={form.medicalContactPhone}
              onChange={(e) => setForm({ ...form, medicalContactPhone: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="cr-reason">Clinical Reason (No patient PII)</Label>
            <Textarea
              id="cr-reason"
              required
              value={form.requestReason}
              onChange={(e) => setForm({ ...form, requestReason: e.target.value })}
              placeholder="e.g. Surgical trauma standby crossmatch"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Submitting...' : 'Submit Request'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(matchesTarget)}
        onOpenChange={(open) => !open && setMatchesTarget(null)}
        title="Donor Matches & Responses"
        description={
          matchesTarget
            ? `${matchesTarget.blood_group} · ${matchesTarget.city} (Contact details appear only when accepted with donor consent)`
            : undefined
        }
      >
        {matchesLoading ? (
          <LoadingSkeleton rows={2} />
        ) : !matchDetails?.items?.length ? (
          <p className="py-4 text-sm text-gray-500">
            No donor invitations or offers yet. Click Find Donors to invite compatible verified donors.
          </p>
        ) : (
          <div className="space-y-3">
            {matchDetails.items.map((m) => (
              <div key={m.id} className="rounded-xl border border-gray-200 p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-900">
                    {m.donorDisplayName} ({m.bloodGroup} · {m.city})
                  </span>
                  <StatusBadge status={m.status} />
                </div>
                {m.donorMessage && <p className="mt-1.5 text-gray-700">{m.donorMessage}</p>}
                {m.contactPhone || m.contactEmail ? (
                  <p className="mt-1.5 font-medium text-emerald-700">
                    Consented Contact: {m.contactPhone ?? ''} {m.contactEmail ? `· ${m.contactEmail}` : ''}
                  </p>
                ) : (
                  <p className="mt-1 text-gray-400">Contact details hidden until donor accepts & consents.</p>
                )}
                {m.status === 'accepted' && matchesTarget && (
                  <div className="mt-2">
                    <Button
                      size="sm"
                      disabled={completeDonationMutation.isPending}
                      onClick={() =>
                        completeDonationMutation.mutate({
                          requestId: matchesTarget.id,
                          matchId: m.id,
                        })
                      }
                    >
                      Record Completed Donation (1u)
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Dialog>
    </DashboardLayout>
  );
}

export function HospitalInventoryPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();
  const [addOpen, setAddOpen] = useState(false);

  const isVerifiedOrg =
    user?.role === 'admin' ||
    (user?.role === 'hospital' && user?.organization_verification_status === 'verified');
  const [actionUnit, setActionUnit] = useState<{
    unit: BloodUnit;
    mode: 'reserve' | 'issue' | 'reconcile';
  } | null>(null);
  const [actionQty, setActionQty] = useState(1);
  const [actionNotes, setActionNotes] = useState('');
  const [fromReserved, setFromReserved] = useState(false);
  const [reconcileAction, setReconcileAction] = useState<'release' | 'discard' | 'reconcile'>('discard');
  const [editUnit, setEditUnit] = useState<BloodUnit | null>(null);
  const [editStorage, setEditStorage] = useState('');
  const [editQuality, setEditQuality] = useState('passed');

  const today = new Date().toISOString().slice(0, 10);
  const defaultExp = new Date(Date.now() + 35 * 86400000).toISOString().slice(0, 10);

  const [newUnit, setNewUnit] = useState({
    unitIdentifier: '',
    bloodGroup: 'O+',
    componentType: 'packed_rbc',
    unitsTotal: 1,
    collectionDate: today,
    expirationDate: defaultExp,
    storageLocation: 'Cold Room A',
    qualityStatus: 'passed',
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['hospital-inventory'],
    queryFn: () => inventoryService.list({ limit: 50 }),
    enabled: Boolean(isVerifiedOrg),
  });

  const { data: movements } = useQuery({
    queryKey: ['hospital-inventory-movements'],
    queryFn: () => inventoryService.listMovements(),
    enabled: Boolean(isVerifiedOrg),
  });

  const addMutation = useMutation({
    mutationFn: () => inventoryService.addUnit(newUnit),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Blood unit recorded' });
      setAddOpen(false);
      queryClient.invalidateQueries({ queryKey: ['hospital-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['hospital-inventory-movements'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Add failed', description: err.message }),
  });

  const actionMutation = useMutation({
    mutationFn: () => {
      const target = actionUnit!;
      if (target.mode === 'reserve') {
        return inventoryService.reserveUnit(target.unit.id, {
          quantity: actionQty,
          notes: actionNotes || undefined,
        });
      }
      if (target.mode === 'issue') {
        return inventoryService.issueUnit(target.unit.id, {
          quantity: actionQty,
          fromReserved,
          notes: actionNotes || undefined,
        });
      }
      return inventoryService.reconcileUnit(target.unit.id, {
        action: reconcileAction,
        quantity: actionQty,
        notes: actionNotes || `Inventory ${reconcileAction}`,
      });
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Inventory updated transactionally' });
      setActionUnit(null);
      setActionNotes('');
      queryClient.invalidateQueries({ queryKey: ['hospital-inventory'] });
      queryClient.invalidateQueries({ queryKey: ['hospital-inventory-movements'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Action blocked', description: err.message }),
  });

  const scanMutation = useMutation({
    mutationFn: () => inventoryService.scanExpiry(),
    onSuccess: (res) => {
      toast({
        variant: 'info',
        title: 'Expiry check complete',
        description: `Marked ${res.markedExpiredCount} expired; ${res.expiringSoonCount} expiring within 5 days.`,
      });
      queryClient.invalidateQueries({ queryKey: ['hospital-inventory'] });
    },
  });

  const editMutation = useMutation({
    mutationFn: () =>
      inventoryService.updateUnit(editUnit!.id, {
        storageLocation: editStorage,
        qualityStatus: editQuality,
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Unit quality & storage updated' });
      setEditUnit(null);
      queryClient.invalidateQueries({ queryKey: ['hospital-inventory'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Update failed', description: err.message }),
  });

  const selectedComp = BLOOD_COMPONENTS.find((c) => c.value === newUnit.componentType);

  if (!isVerifiedOrg) {
    return (
      <DashboardLayout title="Blood Inventory Management">
        <Card className="border-amber-200 bg-amber-50/70 p-6 text-sm text-amber-950">
          <p className="font-semibold">Organization Verification Required</p>
          <p className="mt-1 text-xs leading-relaxed">
            Your hospital or blood bank is currently{' '}
            <strong>{user?.organization_verification_status ?? 'pending'}</strong>. Blood inventory
            tracking, reservations, and unit issuance unlock automatically once an administrator
            verifies your organization under <em>Admin → Hospitals &amp; Banks</em>.
          </p>
        </Card>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout title="Blood Inventory Management">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-gray-600">
          Transaction-safe stock tracking with component-specific storage durations.
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => scanMutation.mutate()} disabled={scanMutation.isPending}>
            <ScanSearch className="h-4 w-4" /> Scan Expiry
          </Button>
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add Unit Lot
          </Button>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !data?.items?.length ? (
        <EmptyState
          title="No inventory units recorded"
          description="Add blood unit records to begin tracking available, reserved, and issued stock."
          actionLabel="Add Blood Unit"
          onAction={() => setAddOpen(true)}
        />
      ) : (
        <InventoryTable
          units={data.items}
          onReserve={(unit) => {
            setActionQty(1);
            setActionUnit({ unit, mode: 'reserve' });
          }}
          onIssue={(unit) => {
            setActionQty(1);
            setFromReserved(unit.units_reserved > 0);
            setActionUnit({ unit, mode: 'issue' });
          }}
          onReconcile={(unit) => {
            setActionQty(1);
            setReconcileAction(unit.units_reserved > 0 ? 'release' : 'discard');
            setActionUnit({ unit, mode: 'reconcile' });
          }}
          onEdit={(unit) => {
            setEditStorage(unit.storage_location);
            setEditQuality(unit.quality_status);
            setEditUnit(unit);
          }}
        />
      )}

      <section className="mt-8">
        <h2 className="mb-3 text-lg font-semibold text-gray-900">Inventory Movement History</h2>
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-card">
          <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
            <thead className="bg-gray-50 font-semibold uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Unit ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Available Shift</th>
                <th className="px-4 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(movements?.items ?? []).map((m) => (
                <tr key={String(m.id)}>
                  <td className="px-4 py-2.5 text-gray-600">{formatDate(String(m.created_at))}</td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-gray-900">
                    {String(m.unit_identifier)}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={String(m.transaction_type)} />
                  </td>
                  <td className="px-4 py-2.5 font-medium text-gray-900">{String(m.quantity)}</td>
                  <td className="px-4 py-2.5 text-gray-600">
                    {String(m.previous_available)} → {String(m.new_available)}
                  </td>
                  <td className="px-4 py-2.5 text-gray-600">{String(m.notes ?? '—')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <Dialog
        open={addOpen}
        onOpenChange={setAddOpen}
        title="Add Traceable Blood Unit"
        description={
          selectedComp
            ? `${selectedComp.label}: max ${selectedComp.shelfLifeDays}-day shelf life (${selectedComp.storage})`
            : undefined
        }
      >
        <form
          onSubmit={(e: React.FormEvent) => {
            e.preventDefault();
            addMutation.mutate();
          }}
          className="space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="add-uid">Unit Identifier (Unique)</Label>
              <Input
                id="add-uid"
                required
                placeholder="e.g. MGH-RBC-2026-0999"
                value={newUnit.unitIdentifier}
                onChange={(e) => setNewUnit({ ...newUnit, unitIdentifier: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="add-bg">Blood Group</Label>
              <Select
                id="add-bg"
                value={newUnit.bloodGroup}
                onChange={(e) => setNewUnit({ ...newUnit, bloodGroup: e.target.value })}
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>
                    {bg}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="add-comp">Component</Label>
              <Select
                id="add-comp"
                value={newUnit.componentType}
                onChange={(e) => setNewUnit({ ...newUnit, componentType: e.target.value })}
              >
                {BLOOD_COMPONENTS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label} ({c.shelfLifeDays}d)
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <Label htmlFor="add-qty">Units</Label>
              <Input
                id="add-qty"
                type="number"
                min={1}
                value={newUnit.unitsTotal}
                onChange={(e) => setNewUnit({ ...newUnit, unitsTotal: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label htmlFor="add-col">Collection Date</Label>
              <Input
                id="add-col"
                type="date"
                required
                value={newUnit.collectionDate}
                onChange={(e) => setNewUnit({ ...newUnit, collectionDate: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="add-exp">Expiration Date</Label>
              <Input
                id="add-exp"
                type="date"
                required
                value={newUnit.expirationDate}
                onChange={(e) => setNewUnit({ ...newUnit, expirationDate: e.target.value })}
              />
            </div>
          </div>
            <div>
              <Label htmlFor="add-loc">Storage Location</Label>
              <Input
                id="add-loc"
                required
                value={newUnit.storageLocation}
                onChange={(e) => setNewUnit({ ...newUnit, storageLocation: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="add-qual">Quality Status</Label>
              <Select
                id="add-qual"
                value={newUnit.qualityStatus}
                onChange={(e) => setNewUnit({ ...newUnit, qualityStatus: e.target.value })}
              >
                <option value="passed">Passed (Cleared)</option>
                <option value="quarantined">Quarantined (Hold)</option>
              </Select>
            </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={addMutation.isPending}>
              {addMutation.isPending ? 'Saving...' : 'Add Unit'}
            </Button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={Boolean(actionUnit)}
        onOpenChange={(open) => !open && setActionUnit(null)}
        title={`${actionUnit?.mode.toUpperCase()} — ${actionUnit?.unit.unit_identifier ?? ''}`}
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="act-qty">Quantity</Label>
            <Input
              id="act-qty"
              type="number"
              min={1}
              value={actionQty}
              onChange={(e) => setActionQty(Number(e.target.value))}
            />
          </div>
          {actionUnit?.mode === 'issue' && (
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={fromReserved}
                onChange={(e) => setFromReserved(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-crimson-700"
              />
              Issue from reserved units ({actionUnit.unit.units_reserved} reserved)
            </label>
          )}
          {actionUnit?.mode === 'reconcile' && (
            <div>
              <Label htmlFor="rec-action">Reconciliation Action</Label>
              <Select
                id="rec-action"
                value={reconcileAction}
                onChange={(e) =>
                  setReconcileAction(e.target.value as 'release' | 'discard' | 'reconcile')
                }
              >
                <option value="release">Release Reserved → Available</option>
                <option value="discard">Discard Damaged / Unusable</option>
                <option value="reconcile">Manual Stock Reconciliation</option>
              </Select>
            </div>
          )}
          <div>
            <Label htmlFor="act-notes">Notes</Label>
            <Textarea
              id="act-notes"
              value={actionNotes}
              onChange={(e) => setActionNotes(e.target.value)}
              placeholder="Audit trail note..."
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setActionUnit(null)}>
              Cancel
            </Button>
            <Button onClick={() => actionMutation.mutate()} disabled={actionMutation.isPending}>
              Confirm
            </Button>
          </div>
        </div>
      </Dialog>
      <Dialog
        open={Boolean(editUnit)}
        onOpenChange={(open) => !open && setEditUnit(null)}
        title={`Edit Unit — ${editUnit?.unit_identifier ?? ''}`}
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="edit-loc">Storage Location</Label>
            <Input
              id="edit-loc"
              value={editStorage}
              onChange={(e) => setEditStorage(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="edit-qual">Quality Status</Label>
            <Select
              id="edit-qual"
              value={editQuality}
              onChange={(e) => setEditQuality(e.target.value)}
            >
              <option value="passed">Passed</option>
              <option value="quarantined">Quarantined</option>
              <option value="failed">Failed</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditUnit(null)}>
              Cancel
            </Button>
            <Button onClick={() => editMutation.mutate()} disabled={editMutation.isPending}>
              Save Changes
            </Button>
          </div>
        </div>
      </Dialog>
    </DashboardLayout>
  );
}

export function HospitalFulfillmentPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['hospital-org-me'],
    queryFn: () => organizationService.getMe(),
  });

  return (
    <DashboardLayout title="Fulfillment History">
      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : !data?.fulfillmentHistory?.length ? (
        <EmptyState
          title="No fulfilled requests yet"
          description="Partially or fully fulfilled blood requests for your organization will appear here."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-card">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">Blood Group</th>
                <th className="px-4 py-3">Component</th>
                <th className="px-4 py-3">Fulfilled / Requested</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.fulfillmentHistory.map((item) => (
                <tr key={String(item.id)}>
                  <td className="px-4 py-3 font-semibold text-crimson-800">
                    {String(item.blood_group)}
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {formatComponentLabel(String(item.component_type))}
                  </td>
                  <td className="px-4 py-3 text-gray-900">
                    {String(item.fulfilled_units)} / {String(item.quantity_units)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={String(item.priority)} />
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={String(item.status)} />
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-500">
                    {formatDate(String(item.updated_at))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </DashboardLayout>
  );
}

export function HospitalFindDonorsPage() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { toast } = useToast();

  const [filters, setFilters] = useState<DonorFilterValues>({
    bloodGroup: searchParams.get('bloodGroup') || '',
    city: searchParams.get('city') || '',
    district: '',
    pinCode: '',
    availability: '',
    intervalEligibleOnly: false,
    sortBy: 'recent',
  });
  const [page, setPage] = useState(1);
  const [contactTarget, setContactTarget] = useState<DiscoverableDonor | null>(null);
  const [selectedRequestId, setSelectedRequestId] = useState(searchParams.get('requestId') || '');

  const isVerifiedOrg =
    user?.role === 'admin' ||
    (user?.role === 'hospital' && user?.organization_verification_status === 'verified');

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['hospital-donor-search', filters, page],
    queryFn: () => donorService.search({ ...filters, verifiedOnly: true, page, limit: 12 }),
  });

  const { data: orgRequests } = useQuery({
    queryKey: ['hospital-verified-requests-select'],
    queryFn: () => requestService.list({ verificationStatus: 'verified', limit: 30 }),
    enabled: Boolean(isVerifiedOrg),
  });

  useEffect(() => {
    if (!selectedRequestId && orgRequests?.items?.length) {
      setSelectedRequestId(orgRequests.items[0]!.id);
    }
  }, [selectedRequestId, orgRequests]);

  const contactMutation = useMutation({
    mutationFn: () => donorService.requestContact(contactTarget!.id, selectedRequestId),
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Match invitation sent',
        description: 'The donor has been notified and can respond from their dashboard.',
      });
      setContactTarget(null);
    },
    onError: (err) => toast({ variant: 'error', title: 'Could not invite donor', description: err.message }),
  });

  return (
    <DashboardLayout title="Find Verified Donors">
      {!isVerifiedOrg && (
        <Card className="mb-5 border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
          Your hospital or blood bank is currently pending administrator verification. You can search
          anonymized verified donors now, and match invitations will unlock once your organization
          is verified.
        </Card>
      )}

      <SearchFilters
        values={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        onReset={() => {
          setFilters({
            bloodGroup: '',
            city: '',
            district: '',
            pinCode: '',
            availability: '',
            intervalEligibleOnly: false,
            sortBy: 'recent',
          });
          setPage(1);
        }}
      />

      <div className="mt-6">
        {Number(data?.pendingDonorsCount ?? 0) > 0 && (
          <Card className="mb-4 border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-900">
            {data?.pendingDonorsCount} newly registered donor profile(s) are currently awaiting
            administrator verification in <em>Admin → Users &amp; Donors</em> before becoming
            discoverable.
          </Card>
        )}
        {isLoading ? (
          <LoadingSkeleton rows={4} />
        ) : isError ? (
          <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
        ) : !data?.items?.length ? (
          <EmptyState
            title="No verified consenting donors match these filters"
            description="Only administrator-verified donors with Public Discovery Consent enabled appear here. Clear filters or check Admin → Users & Donors."
            actionLabel="Clear filters"
            onAction={() => {
              setFilters({
                bloodGroup: '',
                city: '',
                district: '',
                pinCode: '',
                availability: '',
                intervalEligibleOnly: false,
                sortBy: 'recent',
              });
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
                  canRequestContact={Boolean(isVerifiedOrg)}
                  onRequestContact={(d) => setContactTarget(d)}
                />
              ))}
            </div>
            <Pagination meta={data.pagination} onPageChange={setPage} />
          </>
        )}
      </div>

      <Dialog
        open={Boolean(contactTarget)}
        onOpenChange={(open) => !open && setContactTarget(null)}
        title="Send Privacy-Safe Match Invitation"
        description="Link this outreach to one of your verified blood requests."
      >
        {!isVerifiedOrg ? (
          <p className="text-sm text-gray-600">
            Your organization must be verified by an administrator before inviting donors.
          </p>
        ) : (
          <div className="space-y-4">
            <div>
              <Label htmlFor="hfd-req">Verified Blood Request</Label>
              <Select
                id="hfd-req"
                value={selectedRequestId}
                onChange={(e) => setSelectedRequestId(e.target.value)}
              >
                <option value="">Select a verified request...</option>
                {(orgRequests?.items ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.blood_group} · {formatComponentLabel(r.component_type)} ({r.quantity_units}u) —{' '}
                    {r.city}
                  </option>
                ))}
              </Select>
              {!orgRequests?.items?.length && (
                <p className="mt-1.5 text-xs text-amber-700">
                  Submit a blood request under Blood Requests first—requests from your verified
                  organization are immediately ready here.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setContactTarget(null)}>
                Cancel
              </Button>
              <Button
                disabled={!selectedRequestId || contactMutation.isPending}
                onClick={() => contactMutation.mutate()}
              >
                {contactMutation.isPending ? 'Sending...' : 'Send Invitation'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </DashboardLayout>
  );
}
