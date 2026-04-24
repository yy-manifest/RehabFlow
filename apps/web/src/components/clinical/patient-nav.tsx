/**
 * Patient sub-navigation tabs — appears on all patient detail pages
 */
'use client';

import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useAuth } from '@/hooks/use-auth';
import { ClinicalRole } from '@rehabflow/shared';
import { cn } from '@/lib/utils';

export function PatientNav() {
  const params = useParams();
  const pathname = usePathname();
  const { hasRole } = useAuth();
  const patientId = params.id as string;
  const basePath = `/patients/${patientId}`;

  const tabs: { href: string; label: string; icon: string; exact?: boolean; roles?: ClinicalRole[]; danger?: boolean }[] = [
    { href: basePath, label: 'Profile', icon: '👤', exact: true },
    {
      href: `${basePath}/logs`, label: 'Bedside Logs', icon: '📝',
      roles: [ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST],
    },
    {
      href: `${basePath}/medications`, label: 'Medications', icon: '💊',
      roles: [ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST],
    },
    {
      href: `${basePath}/vitals`, label: 'Vitals', icon: '❤️',
      roles: [ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST],
    },
    {
      href: `${basePath}/assessments`, label: 'Assessments', icon: '📊',
      roles: [ClinicalRole.NURSE, ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST, ClinicalRole.PHYSIOTHERAPIST],
    },
    {
    {
      href: `${basePath}/reports`, label: 'Reports', icon: '📋',
      roles: [ClinicalRole.NURSE_SUPERVISOR, ClinicalRole.PHYSIATRIST, ClinicalRole.PHYSIOTHERAPIST],
    },
    {
      href: `${basePath}/discharge`, label: 'Discharge', icon: '🚪', danger: true,
      roles: [ClinicalRole.PHYSIATRIST, ClinicalRole.NURSE_SUPERVISOR],
    },

  const visibleTabs = tabs.filter((tab) => {
    if (!tab.roles) return true;
    return tab.roles.some((r: ClinicalRole) => hasRole(r));
  });

  return (
    <div className="flex gap-1 border-b border-gray-200 mb-6 overflow-x-auto">
      {visibleTabs.map((tab) => {
        const isActive = tab.exact
          ? pathname === tab.href
          : pathname.startsWith(tab.href);

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              'flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors',
              isActive && !tab.danger && 'border-brand-600 text-brand-700',
              isActive && tab.danger && 'border-red-600 text-red-700',
              !isActive && !tab.danger && 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300',
              !isActive && tab.danger && 'border-transparent text-red-400 hover:text-red-600 hover:border-red-300',
            )}
          >
            <span>{tab.icon}</span>
            {tab.label}
          </Link>
        );
      })}
    </div>
  );
}
