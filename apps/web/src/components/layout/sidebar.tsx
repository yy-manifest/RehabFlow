/**
 * Sidebar Navigation — Role-aware menu with break-glass access
 */
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { cn } from '@/lib/utils';
import { ClinicalRole } from '@rehabflow/shared';

interface NavItem {
  label: string;
  href: string;
  icon: string;
  roles?: ClinicalRole[];
  separator?: boolean;
  danger?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', href: '/', icon: '📊' },
  { label: 'Patients', href: '/patients', icon: '🏥',
    roles: [ClinicalRole.PHYSIATRIST, ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.RECEPTION] },
  { label: 'Admissions', href: '/admissions', icon: '📋',
    roles: [ClinicalRole.RECEPTION, ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST] },
  { label: 'Bedside Logs', href: '/logs', icon: '📝',
    roles: [ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST] },
  { label: 'Medications', href: '/medications', icon: '💊',
    roles: [ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST] },
  { label: 'Therapy', href: '/therapy', icon: '🏋️',
    roles: [ClinicalRole.PHYSIOTHERAPIST, ClinicalRole.PHYSIATRIST, ClinicalRole.NURSE_SUPERVISOR] },
  { label: 'Alerts & Tasks', href: '/alerts', icon: '🔔',
    roles: [ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST, ClinicalRole.PHYSIOTHERAPIST] },
  { label: 'Rooms', href: '/rooms', icon: '🛏️',
    roles: [ClinicalRole.ADMIN, ClinicalRole.RECEPTION, ClinicalRole.NURSE_SUPERVISOR] },
  { label: 'Reports', href: '/reports', icon: '📈',
    roles: [ClinicalRole.PHYSIATRIST, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.ADMIN] },

  // Separator
  { label: '', href: '', icon: '', separator: true },

  { label: 'User Management', href: '/admin', icon: '⚙️',
    roles: [ClinicalRole.ADMIN] },

  // Break-glass — emergency access
  { label: 'Emergency Access', href: '/break-glass', icon: '🚨', danger: true,
    roles: [ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST] },
];

export function Sidebar() {
  const pathname = usePathname();
  const { user, logout, hasRole } = useAuth();

  const visibleItems = NAV_ITEMS.filter((item) => {
    if (item.separator) return true;
    if (!item.roles) return true;
    return item.roles.some((role) => hasRole(role));
  });

  return (
    <aside className="flex h-screen w-64 flex-col border-r border-gray-200 bg-white">
      {/* Logo */}
      <div className="flex h-16 items-center border-b border-gray-200 px-6">
        <Link href="/" className="flex items-center gap-2">
          <span className="text-xl font-bold text-brand-700">RehabFlow</span>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto p-4">
        <ul className="space-y-1">
          {visibleItems.map((item, idx) => {
            if (item.separator) {
              return <li key={`sep-${idx}`} className="my-3 border-t border-gray-200" />;
            }

            const isActive = item.href === '/'
              ? pathname === '/'
              : pathname.startsWith(item.href);

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    item.danger && !isActive && 'text-red-600 hover:bg-red-50',
                    isActive && !item.danger && 'bg-brand-50 text-brand-700',
                    isActive && item.danger && 'bg-red-50 text-red-700',
                    !isActive && !item.danger && 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                  )}
                >
                  <span className="text-lg">{item.icon}</span>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* User info + logout */}
      <div className="border-t border-gray-200 p-4">
        {user && (
          <div className="mb-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-brand-700 text-xs font-bold">
                {user.firstName[0]}{user.lastName[0]}
              </div>
              <div>
                <p className="text-sm font-medium text-gray-900">
                  {user.firstName} {user.lastName}
                </p>
                <p className="text-xs text-gray-500">{user.role}</p>
              </div>
            </div>
          </div>
        )}
        <button
          onClick={logout}
          className="w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 transition-colors"
        >
          🔒 Sign Out
        </button>
      </div>
    </aside>
  );
}
