import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Siren } from 'lucide-react';
import { PublicLayout } from '@/layouts/PublicLayout';
import { RequestCard } from '@/components/requests/RequestCard';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/shared/StateFeedback';
import { Pagination } from '@/components/shared/DialogAndPagination';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { requestService } from '@/services/requestService';
import { BLOOD_GROUPS } from '@/utils/bloodCompatibility';

export function EmergencyRequestsPage() {
  const [bloodGroup, setBloodGroup] = useState('');
  const [city, setCity] = useState('');
  const [priority, setPriority] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['public-requests', bloodGroup, city, priority, page],
    queryFn: () => requestService.listPublic({ bloodGroup, city, priority, page, limit: 12 }),
  });

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-crimson-700">
              <Siren className="h-4 w-4" /> Verified Active Needs
            </span>
            <h1 className="mt-1 text-3xl font-bold text-gray-900">Emergency & Active Blood Requests</h1>
            <p className="mt-1 text-sm text-gray-600">
              All requests displayed here have passed administrative verification.
            </p>
          </div>
          <Link to="/register?role=hospital">
            <Button>Submit Hospital Request</Button>
          </Link>
        </div>

        <div className="mt-6 grid gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:grid-cols-3">
          <div>
            <Label htmlFor="req-bg">Blood Group</Label>
            <Select
              id="req-bg"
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
            <Label htmlFor="req-city">City</Label>
            <Input
              id="req-city"
              placeholder="e.g. Mumbai"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div>
            <Label htmlFor="req-priority">Priority</Label>
            <Select
              id="req-priority"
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

        <div className="mt-6">
          {isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : isError ? (
            <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
          ) : !data?.items?.length ? (
            <EmptyState
              title="No active verified blood requests"
              description="There are currently no verified requests matching your filters."
            />
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-2">
                {data.items.map((req) => (
                  <RequestCard key={req.id} request={req} />
                ))}
              </div>
              <Pagination meta={data.pagination} onPageChange={setPage} />
            </>
          )}
        </div>
      </div>
    </PublicLayout>
  );
}
