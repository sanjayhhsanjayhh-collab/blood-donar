import { Link } from 'react-router-dom';
import { Droplets } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-gray-200 bg-gray-50">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-crimson-700 text-white">
                <Droplets className="h-4 w-4" />
              </span>
              <span className="text-base font-bold text-gray-900">
                LIFE <span className="text-crimson-700">LINK</span>
              </span>
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-gray-600">
              Centralized, privacy-first blood donor coordination, verified hospital request
              management, and traceable blood bank inventory platform.
            </p>
            <p className="mt-3 text-xs text-gray-500">
              Medical disclaimer: LIFE LINK coordinates logistics and discovery. All medical
              eligibility and transfusion compatibility assessments are performed solely by
              qualified healthcare personnel.
            </p>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-gray-900">Platform</h4>
            <ul className="mt-3 space-y-2 text-sm text-gray-600">
              <li>
                <Link to="/search-donors" className="hover:text-crimson-700">
                  Search Donors
                </Link>
              </li>
              <li>
                <Link to="/emergency-requests" className="hover:text-crimson-700">
                  Emergency Requests
                </Link>
              </li>
              <li>
                <Link to="/how-it-works" className="hover:text-crimson-700">
                  How It Works
                </Link>
              </li>
              <li>
                <Link to="/eligibility" className="hover:text-crimson-700">
                  Donation Eligibility
                </Link>
              </li>
              <li>
                <Link to="/blood-groups" className="hover:text-crimson-700">
                  Blood Groups
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-sm font-semibold text-gray-900">Governance & Legal</h4>
            <ul className="mt-3 space-y-2 text-sm text-gray-600">
              <li>
                <Link to="/about" className="hover:text-crimson-700">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-crimson-700">
                  Contact
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="hover:text-crimson-700">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-crimson-700">
                  Terms & Conditions
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-8 border-t border-gray-200 pt-6 text-xs text-gray-500">
          © {new Date().getFullYear()} LIFE LINK Healthcare Coordination Platform.
        </div>
      </div>
    </footer>
  );
}
