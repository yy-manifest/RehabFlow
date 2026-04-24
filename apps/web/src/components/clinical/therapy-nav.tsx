/**
 * Therapy sub-navigation — Programs + Sessions tabs
 */
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export function TherapyNav() {
  const pathname = usePathname();

  const tabs = [
    { href: '/therapy', label: 'Programs', icon: '📋', exact: true },
    { href: '/therapy/sessions', label: 'Sessions', icon: '📅' },
    { href: '/therapy/new', label: '+ New Program', icon: '✏️' },
    { href: '/therapy/sessions/new', label: '+ Schedule', icon: '🗓️' },
  ];

  return (
    <div className="flex gap-1 border-b border-gray-200 mb-6 overflow-x-auto">
      {tabs.map((tab) => {
        const isActive = (tab as any).exact
          ? pathname === tab.href
          : pathname.startsWith(tab.href) && pathname !== '/therapy';

        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              'flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors',
              isActive
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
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
