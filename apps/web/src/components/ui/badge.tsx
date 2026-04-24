import { cn } from '@/lib/utils';

interface BadgeProps {
  variant?: 'default' | 'critical' | 'high' | 'medium' | 'low' | 'success' | 'outline';
  children: React.ReactNode;
  className?: string;
}

export function Badge({ variant = 'default', children, className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
        variant === 'default' && 'bg-gray-100 text-gray-800',
        variant === 'critical' && 'bg-red-100 text-red-800 animate-pulse',
        variant === 'high' && 'bg-orange-100 text-orange-800',
        variant === 'medium' && 'bg-yellow-100 text-yellow-800',
        variant === 'low' && 'bg-blue-100 text-blue-800',
        variant === 'success' && 'bg-green-100 text-green-800',
        variant === 'outline' && 'border border-gray-300 text-gray-700',
        className
      )}
    >
      {children}
    </span>
  );
}
