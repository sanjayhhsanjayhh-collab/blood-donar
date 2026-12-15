import { Search, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { BLOOD_GROUPS } from '@/utils/bloodCompatibility';

export interface DonorFilterValues {
  bloodGroup: string;
  city: string;
  district: string;
  pinCode: string;
  availability: string;
  intervalEligibleOnly: boolean;
  sortBy: string;
}

export function SearchFilters({
  values,
  onChange,
  onReset,
}: {
  values: DonorFilterValues;
  onChange: (next: DonorFilterValues) => void;
  onReset: () => void;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          <Search className="h-4 w-4 text-crimson-700" /> Filter Verified & Consenting Donors
        </div>
        <Button variant="ghost" size="sm" onClick={onReset}>
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <Label htmlFor="filter-bg">Blood Group</Label>
          <Select
            id="filter-bg"
            value={values.bloodGroup}
            onChange={(e) => onChange({ ...values, bloodGroup: e.target.value })}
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
          <Label htmlFor="filter-city">City</Label>
          <Input
            id="filter-city"
            placeholder="e.g. Mumbai"
            value={values.city}
            onChange={(e) => onChange({ ...values, city: e.target.value })}
          />
        </div>

        <div>
          <Label htmlFor="filter-district">District</Label>
          <Input
            id="filter-district"
            placeholder="e.g. Pune"
            value={values.district}
            onChange={(e) => onChange({ ...values, district: e.target.value })}
          />
        </div>

        <div>
          <Label htmlFor="filter-pin">PIN Code</Label>
          <Input
            id="filter-pin"
            placeholder="e.g. 400018"
            value={values.pinCode}
            onChange={(e) => onChange({ ...values, pinCode: e.target.value })}
          />
        </div>

        <div>
          <Label htmlFor="filter-avail">Availability</Label>
          <Select
            id="filter-avail"
            value={values.availability}
            onChange={(e) => onChange({ ...values, availability: e.target.value })}
          >
            <option value="">Any Status</option>
            <option value="available">Available</option>
            <option value="cooldown">Cooldown</option>
            <option value="unavailable">Unavailable</option>
          </Select>
        </div>

        <div>
          <Label htmlFor="filter-sort">Sort By</Label>
          <Select
            id="filter-sort"
            value={values.sortBy}
            onChange={(e) => onChange({ ...values, sortBy: e.target.value })}
          >
            <option value="recent">Recently Updated</option>
            <option value="last_donation">Longest Since Donation</option>
            <option value="city">City (A–Z)</option>
          </Select>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-3">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700">
          <input
            type="checkbox"
            checked={values.intervalEligibleOnly}
            onChange={(e) => onChange({ ...values, intervalEligibleOnly: e.target.checked })}
            className="h-4 w-4 rounded border-gray-300 text-crimson-700 focus:ring-crimson-700"
          />
          Only donors past 90-day reference interval (requires clinical screening at collection)
        </label>
        <span className="text-xs text-gray-500">
          Only verified donors with explicit discovery consent appear here.
        </span>
      </div>
    </div>
  );
}
