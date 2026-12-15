import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  HeartHandshake,
  Lock,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import { PublicLayout } from '@/layouts/PublicLayout';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { BloodGroupBadge } from '@/components/shared/BloodGroupBadge';
import { publicService } from '@/services/publicService';

const FAQS = [
  {
    q: 'Does registering as a donor automatically confirm medical eligibility?',
    a: 'No. LIFE LINK tracks self-reported availability and reference intervals since your last donation. Final medical eligibility is always assessed in person by qualified healthcare staff at the blood bank or hospital.',
  },
  {
    q: 'Is my phone number or home address shown publicly in donor search?',
    a: 'Never. Only verified donors who explicitly enable discovery consent appear in search, and results show only masked display names, blood group, city, and a partial PIN prefix.',
  },
  {
    q: 'Do emergency blood requests skip verification?',
    a: 'No. Emergency requests are prioritized for rapid review, but every blood request still undergoes verification before donor matching notifications are sent.',
  },
  {
    q: 'How do hospitals manage blood inventory on LIFE LINK?',
    a: 'Verified hospitals and blood banks track traceable unit identifiers with component-specific shelf lives, atomic reservations, issuance logs, and expiry monitoring.',
  },
];

export function LandingPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['public-overview'],
    queryFn: () => publicService.getOverview(),
    retry: 1,
  });

  return (
    <PublicLayout>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-gray-100 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4 }}
              className="lg:col-span-7"
            >
              <span className="inline-flex items-center gap-2 rounded-full border border-crimson-200 bg-crimson-50 px-3.5 py-1 text-xs font-semibold text-crimson-800">
                <ShieldCheck className="h-3.5 w-3.5" /> Verified Healthcare Blood Coordination
              </span>
              <h1 className="mt-5 text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl">
                Connecting verified blood donors and hospitals with{' '}
                <span className="text-crimson-700">precision and privacy.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-gray-600">
                LIFE LINK centralizes consenting donor discovery, verified blood request triage,
                and transaction-safe blood bank inventory tracking in one dependable platform.
              </p>

              <div className="mt-8 flex flex-wrap gap-4">
                <Link to="/register?role=donor">
                  <Button size="lg">
                    Become a Donor <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link to="/emergency-requests">
                  <Button size="lg" variant="secondary">
                    <Siren className="h-4 w-4" /> Request Blood
                  </Button>
                </Link>
                <Link to="/search-donors">
                  <Button size="lg" variant="outline">
                    Search Donors
                  </Button>
                </Link>
              </div>
            </motion.div>

            {/* Real-time Blood Group Availability Overview */}
            <div className="lg:col-span-5">
              <Card className="border-gray-200 bg-gray-50/60 p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900">
                      Live Blood Group Availability
                    </h2>
                    <p className="text-xs text-gray-500">
                      Available units across verified blood centers
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700">
                    Database Live
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
                  {(data?.bloodGroupOverview ??
                    ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => ({
                      bloodGroup: bg,
                      availableUnits: 0,
                    }))
                  ).map((item) => (
                    <div
                      key={item.bloodGroup}
                      className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-3.5 py-2.5"
                    >
                      <BloodGroupBadge bloodGroup={item.bloodGroup} size="sm" />
                      <span className="text-sm font-semibold text-gray-900">
                        {isLoading ? '—' : `${item.availableUnits} u`}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* How Donation Works */}
      <section className="bg-gray-50/70 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold text-gray-900 sm:text-3xl">How LIFE LINK Works</h2>
            <p className="mt-2 text-gray-600">
              Every step enforces clinical verification, donor consent, and traceable coordination.
            </p>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[
              {
                step: '01',
                title: 'Register & Set Privacy',
                desc: 'Donors create a profile, choose explicit discovery consent, and update availability without exposing personal phone numbers.',
              },
              {
                step: '02',
                title: 'Verify Requests & Stock',
                desc: 'Hospitals submit requests with clinical contacts. Administrators verify organizations and requests before donor outreach begins.',
              },
              {
                step: '03',
                title: 'Match & Screen Clinically',
                desc: 'Consenting compatible donors receive privacy-safe alerts and undergo qualified healthcare screening at the collection center.',
              },
            ].map((item) => (
              <Card key={item.step} className="p-6">
                <span className="text-xs font-bold tracking-wider text-crimson-700">
                  STEP {item.step}
                </span>
                <h3 className="mt-2 text-lg font-semibold text-gray-900">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.desc}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Why Donate */}
      <section className="py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 className="text-2xl font-bold text-gray-900 sm:text-3xl">
                Why Voluntary Blood Donation Matters
              </h2>
              <p className="mt-3 text-gray-600">
                Because blood components have distinct shelf lives—platelets last only 5 days while
                red blood cells require refrigerated storage—consistent voluntary donation keeps
                hospitals prepared for trauma, surgery, oncology, and maternal care.
              </p>
              <ul className="mt-6 space-y-3 text-sm text-gray-700">
                {[
                  'Component-specific storage means regular replenishment is essential.',
                  'Privacy-preserving outreach respects donor autonomy and availability.',
                  'Clinical screening at certified facilities protects both donors and recipients.',
                ].map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-crimson-700" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Community Network Readiness (Real DB records only, zero fabricated numbers) */}
            <Card className="p-6">
              <div className="flex items-center gap-2 text-sm font-semibold text-crimson-800">
                <HeartHandshake className="h-5 w-5" /> Live Network Readiness
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Real-time counts derived directly from verified PostgreSQL records.
              </p>
              <div className="mt-5 grid grid-cols-2 gap-4">
                <div className="rounded-xl bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Verified Donors</p>
                  <p className="mt-1 text-2xl font-bold text-gray-900">
                    {data?.metrics.verifiedDonors ?? 0}
                  </p>
                </div>
                <div className="rounded-xl bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Verified Hospitals</p>
                  <p className="mt-1 text-2xl font-bold text-gray-900">
                    {data?.metrics.verifiedOrganizations ?? 0}
                  </p>
                </div>
                <div className="rounded-xl bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Active Verified Requests</p>
                  <p className="mt-1 text-2xl font-bold text-gray-900">
                    {data?.metrics.activeVerifiedRequests ?? 0}
                  </p>
                </div>
                <div className="rounded-xl bg-gray-50 p-4">
                  <p className="text-xs text-gray-500">Fulfilled Requests</p>
                  <p className="mt-1 text-2xl font-bold text-gray-900">
                    {data?.metrics.fulfilledRequests ?? 0}
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* Verified Hospitals */}
      <section className="border-y border-gray-100 bg-gray-50/70 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Verified Hospitals & Blood Banks</h2>
              <p className="mt-1 text-sm text-gray-600">
                Organizations vetted by administrators before managing stock or contacting donors.
              </p>
            </div>
            <Link to="/register?role=hospital">
              <Button variant="outline" size="sm">
                Register an Organization
              </Button>
            </Link>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data?.verifiedHospitals?.length ? (
              data.verifiedHospitals.map((org) => (
                <Card key={org.id} className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-crimson-50 text-crimson-700">
                        <Building2 className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-sm font-semibold text-gray-900">{org.name}</h3>
                        <p className="text-xs capitalize text-gray-500">
                          {org.organization_type.replace('_', ' ')} · {org.city}, {org.district}
                        </p>
                      </div>
                    </div>
                    <Lock className="h-4 w-4 text-emerald-600" aria-label="Verified" />
                  </div>
                </Card>
              ))
            ) : (
              <Card className="p-6 text-sm text-gray-600 sm:col-span-2 lg:col-span-3">
                No verified organizations are currently listed in the database. Register a hospital
                or run database seed migrations to populate verified centers.
              </Card>
            )}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold text-gray-900 sm:text-3xl">
            Frequently Asked Questions
          </h2>
          <div className="mt-8 space-y-4">
            {FAQS.map((item) => (
              <Card key={item.q} className="p-5">
                <h3 className="text-base font-semibold text-gray-900">{item.q}</h3>
                <p className="mt-2 text-sm leading-relaxed text-gray-600">{item.a}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
