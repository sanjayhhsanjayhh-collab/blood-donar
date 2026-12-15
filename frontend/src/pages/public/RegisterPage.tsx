import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PublicLayout } from '@/layouts/PublicLayout';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Select } from '@/components/ui/input';
import { authService } from '@/services/authService';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import { BLOOD_GROUPS } from '@/utils/bloodCompatibility';

const registerSchema = z.object({
  role: z.enum(['donor', 'hospital', 'admin']),
  fullName: z.string().min(2, 'Full name is required'),
  email: z.string().email('Valid email required'),
  phone: z.string().min(7, 'Phone number required'),
  password: z
    .string()
    .min(8, 'Minimum 8 characters')
    .regex(/[A-Z]/, 'Include at least 1 uppercase letter')
    .regex(/[0-9]/, 'Include at least 1 number'),
  // Donor fields
  bloodGroup: z.string().optional(),
  dateOfBirth: z.string().optional(),
  city: z.string().optional(),
  district: z.string().optional(),
  pinCode: z.string().optional(),
  consentPublicDiscovery: z.boolean().optional(),
  consentEmergencyContact: z.boolean().optional(),
  // Hospital fields
  orgName: z.string().optional(),
  orgType: z.enum(['hospital', 'blood_bank', 'clinic']).optional(),
  licenseNumber: z.string().optional(),
  addressLine: z.string().optional(),
});

type RegisterValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const roleParam = searchParams.get('role');
  const initialRole: 'donor' | 'hospital' | 'admin' =
    roleParam === 'hospital' ? 'hospital' : roleParam === 'admin' ? 'admin' : 'donor';
  const [serverError, setServerError] = useState<string | null>(null);
  const { refreshUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const { data: setupStatus } = useQuery({
    queryKey: ['setup-status'],
    queryFn: () => authService.getSetupStatus(),
  });
  const canSetupAdmin = setupStatus?.hasAdmin === false;

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: initialRole,
      bloodGroup: 'O+',
      orgType: 'hospital',
      consentPublicDiscovery: true,
      consentEmergencyContact: true,
    },
  });

  const role = watch('role');

  useEffect(() => {
    if (roleParam === 'hospital') setValue('role', 'hospital');
    else if (roleParam === 'admin' && canSetupAdmin) setValue('role', 'admin');
    else if (roleParam === 'donor') setValue('role', 'donor');
  }, [roleParam, canSetupAdmin, setValue]);

  const onSubmit = async (values: RegisterValues) => {
    setServerError(null);
    try {
      if (values.role === 'admin') {
        const res = await authService.setupAdmin({
          email: values.email,
          password: values.password,
          fullName: values.fullName,
          phone: values.phone,
        });
        await refreshUser();
        toast({ variant: 'success', title: 'Initial administrator account created' });
        navigate(res.session ? '/admin' : '/login');
        return;
      }

      if (!values.city || values.city.trim().length < 2) {
        setServerError('City is required');
        return;
      }
      if (!values.district || values.district.trim().length < 2) {
        setServerError('District is required');
        return;
      }
      if (!values.pinCode || values.pinCode.trim().length < 3) {
        setServerError('PIN code is required');
        return;
      }

      const payload =
        values.role === 'donor'
          ? {
              email: values.email,
              password: values.password,
              fullName: values.fullName,
              phone: values.phone,
              role: 'donor',
              donorProfile: {
                bloodGroup: values.bloodGroup || 'O+',
                dateOfBirth: values.dateOfBirth || '1995-01-01',
                city: values.city,
                district: values.district,
                pinCode: values.pinCode,
                consentPublicDiscovery: Boolean(values.consentPublicDiscovery),
                consentEmergencyContact: Boolean(values.consentEmergencyContact),
              },
            }
          : {
              email: values.email,
              password: values.password,
              fullName: values.fullName,
              phone: values.phone,
              role: 'hospital',
              organization: {
                name: values.orgName || values.fullName,
                organizationType: values.orgType || 'hospital',
                licenseNumber: values.licenseNumber || '',
                email: values.email,
                phone: values.phone,
                addressLine: values.addressLine || `${values.city}, ${values.district}`,
                city: values.city,
                district: values.district,
                pinCode: values.pinCode,
              },
            };

      const res = await authService.register(payload);
      await refreshUser();
      toast({
        variant: 'success',
        title: 'Account registered',
        description:
          values.role === 'hospital'
            ? 'Your organization is pending administrator verification.'
            : 'Your donor profile is pending verification.',
      });
      if (res.session) {
        navigate(values.role === 'hospital' ? '/hospital' : '/donor');
      } else {
        navigate('/login');
      }
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Registration failed');
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <Card className="p-7">
          <h1 className="text-2xl font-bold text-gray-900">Create a LIFE LINK Account</h1>
          <p className="mt-1 text-sm text-gray-600">
            Select your account type. Administrators verify profiles before activation.
          </p>

          <div className={`mt-5 grid gap-3 ${canSetupAdmin ? 'sm:grid-cols-3' : 'grid-cols-2'}`}>
            <button
              type="button"
              onClick={() => setValue('role', 'donor')}
              className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                role === 'donor'
                  ? 'border-crimson-700 bg-crimson-50 text-crimson-800'
                  : 'border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Blood Donor
              <span className="mt-0.5 block text-xs font-normal text-gray-500">
                Manage availability & match alerts
              </span>
            </button>
            <button
              type="button"
              onClick={() => setValue('role', 'hospital')}
              className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                role === 'hospital'
                  ? 'border-crimson-700 bg-crimson-50 text-crimson-800'
                  : 'border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              Hospital / Blood Bank
              <span className="mt-0.5 block text-xs font-normal text-gray-500">
                Submit requests & manage stock
              </span>
            </button>
            {canSetupAdmin && (
              <button
                type="button"
                onClick={() => setValue('role', 'admin')}
                className={`rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                  role === 'admin'
                    ? 'border-crimson-700 bg-crimson-50 text-crimson-800'
                    : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                Initial Admin Setup
                <span className="mt-0.5 block text-xs font-normal text-gray-500">
                  First-run administrator
                </span>
              </button>
            )}
          </div>

          {serverError && (
            <div
              role="alert"
              className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="reg-name">
                  {role === 'hospital' ? 'Coordinator Full Name' : 'Full Name'}
                </Label>
                <Input id="reg-name" {...register('fullName')} />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-red-600">{errors.fullName.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="reg-phone">Phone</Label>
                <Input id="reg-phone" {...register('phone')} />
                {errors.phone && (
                  <p className="mt-1 text-xs text-red-600">{errors.phone.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="reg-email">Email</Label>
                <Input id="reg-email" type="email" {...register('email')} />
                {errors.email && (
                  <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>
                )}
              </div>
              <div>
                <Label htmlFor="reg-password">Password</Label>
                <Input id="reg-password" type="password" {...register('password')} />
                {errors.password && (
                  <p className="mt-1 text-xs text-red-600">{errors.password.message}</p>
                )}
              </div>

              {role === 'donor' ? (
                <>
                  <div>
                    <Label htmlFor="reg-bg">Blood Group</Label>
                    <Select id="reg-bg" {...register('bloodGroup')}>
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="reg-dob">Date of Birth</Label>
                    <Input id="reg-dob" type="date" required {...register('dateOfBirth')} />
                  </div>
                </>
              ) : role === 'hospital' ? (
                <>
                  <div>
                    <Label htmlFor="reg-org-name">Organization Name</Label>
                    <Input id="reg-org-name" required {...register('orgName')} />
                  </div>
                  <div>
                    <Label htmlFor="reg-org-type">Organization Type</Label>
                    <Select id="reg-org-type" {...register('orgType')}>
                      <option value="hospital">Hospital</option>
                      <option value="blood_bank">Blood Bank</option>
                      <option value="clinic">Clinic</option>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="reg-license">License / Registration Number</Label>
                    <Input id="reg-license" required {...register('licenseNumber')} />
                  </div>
                  <div>
                    <Label htmlFor="reg-address">Facility Street Address</Label>
                    <Input id="reg-address" required {...register('addressLine')} />
                  </div>
                </>
              ) : null}

              {role !== 'admin' && (
                <>
                  <div>
                    <Label htmlFor="reg-city">City</Label>
                    <Input id="reg-city" {...register('city')} />
                    {errors.city && (
                      <p className="mt-1 text-xs text-red-600">{errors.city.message}</p>
                    )}
                  </div>
                  <div>
                    <Label htmlFor="reg-district">District</Label>
                    <Input id="reg-district" {...register('district')} />
                    {errors.district && (
                      <p className="mt-1 text-xs text-red-600">{errors.district.message}</p>
                    )}
                  </div>
                  <div>
                    <Label htmlFor="reg-pin">PIN Code</Label>
                    <Input id="reg-pin" {...register('pinCode')} />
                    {errors.pinCode && (
                      <p className="mt-1 text-xs text-red-600">{errors.pinCode.message}</p>
                    )}
                  </div>
                </>
              )}
            </div>

            {role === 'donor' && (
              <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs text-gray-700">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    {...register('consentPublicDiscovery')}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300 text-crimson-700"
                  />
                  <span>
                    Consent to anonymized discovery once verified (required to appear in Donor
                    Search; phone and exact address stay private).
                  </span>
                </label>
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    {...register('consentEmergencyContact')}
                    className="mt-0.5 h-4 w-4 rounded border-gray-300 text-crimson-700"
                  />
                  <span>Receive match invitations for verified urgent blood requests.</span>
                </label>
              </div>
            )}

            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? 'Creating account...' : 'Create Account'}
            </Button>
          </form>

          <p className="mt-5 text-center text-sm text-gray-600">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-crimson-700 hover:underline">
              Sign in
            </Link>
          </p>
        </Card>
      </div>
    </PublicLayout>
  );
}
