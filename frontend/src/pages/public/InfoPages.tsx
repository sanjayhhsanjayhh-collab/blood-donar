import { PublicLayout } from '@/layouts/PublicLayout';
import { Card } from '@/components/ui/card';
import { BloodGroupBadge } from '@/components/shared/BloodGroupBadge';
import { BLOOD_COMPONENTS, BLOOD_GROUP_INFO, BLOOD_GROUPS } from '@/utils/bloodCompatibility';
import { ShieldCheck, AlertCircle, CheckCircle2 } from 'lucide-react';

export function AboutPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900">About LIFE LINK</h1>
        <p className="mt-4 text-base leading-relaxed text-gray-600">
          LIFE LINK is a healthcare coordination platform engineered to connect voluntary blood
          donors, licensed hospitals, blood banks, and platform administrators without compromising
          donor privacy or clinical governance.
        </p>
        <div className="mt-8 grid gap-6 sm:grid-cols-2">
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-gray-900">Privacy by Architecture</h2>
            <p className="mt-2 text-sm text-gray-600">
              Donors control discovery consent, district masking, and notification channels.
              Personal phone numbers and exact home addresses are never exposed in public searches.
            </p>
          </Card>
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-gray-900">Clinical Accountability</h2>
            <p className="mt-2 text-sm text-gray-600">
              Organizations and emergency requests undergo verification, inventory changes execute
              inside transaction-safe PostgreSQL locks, and every administrative action is audited.
            </p>
          </Card>
        </div>
      </div>
    </PublicLayout>
  );
}

export function HowItWorksPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900">How LIFE LINK Works</h1>
        <div className="mt-8 space-y-5">
          {[
            {
              title: '1. Donor Onboarding & Verification',
              body: 'Voluntary donors register with blood group, city/district/PIN, and explicit consent flags. Administrators verify donor profiles before they become discoverable.',
            },
            {
              title: '2. Hospital Verification & Request Triage',
              body: 'Hospitals register their facility license and submit blood requests. Even urgent or emergency requests undergo verification before donor outreach.',
            },
            {
              title: '3. Privacy-Safe Donor Outreach',
              body: 'Verified facilities send match invitations through LIFE LINK. Donors receive a notification with zero sensitive patient information and choose whether to respond.',
            },
            {
              title: '4. Component-Specific Inventory Control',
              body: 'Blood banks track unit identifiers, collection and expiration dates tailored to each component (whole blood, packed RBC, platelets, plasma, cryoprecipitate), and atomic reserve/issue movements.',
            },
          ].map((step) => (
            <Card key={step.title} className="p-6">
              <h2 className="text-lg font-semibold text-gray-900">{step.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">{step.body}</p>
            </Card>
          ))}
        </div>
      </div>
    </PublicLayout>
  );
}

export function EligibilityPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900">Blood Donation Eligibility Information</h1>
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p>
            <strong>Important Medical Notice:</strong> LIFE LINK profiles never automatically mark
            a donor medically eligible. Eligibility must always be evaluated by qualified healthcare
            personnel prior to donation using applicable national and clinical guidelines.
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <Card className="p-6">
            <h2 className="text-lg font-semibold text-gray-900">General Reference Guidelines</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-gray-700">
              {[
                'Standard adult age range (typically 18–65 years, per local regulations)',
                'Minimum body weight and hemoglobin screening performed on-site',
                'Healthy vital signs (blood pressure, pulse, temperature) at collection time',
                'Minimum waiting interval between whole blood donations (typically 90 days)',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-crimson-700" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-6">
            <h2 className="text-lg font-semibold text-gray-900">Temporary Deferral Factors</h2>
            <ul className="mt-3 space-y-2.5 text-sm text-gray-700">
              {[
                'Recent fever, active infection, or antibiotic course',
                'Recent surgery, tattoo, piercing, or dental extraction',
                'Pregnancy, recent childbirth, or specific travel exposures',
                'Certain medications evaluated during pre-donation medical interview',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-gray-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </PublicLayout>
  );
}

export function BloodGroupsPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900">Blood Groups & Component Storage</h1>
        <p className="mt-3 max-w-2xl text-gray-600">
          Reference red blood cell compatibility and component-specific shelf-life standards tracked
          in LIFE LINK inventory.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {BLOOD_GROUPS.map((bg) => {
            const info = BLOOD_GROUP_INFO[bg];
            return (
              <Card key={bg} className="p-5">
                <BloodGroupBadge bloodGroup={bg} size="lg" />
                <p className="mt-3 text-xs text-gray-600">{info.clinicalNote}</p>
                <div className="mt-3 border-t border-gray-100 pt-3 text-xs">
                  <p className="font-semibold text-gray-800">
                    Can donate RBC to: <span className="font-normal">{info.canDonateRbcTo.join(', ')}</span>
                  </p>
                  <p className="mt-1 font-semibold text-gray-800">
                    Can receive RBC from:{' '}
                    <span className="font-normal">{info.canReceiveRbcFrom.join(', ')}</span>
                  </p>
                </div>
              </Card>
            );
          })}
        </div>

        <h2 className="mt-12 text-2xl font-bold text-gray-900">Component Storage Standards</h2>
        <div className="mt-4 overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-card">
          <table className="min-w-full divide-y divide-gray-200 text-left text-sm">
            <thead className="bg-gray-50 text-xs font-semibold uppercase text-gray-600">
              <tr>
                <th className="px-4 py-3">Component</th>
                <th className="px-4 py-3">Standard Max Shelf Life</th>
                <th className="px-4 py-3">Storage Condition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {BLOOD_COMPONENTS.map((comp) => (
                <tr key={comp.value}>
                  <td className="px-4 py-3 font-medium text-gray-900">{comp.label}</td>
                  <td className="px-4 py-3 text-gray-700">{comp.shelfLifeDays} days</td>
                  <td className="px-4 py-3 text-gray-600">{comp.storage}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </PublicLayout>
  );
}

export function PrivacyPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900">Privacy Policy</h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-gray-700">
          <p>
            LIFE LINK collects only the minimum personal and operational data necessary to
            coordinate voluntary blood donations, verify healthcare organizations, and maintain
            traceable blood bank inventory records.
          </p>
          <p>
            <strong>Donor Discovery Controls:</strong> Donor profiles are excluded from public
            discovery unless verified and explicitly opted in. Exact street addresses, dates of
            birth, email addresses, and personal telephone numbers are withheld from public search
            endpoints.
          </p>
          <p>
            <strong>Notification Confidentiality:</strong> In-app and email notifications never
            disclose sensitive patient identities or confidential medical diagnoses.
          </p>
          <p>
            <strong>Account Deletion:</strong> Donors may delete and anonymize their account from
            their profile settings at any time.
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}

export function TermsPage() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900">Terms & Conditions</h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-gray-700">
          <p>
            LIFE LINK provides software infrastructure for blood donor discovery, request
            coordination, and inventory tracking. LIFE LINK is not a clinical provider and does not
            render medical advice or certify donor medical fitness.
          </p>
          <p>
            Hospitals and blood banks must maintain valid regulatory licensure and submit truthful
            verification information. Unauthorized access, automated scraping, or misuse of donor
            outreach mechanisms results in immediate suspension and audit logging.
          </p>
        </div>
      </div>
    </PublicLayout>
  );
}
