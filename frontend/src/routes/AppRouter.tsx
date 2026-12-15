import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { LandingPage } from '@/pages/public/LandingPage';
import {
  AboutPage,
  BloodGroupsPage,
  EligibilityPage,
  HowItWorksPage,
  PrivacyPage,
  TermsPage,
} from '@/pages/public/InfoPages';
import { SearchDonorsPage } from '@/pages/public/SearchDonorsPage';
import { EmergencyRequestsPage } from '@/pages/public/EmergencyRequestsPage';
import { ContactPage } from '@/pages/public/ContactPage';
import { LoginPage } from '@/pages/public/LoginPage';
import { RegisterPage } from '@/pages/public/RegisterPage';
import {
  DonorDashboard,
  DonorHistoryPage,
  DonorNotificationsPage,
  DonorProfilePage,
  DonorRequestsPage,
} from '@/pages/donor/DonorPages';
import {
  HospitalDashboard,
  HospitalFindDonorsPage,
  HospitalFulfillmentPage,
  HospitalInventoryPage,
  HospitalRequestsPage,
} from '@/pages/hospital/HospitalPages';
import {
  AdminAuditLogsPage,
  AdminDashboard,
  AdminInventoryPage,
  AdminOrganizationsPage,
  AdminRequestsPage,
  AdminUsersPage,
} from '@/pages/admin/AdminPages';

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/eligibility" element={<EligibilityPage />} />
        <Route path="/blood-groups" element={<BloodGroupsPage />} />
        <Route path="/search-donors" element={<SearchDonorsPage />} />
        <Route path="/emergency-requests" element={<EmergencyRequestsPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />

        {/* Donor Routes */}
        <Route
          path="/donor"
          element={
            <ProtectedRoute allowedRoles={['donor']}>
              <DonorDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/donor/profile"
          element={
            <ProtectedRoute allowedRoles={['donor']}>
              <DonorProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/donor/history"
          element={
            <ProtectedRoute allowedRoles={['donor']}>
              <DonorHistoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/donor/notifications"
          element={
            <ProtectedRoute allowedRoles={['donor']}>
              <DonorNotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/donor/requests"
          element={
            <ProtectedRoute allowedRoles={['donor']}>
              <DonorRequestsPage />
            </ProtectedRoute>
          }
        />

        {/* Hospital / Blood Bank Routes */}
        <Route
          path="/hospital"
          element={
            <ProtectedRoute allowedRoles={['hospital', 'admin']}>
              <HospitalDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/hospital/requests"
          element={
            <ProtectedRoute allowedRoles={['hospital', 'admin']}>
              <HospitalRequestsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/hospital/inventory"
          element={
            <ProtectedRoute allowedRoles={['hospital', 'admin']}>
              <HospitalInventoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/hospital/fulfillment"
          element={
            <ProtectedRoute allowedRoles={['hospital', 'admin']}>
              <HospitalFulfillmentPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/hospital/find-donors"
          element={
            <ProtectedRoute allowedRoles={['hospital', 'admin']}>
              <HospitalFindDonorsPage />
            </ProtectedRoute>
          }
        />

        {/* Administrator Routes */}
        <Route
          path="/admin"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminDashboard />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/organizations"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminOrganizationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/requests"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminRequestsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminUsersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/inventory"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminInventoryPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/audit-logs"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <AdminAuditLogsPage />
            </ProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
