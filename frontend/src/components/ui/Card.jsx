import { cn } from '../../lib/cn.js';

export function Card({ className, elevated = false, children, ...props }) {
  return (
    <div
      className={cn(
        'bg-card text-card-foreground rounded-2xl border border-border/80',
        elevated ? 'shadow-(--shadow-vhb-card) border-transparent' : 'shadow-(--shadow-vhb-soft)',
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className, children, ...props }) {
  return (
    <div className={cn('px-5 py-4 border-b border-border/70 flex items-center justify-between gap-3', className)} {...props}>
      {children}
    </div>
  );
}

export function CardBody({ className, children, ...props }) {
  return (
    <div className={cn('p-5', className)} {...props}>
      {children}
    </div>
  );
}
