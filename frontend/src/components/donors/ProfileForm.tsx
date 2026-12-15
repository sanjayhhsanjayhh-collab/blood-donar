import React from 'react';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { BLOOD_GROUPS } from '@/utils/bloodCompatibility';

export interface DonorProfileFormState {
  fullName: string;
  phone: string;
  bloodGroup: string;
  dateOfBirth: string;
  city: string;
  district: string;
  pinCode: string;
  availabilityStatus: string;
  lastDonationDate: string;
  consentPublicDiscovery: boolean;
  consentEmergencyContact: boolean;
  hideExactDistrict: boolean;
}

export function ProfileForm({
  values,
  onChange,
  onSubmit,
  isPending,
}: {
  values: DonorProfileFormState;
  onChange: (next: DonorProfileFormState) => void;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
}) {
  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="prof-name">Full Name</Label>
          <Input
            id="prof-name"
            required
            value={values.fullName}
            onChange={(e) => onChange({ ...values, fullName: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="prof-phone">Phone Number (Private)</Label>
          <Input
            id="prof-phone"
            value={values.phone}
            onChange={(e) => onChange({ ...values, phone: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="prof-bg">Blood Group</Label>
          <Select
            id="prof-bg"
            value={values.bloodGroup}
            onChange={(e) => onChange({ ...values, bloodGroup: e.target.value })}
          >
            {BLOOD_GROUPS.map((bg) => (
              <option key={bg} value={bg}>
                {bg}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="prof-dob">Date of Birth</Label>
          <Input
            id="prof-dob"
            type="date"
            required
            value={values.dateOfBirth}
            onChange={(e) => onChange({ ...values, dateOfBirth: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="prof-city">City</Label>
          <Input
            id="prof-city"
            required
            value={values.city}
            onChange={(e) => onChange({ ...values, city: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="prof-district">District</Label>
          <Input
            id="prof-district"
            required
            value={values.district}
            onChange={(e) => onChange({ ...values, district: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="prof-pin">PIN Code</Label>
          <Input
            id="prof-pin"
            required
            value={values.pinCode}
            onChange={(e) => onChange({ ...values, pinCode: e.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="prof-avail">Availability Status</Label>
          <Select
            id="prof-avail"
            value={values.availabilityStatus}
            onChange={(e) => onChange({ ...values, availabilityStatus: e.target.value })}
          >
            <option value="available">Available</option>
            <option value="cooldown">Cooldown</option>
            <option value="unavailable">Unavailable</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="prof-last-don">Last Donation Date</Label>
          <Input
            id="prof-last-don"
            type="date"
            value={values.lastDonationDate}
            onChange={(e) => onChange({ ...values, lastDonationDate: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
        <p className="text-sm font-semibold text-gray-900">Privacy & Consent Controls</p>
        <label className="flex items-start gap-2.5 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={values.consentPublicDiscovery}
            onChange={(e) => onChange({ ...values, consentPublicDiscovery: e.target.checked })}
            className="mt-1 h-4 w-4 rounded border-gray-300 text-crimson-700"
          />
          <span>
            Allow my anonymized, verified donor card to appear in donor discovery searches (your
            phone, email, and exact address remain hidden).
          </span>
        </label>
        <label className="flex items-start gap-2.5 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={values.consentEmergencyContact}
            onChange={(e) => onChange({ ...values, consentEmergencyContact: e.target.checked })}
            className="mt-1 h-4 w-4 rounded border-gray-300 text-crimson-700"
          />
          <span>Allow verified hospitals to send privacy-safe match invitations.</span>
        </label>
        <label className="flex items-start gap-2.5 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={values.hideExactDistrict}
            onChange={(e) => onChange({ ...values, hideExactDistrict: e.target.checked })}
            className="mt-1 h-4 w-4 rounded border-gray-300 text-crimson-700"
          />
          <span>Mask my district name in public donor search results.</span>
        </label>
      </div>

      <Button type="submit" disabled={isPending}>
        {isPending ? 'Saving changes...' : 'Save Profile & Privacy Settings'}
      </Button>
    </form>
  );
}
