import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, CheckCircle2, ClipboardCheck, Package, ShieldCheck, Users } from 'lucide-react';
import { DashboardLayout } from '@/layouts/DashboardLayout';
import { DashboardCard } from '@/components/shared/DashboardCard';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { RequestCard } from '@/components/requests/RequestCard';
import { VerificationForm } from '@/components/requests/VerificationForm';
import { InventoryTable } from '@/components/inventory/InventoryTable';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Label, Select } from '@/components/ui/input';
import { adminService } from '@/services/platformService';
import { requestService } from '@/services/requestService';
import { inventoryService } from '@/services/inventoryService';
import { useToast } from '@/hooks/useToast';
import { useAuth } from '@/hooks/useAuth';
import { formatDate } from '@/utils/formatters';
import { BloodRequest, BloodUnit } from '@/types';

export function AdminDashboard() {
  const [cityFilter, setCityFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [organizationId, setOrganizationId] = useState('');

  const { data: orgsList } = useQuery({
    queryKey: ['admin-orgs'],
    queryFn: () => adminService.listOrganizations(),
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['admin-analytics', cityFilter, fromDate, toDate, organizationId],
    queryFn: () =>
      adminService.getAnalytics({
        city: cityFilter || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        organizationId: organizationId || undefined,
      }),
  });

  const donors = (data?.donors ?? {}) as Record<string, number>;
  const requests = (data?.requests ?? {}) as Record<string, number>;
  const inventory = (data?.inventory ?? {}) as Record<string, number>;
  const alerts = (data?.alerts ?? {}) as Record<string, number>;

  return (
    <DashboardLayout title="Administrator Analytics & Oversight">
      <div className="mb-6 grid gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-card sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <Label htmlFor="adm-city">Filter Requests by City</Label>
          <Input
            id="adm-city"
            placeholder="All cities"
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="adm-org">Organization</Label>
          <Select
            id="adm-org"
            value={organizationId}
            onChange={(e) => setOrganizationId(e.target.value)}
          >
            <option value="">All Organizations</option>
            {(orgsList?.items ?? []).map((o) => (
              <option key={String(o.id)} value={String(o.id)}>
                {String(o.name)}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="adm-from">From Date</Label>
          <Input
            id="adm-from"
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="adm-to">To Date</Label>
          <Input id="adm-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <DashboardCard
              title="Registered Donors"
              value={donors.total_donors ?? 0}
              subtitle={`${donors.verified_donors ?? 0} verified`}
              icon={<Users className="h-5 w-5" />}
            />
            <DashboardCard
              title="Active Requests"
              value={requests.active_requests ?? 0}
              subtitle={`${requests.pending_verification ?? 0} pending review`}
              icon={<ClipboardCheck className="h-5 w-5" />}
              tone="crimson"
            />
            <DashboardCard
              title="Fulfilled Requests"
              value={requests.fulfilled_requests ?? 0}
              subtitle="Completed requests"
              icon={<CheckCircle2 className="h-5 w-5" />}
              tone="emerald"
            />
            <DashboardCard
              title="Inventory Units"
              value={inventory.units_available ?? 0}
              subtitle={`${inventory.units_reserved ?? 0} reserved`}
              icon={<Package className="h-5 w-5" />}
            />
            <DashboardCard
              title="System Alerts"
              value={
                (alerts.pending_organizations ?? 0) +
                (alerts.reported_donors ?? 0) +
                (alerts.expiring_inventory_lots ?? 0)
              }
              subtitle={`${alerts.expiring_inventory_lots ?? 0} expiring lots`}
              icon={<AlertTriangle className="h-5 w-5" />}
              tone="amber"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="p-5">
              <h2 className="text-base font-semibold text-gray-900">Blood Group Distribution</h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={(data?.bloodGroupDistribution as unknown[]) ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="blood_group" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="donor_count" fill="#9F1239" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="text-base font-semibold text-gray-900">Monthly Donation Trends</h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={(data?.monthlyDonationTrends as unknown[]) ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="month" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="units_donated" fill="#059669" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="text-base font-semibold text-gray-900">
                Request &amp; Fulfillment Trends
              </h2>
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={(data?.requestFulfillmentTrends as unknown[]) ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="month" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Line type="monotone" dataKey="total_requests" stroke="#9F1239" strokeWidth={2} />
                    <Line
                      type="monotone"
                      dataKey="fulfilled_requests"
                      stroke="#059669"
                      strokeWidth={2}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card className="p-5">
            <h2 className="mb-3 text-base font-semibold text-gray-900">Recent Platform Activity</h2>
            <div className="space-y-2">
              {((data?.recentActivities as Record<string, unknown>[]) ?? []).map((act) => (
                <div
                  key={String(act.id)}
                  className="flex items-center justify-between border-b border-gray-100 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-gray-900">{String(act.action)}</span>{' '}
                    <span className="text-gray-500">
                      ({String(act.entity_type)}) by {String(act.actor_name ?? 'System')}
                    </span>
                  </div>
                  <span className="text-gray-400">{formatDate(String(act.created_at))}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </DashboardLayout>
  );
}

export function AdminOrganizationsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [selectedOrg, setSelectedOrg] = useState<Record<string, unknown> | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-orgs'],
    queryFn: () => adminService.listOrganizations(),
  });

  const verifyMutation = useMutation({
    mutationFn: (payload: { status: string; notes?: string }) =>
      adminService.verifyOrganization(String(selectedOrg!.id), payload),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Organization verification updated' });
      setSelectedOrg(null);
      queryClient.invalidateQueries({ queryKey: ['admin-orgs'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['public-overview'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Error', description: err.message }),
  });

  return (
    <DashboardLayout title="Verify Hospitals & Blood Banks">
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : !data?.items?.length ? (
        <EmptyState title="No organizations registered" description="Registered hospitals will appear here." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.items.map((org) => (
            <Card key={String(org.id)} className="p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-gray-900">{String(org.name)}</h3>
                  <p className="text-xs text-gray-600">
                    License: {String(org.license_number)} · {String(org.city)}, {String(org.district)}
                  </p>
                </div>
                <StatusBadge status={String(org.verification_status)} />
              </div>
              <p className="mt-2 text-xs text-gray-500">
                {String(org.email)} · {String(org.phone)}
              </p>
              <Button size="sm" className="mt-4" onClick={() => setSelectedOrg(org)}>
                <ShieldCheck className="h-4 w-4" /> Review & Verify
              </Button>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(selectedOrg)}
        onOpenChange={(o) => !o && setSelectedOrg(null)}
        title="Organization Verification"
      >
        {selectedOrg && (
          <VerificationForm
            entityLabel={String(selectedOrg.name)}
            statuses={['verified', 'rejected', 'suspended']}
            isPending={verifyMutation.isPending}
            onSubmit={(payload) => verifyMutation.mutate(payload)}
          />
        )}
      </Dialog>
    </DashboardLayout>
  );
}

export function AdminRequestsPage() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [selectedReq, setSelectedReq] = useState<BloodRequest | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-requests'],
    queryFn: () => requestService.list({ limit: 50 }),
  });

  const verifyMutation = useMutation({
    mutationFn: (payload: { status: string; notes?: string }) =>
      requestService.verify(selectedReq!.id, {
        verificationStatus: payload.status as 'verified' | 'rejected',
        notes: payload.notes,
      }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Request verification recorded' });
      setSelectedReq(null);
      queryClient.invalidateQueries({ queryKey: ['admin-requests'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['public-overview'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Error', description: err.message }),
  });

  return (
    <DashboardLayout title="Moderate Blood Requests">
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : !data?.items?.length ? (
        <EmptyState title="No blood requests" description="Requests submitted by hospitals will appear here." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data.items.map((req) => (
            <RequestCard
              key={req.id}
              request={req}
              actions={
                req.verification_status === 'pending' ? (
                  <Button size="sm" onClick={() => setSelectedReq(req)}>
                    Verify or Reject
                  </Button>
                ) : undefined
              }
            />
          ))}
        </div>
      )}

      <Dialog
        open={Boolean(selectedReq)}
        onOpenChange={(o) => !o && setSelectedReq(null)}
        title="Verify Blood Request"
      >
        {selectedReq && (
          <VerificationForm
            entityLabel={`${selectedReq.blood_group} (${selectedReq.hospital_name})`}
            isPending={verifyMutation.isPending}
            onSubmit={(p) => verifyMutation.mutate(p)}
          />
        )}
      </Dialog>
    </DashboardLayout>
  );
}

export function AdminUsersPage() {
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const { toast } = useToast();

  const { data, isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => adminService.listUsers(1),
  });

  const toggleUser = useMutation({
    mutationFn: (args: { userId: string; isActive: boolean }) =>
      adminService.updateUserAccess(args.userId, { isActive: args.isActive }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'User access updated' });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Action blocked', description: err.message }),
  });

  const verifyDonor = useMutation({
    mutationFn: (args: { donorId: string; status: string }) =>
      adminService.verifyDonor(args.donorId, { status: args.status }),
    onSuccess: () => {
      toast({ variant: 'success', title: 'Donor verification updated' });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      queryClient.invalidateQueries({ queryKey: ['admin-analytics'] });
      queryClient.invalidateQueries({ queryKey: ['public-overview'] });
    },
    onError: (err) => toast({ variant: 'error', title: 'Verification failed', description: err.message }),
  });

  return (
    <DashboardLayout title="Users & Donor Verification">
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-card">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Donor / Org Status</th>
                <th className="px-4 py-3">Account</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(data?.items ?? []).map((u) => (
                <tr key={String(u.id)}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-gray-900">{String(u.full_name)}</p>
                    <p className="text-xs text-gray-500">{String(u.email)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={String(u.role)} />
                  </td>
                  <td className="px-4 py-3">
                    {Boolean(u.donor_verification_status) && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={String(u.donor_verification_status)} />
                        {Boolean(u.blood_group) && (
                          <span className="rounded bg-crimson-50 px-1.5 py-0.5 text-xs font-semibold text-crimson-800">
                            {String(u.blood_group)} · {String(u.donor_city ?? '')}
                          </span>
                        )}
                        <span className="text-[11px] text-gray-500">
                          {u.consent_public_discovery ? 'Discovery: On' : 'Discovery: Off'}
                        </span>
                        {Number(u.report_flag_count ?? 0) > 0 && (
                          <span className="text-xs font-semibold text-red-700">
                            {String(u.report_flag_count)} flag(s)
                          </span>
                        )}
                      </div>
                    )}
                    {Boolean(u.organization_verification_status) && (
                      <StatusBadge status={String(u.organization_verification_status)} />
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={u.is_active ? 'available' : 'suspended'} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      {Boolean(u.donor_profile_id) && u.donor_verification_status !== 'verified' && (
                        <>
                          <Button
                            size="sm"
                            onClick={() =>
                              verifyDonor.mutate({
                                donorId: String(u.donor_profile_id),
                                status: 'verified',
                              })
                            }
                          >
                            Verify Donor
                          </Button>
                          {u.donor_verification_status === 'pending' && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                verifyDonor.mutate({
                                  donorId: String(u.donor_profile_id),
                                  status: 'rejected',
                                })
                              }
                            >
                              Reject
                            </Button>
                          )}
                        </>
                      )}
                      {String(u.id) === currentUser?.id ? (
                        <span className="self-center text-xs font-medium text-gray-500">
                          Current Admin
                        </span>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            toggleUser.mutate({ userId: String(u.id), isActive: !u.is_active })
                          }
                        >
                          {u.is_active ? 'Suspend' : 'Activate'}
                        </Button>
                      )}
                    </div>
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

export function AdminInventoryPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-inventory'],
    queryFn: () => inventoryService.list({ limit: 50 }),
  });

  return (
    <DashboardLayout title="Network Blood Inventory Monitor">
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : !data?.items?.length ? (
        <EmptyState title="No inventory units" description="Inventory records across verified centers appear here." />
      ) : (
        <InventoryTable units={data.items as BloodUnit[]} readOnly />
      )}
    </DashboardLayout>
  );
}

export function AdminAuditLogsPage() {
  const { data: reports } = useQuery({
    queryKey: ['admin-donor-reports'],
    queryFn: () => adminService.listDonorReports(),
  });
  const { data: logs, isLoading } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => adminService.listAuditLogs(1),
  });

  return (
    <DashboardLayout title="Donor Reports & Audit Logs">
      <div className="space-y-6">
        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold text-gray-900">Flagged Donor Reports</h2>
          {!reports?.items?.length ? (
            <p className="text-sm text-gray-500">No donor reports pending review.</p>
          ) : (
            <div className="space-y-2">
              {reports.items.map((r, idx) => (
                <div
                  key={`${String(r.donor_id)}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-gray-900">{String(r.full_name)}</span> (
                    {String(r.blood_group)}, {String(r.city)}) —{' '}
                    <span className="text-gray-700">{String(r.report_reason ?? r.report_notes)}</span>
                  </div>
                  <StatusBadge status={String(r.verification_status)} />
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-base font-semibold text-gray-900">Administrative Audit Trail</h2>
          {isLoading ? (
            <LoadingSkeleton rows={3} />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
                <thead className="bg-gray-50 font-semibold uppercase text-gray-600">
                  <tr>
                    <th className="px-3 py-2.5">Timestamp</th>
                    <th className="px-3 py-2.5">Actor</th>
                    <th className="px-3 py-2.5">Action</th>
                    <th className="px-3 py-2.5">Entity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(logs?.items ?? []).map((log) => (
                    <tr key={String(log.id)}>
                      <td className="px-3 py-2 text-gray-500">{formatDate(String(log.created_at))}</td>
                      <td className="px-3 py-2 text-gray-900">
                        {String(log.actor_name ?? 'System')} ({String(log.actor_role ?? 'system')})
                      </td>
                      <td className="px-3 py-2 font-mono font-medium text-crimson-800">
                        {String(log.action)}
                      </td>
                      <td className="px-3 py-2 text-gray-600">{String(log.entity_type)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </DashboardLayout>
  );
}
