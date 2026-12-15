import React, { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, Bell, CheckCircle2, Clock, Heart, ShieldCheck, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { DashboardCard } from '@/components/shared/DashboardCard';
import { BloodGroupBadge } from '@/components/shared/BloodGroupBadge';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { ConfirmationDialog, Pagination } from '@/components/shared/DialogAndPagination';
import { DonorProfileFormState, ProfileForm } from '@/components/donors/ProfileForm';
import { RequestCard } from '@/components/requests/RequestCard';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { donorService } from '@/services/donorService';
import { requestService } from '@/services/requestService';
import { authService } from '@/services/authService';
import { notificationService } from '@/services/platformService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { BLOOD_GROUPS, isDonorCompatibleWithRequest } from '@/utils/bloodCompatibility';
import { BloodRequest } from '@/types';
import { formatComponentLabel, formatDate } from '@/utils/formatters';

export function DonorDashboard() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [respondTarget, setRespondTarget] = useState<BloodRequest | null>(null);
  const [donorMessage, setDonorMessage] = useState('');
  const [shareContact, setShareContact] = useState(true);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['donor-me'],
    queryFn: () => donorService.getMe(),
  });

  const { data: nearbyRequests } = useQuery({
    queryKey: ['donor-nearby-requests'],
    queryFn: () => requestService.listPublic({ limit: 6 }),
  });

  const respondPublicRequest = useMutation({
    mutationFn: () =>
      requestService.respondToRequest(respondTarget!.id, {
        donorMessage: donorMessage.trim() || undefined,
        shareContactWithRequester: shareContact,
      }),
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Offer recorded',
        description: 'The hospital has been notified of your response.',
      });
      setRespondTarget(null);
      setDonorMessage('');
      queryClient.invalidateQueries({ queryKey: ['donor-me'] });
      queryClient.invalidateQueries({ queryKey: ['donor-nearby-requests'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Could not respond', description: err.message }),
  });

  const toggleAvailability = useMutation({
    mutationFn: (nextStatus: string) => donorService.updateMe({ availabilityStatus: nextStatus }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Availability updated' });
      queryClient.invalidateQueries({ queryKey: ['donor-me'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Update failed', description: err.message }),
  });

  const toggleConsent = useMutation({
    mutationFn: (consentPublicDiscovery: boolean) =>
      donorService.updateMe({ consentPublicDiscovery }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Discovery consent updated' });
      queryClient.invalidateQueries({ queryKey: ['donor-me'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Update failed', description: err.message }),
  });

  const respondMatch = useMutation({
    mutationFn: (args: {
      matchId: string;
      status: 'accepted' | 'declined';
      shareContactWithRequester: boolean;
    }) =>
      donorService.respondToMatch(args.matchId, {
        status: args.status,
        shareContactWithRequester: args.shareContactWithRequester,
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Response recorded' });
      queryClient.invalidateQueries({ queryKey: ['donor-me'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Failed', description: err.message }),
  });

  const profile = data?.profile as Record<string, unknown> | undefined;
  const interval = profile?.intervalCheck as
    | { daysSinceLastDonation: number | null; intervalMet: boolean; intervalNotice: string }
    | undefined;

  return (
    <DashboardLayout title="Donor Dashboard">
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <div className="space-y-6">
          {(profile?.verification_status !== 'verified' || !profile?.consent_public_discovery) && (
            <Card className="border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
              <p className="font-semibold">Why your donor profile may not appear in Donor Search yet:</p>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                {profile?.verification_status !== 'verified' && (
                  <li>
                    <strong>Verification status is {String(profile?.verification_status ?? 'pending')}:</strong>{' '}
                    An administrator must verify your profile in <em>Admin → Users &amp; Donors</em>.
                  </li>
                )}
                {!profile?.consent_public_discovery && (
                  <li className="flex flex-wrap items-center gap-2">
                    <span>
                      <strong>Public Discovery Consent is off:</strong> Enable discovery consent so
                      verified hospitals can find your anonymized card.
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={toggleConsent.isPending}
                      onClick={() => toggleConsent.mutate(true)}
                    >
                      Enable Discovery Consent
                    </Button>
                  </li>
                )}
              </ul>
            </Card>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <DashboardCard
              title="Blood Group"
              value={String(profile?.blood_group ?? '—')}
              subtitle={`Verification: ${String(profile?.verification_status ?? 'pending')}`}
              icon={<Heart className="h-5 w-5" />}
              tone="crimson"
            />
            <DashboardCard
              title="Availability"
              value={String(profile?.availability_status ?? 'available').toUpperCase()}
              subtitle={
                profile?.consent_public_discovery ? 'Discovery enabled' : 'Discovery hidden'
              }
              icon={<ShieldCheck className="h-5 w-5" />}
              tone="emerald"
            />
            <DashboardCard
              title="Completed Donations"
              value={data?.donations?.length ?? 0}
              subtitle={`Last: ${formatDate(profile?.last_donation_date as string | null)}`}
              icon={<CheckCircle2 className="h-5 w-5" />}
            />
            <DashboardCard
              title="Match Invitations"
              value={data?.matches?.length ?? 0}
              subtitle="Verified hospital requests"
              icon={<Activity className="h-5 w-5" />}
              tone="amber"
            />
          </div>

          <Card className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-gray-900">Quick Availability Control</h2>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-600">
                  <Clock className="h-3.5 w-3.5 text-crimson-700" />
                  {interval?.intervalNotice}
                </p>
              </div>
              <div className="flex gap-2">
                {(['available', 'cooldown', 'unavailable'] as const).map((status) => (
                  <Button
                    key={status}
                    size="sm"
                    variant={profile?.availability_status === status ? 'default' : 'outline'}
                    disabled={toggleAvailability.isPending}
                    onClick={() => toggleAvailability.mutate(status)}
                  >
                    {status.charAt(0).toUpperCase() + status.slice(1)}
                  </Button>
                ))}
              </div>
            </div>
          </Card>

          <section>
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Your Match Invitations</h2>
            {!data?.matches?.length ? (
              <EmptyState
                title="No match invitations yet"
                description="When a verified hospital invites you for a compatible blood request, it will appear here."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {data.matches.map((m) => (
                  <Card key={String(m.id)} className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <BloodGroupBadge bloodGroup={String(m.blood_group)} />
                        <div>
                          <p className="text-sm font-semibold text-gray-900">
                            {String(m.hospital_name)}
                          </p>
                          <p className="text-xs text-gray-600">
                            {formatComponentLabel(String(m.component_type))} · {String(m.quantity_units)}{' '}
                            unit(s) · {String(m.city)}
                          </p>
                        </div>
                      </div>
                      <StatusBadge status={String(m.status)} />
                    </div>
                    <p className="mt-3 text-xs text-gray-500">
                      Required by {formatDate(String(m.required_date))}
                    </p>
                    {m.status === 'invited' && (
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          onClick={() =>
                            respondMatch.mutate({
                              matchId: String(m.id),
                              status: 'accepted',
                              shareContactWithRequester: true,
                            })
                          }
                        >
                          Accept & Share Contact
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            respondMatch.mutate({
                              matchId: String(m.id),
                              status: 'declined',
                              shareContactWithRequester: false,
                            })
                          }
                        >
                          Decline
                        </Button>
                      </div>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold text-gray-900">
              Requests Matched to Your Profile ({String(profile?.blood_group ?? '')})
            </h2>
            {Number(data?.pendingRequestsCount ?? 0) > 0 && (
              <Card className="mb-3 border-amber-200 bg-amber-50/60 p-3 text-xs text-amber-900">
                {data?.pendingRequestsCount} hospital blood request(s) are currently awaiting
                administrator verification before appearing here.
              </Card>
            )}
            {!data?.matchedProfileRequests?.length ? (
              <EmptyState
                title="No verified requests currently match your blood group"
                description="When a hospital blood request matching your blood group is verified, it appears here and triggers an alert to your registered email & phone."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {data.matchedProfileRequests.map((req) => {
                  const existingMatch = data?.matches?.find((m) => m.request_id === req.id);
                  const canRespond =
                    profile?.verification_status === 'verified' &&
                    (!existingMatch || existingMatch.status === 'invited');
                  return (
                    <RequestCard
                      key={req.id}
                      request={req}
                      actions={
                        <Button
                          size="sm"
                          disabled={!canRespond}
                          variant={canRespond ? 'default' : 'outline'}
                          onClick={() => setRespondTarget(req)}
                        >
                          {existingMatch && existingMatch.status !== 'invited'
                            ? `Responded (${String(existingMatch.status)})`
                            : profile?.verification_status === 'verified'
                              ? 'Offer to Donate'
                              : 'Verification Required to Respond'}
                        </Button>
                      }
                    />
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Verified Active Requests</h2>
            {!nearbyRequests?.items?.length ? (
              <EmptyState
                title="No active verified requests"
                description="Blood requests appear here once submitted by a hospital and verified by an administrator."
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {nearbyRequests.items.map((req) => {
                  const existingMatch = data?.matches?.find((m) => m.request_id === req.id);
                  const compatible = isDonorCompatibleWithRequest(
                    profile?.blood_group as string | undefined,
                    req.blood_group
                  );
                  const canRespond =
                    profile?.verification_status === 'verified' &&
                    compatible &&
                    (!existingMatch || existingMatch.status === 'invited');
                  return (
                    <RequestCard
                      key={req.id}
                      request={req}
                      actions={
                        <Button
                          size="sm"
                          disabled={!canRespond}
                          variant={canRespond ? 'default' : 'outline'}
                          onClick={() => setRespondTarget(req)}
                        >
                          {existingMatch && existingMatch.status !== 'invited'
                            ? `Responded (${String(existingMatch.status)})`
                            : profile?.verification_status !== 'verified'
                              ? 'Verification Required to Respond'
                              : compatible
                                ? 'Offer to Donate'
                                : `Requires ${req.blood_group} Compatible`}
                        </Button>
                      }
                    />
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      <Dialog
        open={Boolean(respondTarget)}
        onOpenChange={(open) => !open && setRespondTarget(null)}
        title="Offer to Donate"
        description={
          respondTarget
            ? `Respond to ${respondTarget.hospital_name} (${respondTarget.blood_group} · ${respondTarget.city})`
            : undefined
        }
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="resp-msg">Message to Medical Team (Optional)</Label>
            <Textarea
              id="resp-msg"
              value={donorMessage}
              onChange={(e) => setDonorMessage(e.target.value)}
              placeholder="e.g. Available today after 4 PM for clinical screening."
            />
          </div>
          <label className="flex items-start gap-2 text-xs text-gray-700">
            <input
              type="checkbox"
              checked={shareContact}
              onChange={(e) => setShareContact(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-crimson-700"
            />
            <span>Share my phone & email with this verified hospital for coordination.</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRespondTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={respondPublicRequest.isPending}
              onClick={() => respondPublicRequest.mutate()}
            >
              {respondPublicRequest.isPending ? 'Submitting...' : 'Confirm Response'}
            </Button>
          </div>
        </div>
      </Dialog>
    </DashboardLayout>
  );
}

export function DonorProfilePage() {
  const queryClient = useQueryClient();
  const { user, logout, refreshUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['donor-me'],
    queryFn: () => donorService.getMe(),
  });

  const [formValues, setFormValues] = useState<DonorProfileFormState>({
    fullName: '',
    phone: '',
    bloodGroup: 'O+',
    dateOfBirth: '',
    city: '',
    district: '',
    pinCode: '',
    availabilityStatus: 'available',
    lastDonationDate: '',
    consentPublicDiscovery: false,
    consentEmergencyContact: true,
    hideExactDistrict: false,
  });

  useEffect(() => {
    const p = data?.profile as Record<string, unknown> | undefined;
    if (p) {
      setFormValues({
        fullName: String(p.full_name ?? ''),
        phone: String(p.phone ?? ''),
        bloodGroup: String(p.blood_group ?? 'O+'),
        dateOfBirth: p.date_of_birth ? String(p.date_of_birth).slice(0, 10) : '',
        city: String(p.city ?? ''),
        district: String(p.district ?? ''),
        pinCode: String(p.pin_code ?? ''),
        availabilityStatus: String(p.availability_status ?? 'available'),
        lastDonationDate: p.last_donation_date ? String(p.last_donation_date).slice(0, 10) : '',
        consentPublicDiscovery: Boolean(p.consent_public_discovery),
        consentEmergencyContact: Boolean(p.consent_emergency_contact),
        hideExactDistrict: Boolean(p.hide_exact_district),
      });
    }
  }, [data]);

  const updateMutation = useMutation({
    mutationFn: () =>
      donorService.updateMe({
        ...formValues,
        lastDonationDate: formValues.lastDonationDate || null,
        phone: formValues.phone || null,
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Profile saved' });
      queryClient.invalidateQueries({ queryKey: ['donor-me'] });
      refreshUser();
    },
    onError: (err) => toast({ variant: 'error', title: 'Save failed', description: err.message }),
  });

  const prefMutation = useMutation({
    mutationFn: (prefs: Record<string, boolean>) =>
      authService.updateMe({ notificationPreferences: prefs }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Notification preferences updated' });
      refreshUser();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => authService.deleteMe(),
    onSuccess: async () => {
      await logout();
      toast({ variant: 'info', title: 'Account deleted and anonymized' });
      navigate('/');
    },
  });

  const prefs = user?.notification_preferences;

  return (
    <DashboardLayout title="Donor Profile & Privacy">
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="mb-4 text-lg font-semibold text-gray-900">Personal & Donor Details</h2>
            <ProfileForm
              values={formValues}
              onChange={setFormValues}
              onSubmit={(e: React.FormEvent) => {
                e.preventDefault();
                updateMutation.mutate();
              }}
              isPending={updateMutation.isPending}
            />
          </Card>

          {prefs && (
            <Card className="p-6">
              <h2 className="mb-4 text-lg font-semibold text-gray-900">Notification Preferences</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    ['in_app', 'In-app notifications'],
                    ['email', 'Email notifications'],
                    ['request_alerts', 'Blood request status updates'],
                    ['donor_match_alerts', 'Compatible donor match invitations'],
                    ['verification_alerts', 'Profile verification updates'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between rounded-xl border border-gray-200 p-3 text-sm"
                  >
                    <span className="text-gray-700">{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(prefs[key])}
                      onChange={(e) => prefMutation.mutate({ [key]: e.target.checked })}
                      className="h-4 w-4 rounded border-gray-300 text-crimson-700"
                    />
                  </label>
                ))}
              </div>
            </Card>
          )}

          <Card className="border-red-200 p-6">
            <h2 className="text-base font-semibold text-red-800">Account Deletion</h2>
            <p className="mt-1 text-sm text-gray-600">
              Deleting your account removes you from donor discovery and anonymizes your personal
              contact records.
            </p>
            <Button
              variant="destructive"
              size="sm"
              className="mt-4"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4" /> Delete My Account
            </Button>
          </Card>

          <ConfirmationDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            title="Confirm Account Deletion"
            description="This action permanently deactivates your account and anonymizes your personal details."
            confirmLabel="Delete Account"
            variant="destructive"
            isPending={deleteMutation.isPending}
            onConfirm={() => deleteMutation.mutate()}
          />
        </div>
      )}
    </DashboardLayout>
  );
}

export function DonorHistoryPage() {
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['donor-me'],
    queryFn: () => donorService.getMe(),
  });

  return (
    <DashboardLayout title="Donation History">
      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !data?.donations?.length ? (
        <EmptyState
          title="No donations recorded yet"
          description="Completed donations recorded by verified hospitals or blood banks will appear here."
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-card">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Blood Group</th>
                <th className="px-4 py-3">Component</th>
                <th className="px-4 py-3">Units</th>
                <th className="px-4 py-3">Facility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.donations.map((d) => (
                <tr key={String(d.id)}>
                  <td className="px-4 py-3 text-gray-900">{formatDate(String(d.donation_date))}</td>
                  <td className="px-4 py-3">
                    <BloodGroupBadge bloodGroup={String(d.blood_group)} size="sm" />
                  </td>
                  <td className="px-4 py-3 text-gray-700">
                    {formatComponentLabel(String(d.component_type))}
                  </td>
                  <td className="px-4 py-3 text-gray-700">{String(d.units_donated)}</td>
                  <td className="px-4 py-3 text-gray-600">
                    {String(d.organization_name ?? 'Verified Center')}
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

export function DonorNotificationsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['notifications-page'],
    queryFn: () => notificationService.list(1, 30),
  });

  const markAll = useMutation({
    mutationFn: () => notificationService.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications-page'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  return (
    <DashboardLayout title="Notifications">
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-gray-600">
          {data?.unreadCount ?? 0} unread notification(s)
        </p>
        <Button size="sm" variant="outline" onClick={() => markAll.mutate()}>
          <Bell className="h-4 w-4" /> Mark All Read
        </Button>
      </div>
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : !data?.items?.length ? (
        <EmptyState title="No notifications" description="You are all caught up." />
      ) : (
        <div className="space-y-3">
          {data.items.map((n) => (
            <Card key={n.id} className={`p-4 ${n.is_read ? '' : 'border-crimson-200 bg-crimson-50/40'}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-900">{n.title}</p>
                <span className="text-xs text-gray-400">{formatDate(n.created_at)}</span>
              </div>
              <p className="mt-1 text-sm text-gray-600">{n.message}</p>
              {n.delivery_summary && (
                <p className="mt-2 inline-block rounded-md bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-700">
                  Channels: {n.delivery_summary}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </DashboardLayout>
  );
}

export function DonorRequestsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [bloodGroup, setBloodGroup] = useState('');
  const [city, setCity] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);
  const [respondTarget, setRespondTarget] = useState<BloodRequest | null>(null);
  const [donorMessage, setDonorMessage] = useState('');
  const [shareContact, setShareContact] = useState(true);

  const { data: donorData } = useQuery({
    queryKey: ['donor-me'],
    queryFn: () => donorService.getMe(),
  });
  const isVerifiedDonor = donorData?.profile?.verification_status === 'verified';

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['donor-requests-board', bloodGroup, city, priority, page],
    queryFn: () => requestService.listPublic({ bloodGroup, city, priority, page, limit: 12 }),
  });

  const respondMutation = useMutation({
    mutationFn: () =>
      requestService.respondToRequest(respondTarget!.id, {
        donorMessage: donorMessage.trim() || undefined,
        shareContactWithRequester: shareContact,
      }),
    onSuccess: () => {
      toast({
        variant: 'success',
        title: 'Response sent',
        description: 'The hospital has been notified of your offer.',
      });
      setRespondTarget(null);
      setDonorMessage('');
      queryClient.invalidateQueries({ queryKey: ['donor-me'] });
      queryClient.invalidateQueries({ queryKey: ['donor-requests-board'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Could not respond', description: err.message }),
  });

  return (
    <DashboardLayout title="Verified Blood Requests">
      {!isVerifiedDonor && (
        <Card className="mb-5 border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-950">
          Your donor profile is currently{' '}
          <strong>{String(donorData?.profile?.verification_status ?? 'pending')}</strong>. You can
          browse verified requests now, and an administrator must verify your donor profile before
          you can respond.
        </Card>
      )}
      {Number(data?.pendingVerificationCount ?? 0) > 0 && (
        <Card className="mb-5 border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
          {data?.pendingVerificationCount} newly submitted hospital request(s) are currently awaiting
          administrator verification in <em>Admin → Moderate Requests</em>.
        </Card>
      )}

      <div className="mb-6 grid gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:grid-cols-3">
        <div>
          <Label htmlFor="dr-bg">Blood Group</Label>
          <Select
            id="dr-bg"
            value={bloodGroup}
            onChange={(e) => {
              setBloodGroup(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Groups</option>
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="dr-city">City</Label>
          <Input
            id="dr-city"
            placeholder="Filter by city"
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div>
          <Label htmlFor="dr-prio">Priority</Label>
          <Select
            id="dr-prio"
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Priorities</option>
            <option value="emergency">Emergency</option>
            <option value="urgent">Urgent</option>
            <option value="routine">Routine</option>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !data?.items?.length ? (
        <EmptyState
          title="No verified blood requests found"
          description="Requests appear here once submitted by a hospital and verified by an administrator."
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {data.items.map((req) => {
              const existingMatch = donorData?.matches?.find((m) => m.request_id === req.id);
              const compatible = isDonorCompatibleWithRequest(
                donorData?.profile?.blood_group as string | undefined,
                req.blood_group
              );
              const canRespond =
                isVerifiedDonor &&
                compatible &&
                (!existingMatch || existingMatch.status === 'invited');
              return (
                <RequestCard
                  key={req.id}
                  request={req}
                  actions={
                    <Button
                      size="sm"
                      disabled={!canRespond}
                      variant={canRespond ? 'default' : 'outline'}
                      onClick={() => setRespondTarget(req)}
                    >
                      {existingMatch && existingMatch.status !== 'invited'
                        ? `Responded (${String(existingMatch.status)})`
                        : !isVerifiedDonor
                          ? 'Pending Verification'
                          : compatible
                            ? 'Offer to Donate'
                            : `Requires ${req.blood_group} Compatible`}
                    </Button>
                  }
                />
              );
            })}
          </div>
          <Pagination meta={data.pagination} onPageChange={setPage} />
        </>
      )}

      <Dialog
        open={Boolean(respondTarget)}
        onOpenChange={(open) => !open && setRespondTarget(null)}
        title="Offer to Donate"
        description={
          respondTarget
            ? `Respond to ${respondTarget.hospital_name} (${respondTarget.blood_group} · ${respondTarget.city})`
            : undefined
        }
      >
        <div className="space-y-4">
          <div>
            <Label htmlFor="dr-msg">Message to Medical Team (Optional)</Label>
            <Textarea
              id="dr-msg"
              value={donorMessage}
              onChange={(e) => setDonorMessage(e.target.value)}
              placeholder="e.g. Available today for clinical screening."
            />
          </div>
          <label className="flex items-start gap-2 text-xs text-gray-700">
            <input
              type="checkbox"
              checked={shareContact}
              onChange={(e) => setShareContact(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-crimson-700"
            />
            <span>Share my phone & email with this verified hospital for coordination.</span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRespondTarget(null)}>
              Cancel
            </Button>
            <Button disabled={respondMutation.isPending} onClick={() => respondMutation.mutate()}>
              {respondMutation.isPending ? 'Submitting...' : 'Confirm Response'}
            </Button>
          </div>
        </div>
      </Dialog>
    </DashboardLayout>
  );
}
