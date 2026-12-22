import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  CopyCheck,
  Info,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../../hooks/useAppContext';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 text-center leading-tight font-semibold rounded-full transition-all duration-150 cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed select-none';
  const sizes = {
    sm: 'min-h-[40px] px-4 py-2 text-sm',
    md: 'min-h-[46px] px-5 py-2.5 text-sm sm:text-base',
    lg: 'min-h-[52px] px-7 py-3 text-base',
  };
  const variants = {
    primary:
      'bg-[var(--brand-leaf)] hover:bg-[var(--brand-leaf-hover)] text-white shadow-sm hover:shadow',
    secondary:
      'bg-[var(--bg-sage)] hover:bg-[#dce8d2] dark:hover:bg-[#234334] text-[var(--brand-forest)]',
    outline:
      'bg-[var(--bg-surface)] hover:bg-[var(--bg-sage-muted)] text-[var(--brand-forest)] shadow-sm',
    ghost:
      'bg-transparent hover:bg-[var(--bg-sage-muted)] text-[var(--text-primary)]',
    danger:
      'bg-[var(--status-danger)] hover:opacity-90 text-white shadow-sm',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${sizes[size]} ${variants[variant]} ${className}`}
      {...rest}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

export function Card({
  className = '',
  variant = 'default',
  children,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { variant?: 'default' | 'sage' }) {
  const cls = variant === 'sage' ? 'cl-card-sage' : 'cl-card';
  return (
    <div className={`${cls} p-5 sm:p-6 ${className}`} {...rest}>
      {children}
    </div>
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-sm font-semibold text-[var(--text-primary)]"
      >
        {label}{' '}
        {required && (
          <span className="text-[var(--status-danger)]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {hint && !error && (
        <p className="text-xs text-[var(--text-muted)]">{hint}</p>
      )}
      {error && (
        <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
          {error}
        </p>
      )}
    </div>
  );
}

export const inputClassName =
  'w-full min-h-[46px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm sm:text-base text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--brand-leaf)] focus:outline-none';

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const { className = '', ...rest } = props;
  return <input className={`${inputClassName} ${className}`} {...rest} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const { className = '', ...rest } = props;
  return (
    <textarea
      className={`${inputClassName} min-h-[110px] py-3 ${className}`}
      {...rest}
    />
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const { className = '', children, ...rest } = props;
  return (
    <select className={`${inputClassName} ${className}`} {...rest}>
      {children}
    </select>
  );
}

const STATUS_META: Record<
  string,
  { bg: string; text: string; icon: React.ComponentType<{ className?: string }> }
> = {
  queued: {
    bg: 'bg-[var(--accent-terracotta-soft)] border-[var(--accent-terracotta)]/40',
    text: 'text-[var(--accent-terracotta)]',
    icon: Clock,
  },
  pending: {
    bg: 'bg-[var(--accent-terracotta-soft)] border-[var(--accent-terracotta)]/40',
    text: 'text-[var(--accent-terracotta)]',
    icon: Clock,
  },
  pending_review: {
    bg: 'bg-[var(--accent-terracotta-soft)] border-[var(--accent-terracotta)]/40',
    text: 'text-[var(--accent-terracotta)]',
    icon: Clock,
  },
  verified: {
    bg: 'bg-[var(--bg-sage)] border-[var(--brand-leaf)]/30',
    text: 'text-[var(--brand-leaf)]',
    icon: CheckCircle2,
  },
  approved: {
    bg: 'bg-[var(--bg-sage)] border-[var(--brand-leaf)]/30',
    text: 'text-[var(--brand-leaf)]',
    icon: CheckCircle2,
  },
  assigned: {
    bg: 'bg-[var(--bg-sage)] border-[var(--border-strong)]',
    text: 'text-[var(--brand-forest)]',
    icon: Truck,
  },
  in_progress: {
    bg: 'bg-[var(--bg-sage)] border-[var(--brand-leaf)]/40',
    text: 'text-[var(--brand-leaf)]',
    icon: Sparkles,
  },
  evidence_submitted: {
    bg: 'bg-[var(--accent-terracotta-soft)] border-[var(--accent-terracotta)]/40',
    text: 'text-[var(--accent-terracotta)]',
    icon: Info,
  },
  completed: {
    bg: 'bg-[var(--bg-sage)] border-[var(--brand-leaf)]/40',
    text: 'text-[var(--brand-leaf)]',
    icon: CheckCircle2,
  },
  rechecked: {
    bg: 'bg-[var(--bg-sage)] border-[var(--brand-leaf)]/40',
    text: 'text-[var(--brand-leaf)]',
    icon: CheckCircle2,
  },
  closed: {
    bg: 'bg-[var(--bg-sage)] border-[var(--border-strong)]',
    text: 'text-[var(--brand-forest)]',
    icon: CheckCircle2,
  },
  duplicate: {
    bg: 'bg-[var(--bg-sage-muted)] border-[var(--border-strong)]',
    text: 'text-[var(--text-secondary)]',
    icon: CopyCheck,
  },
  reopened: {
    bg: 'bg-[var(--accent-terracotta-soft)] border-[var(--accent-terracotta)]/50',
    text: 'text-[var(--accent-terracotta)]',
    icon: RotateCcw,
  },
  rejected: {
    bg: 'bg-[var(--status-danger-bg)] border-[var(--status-danger)]/40',
    text: 'text-[var(--status-danger)]',
    icon: XCircle,
  },
  revoked: {
    bg: 'bg-[var(--status-danger-bg)] border-[var(--status-danger)]/40',
    text: 'text-[var(--status-danger)]',
    icon: ShieldAlert,
  },
};

export function StatusBadge({ status }: { status: string }) {
  const { language, translate } = useApp();
  const meta = STATUS_META[status] ?? {
    bg: 'bg-[var(--bg-sage-muted)] border-[var(--border-subtle)]',
    text: 'text-[var(--text-primary)]',
    icon: Info,
  };
  const Icon = meta.icon;
  const knownStatuses = [
    'queued',
    'verified',
    'rejected',
    'duplicate',
    'assigned',
    'in_progress',
    'evidence_submitted',
    'completed',
    'rechecked',
    'closed',
    'reopened',
    'pending',
    'approved',
    'revoked',
  ] as const;
  const label = (knownStatuses as readonly string[]).includes(status)
    ? translate(language, 'statuses', status as (typeof knownStatuses)[number])
    : status.replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${meta.bg} ${meta.text}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function Alert({
  variant = 'info',
  title,
  children,
  className = '',
}: {
  variant?: 'info' | 'success' | 'warning' | 'danger';
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const styles = {
    info: 'bg-[var(--bg-sage-muted)] border-[var(--border-strong)] text-[var(--text-primary)]',
    success: 'bg-[var(--bg-sage)] border-[var(--brand-leaf)]/40 text-[var(--brand-forest)]',
    warning:
      'bg-[var(--accent-terracotta-soft)] border-[var(--accent-terracotta)]/50 text-[var(--text-primary)]',
    danger:
      'bg-[var(--status-danger-bg)] border-[var(--status-danger)]/50 text-[var(--status-danger)]',
  };
  const Icon =
    variant === 'danger'
      ? XCircle
      : variant === 'warning'
        ? AlertTriangle
        : variant === 'success'
          ? CheckCircle2
          : Info;

  return (
    <div
      role={variant === 'danger' ? 'alert' : 'status'}
      className={`flex items-start gap-3 rounded-2xl border p-4 text-sm ${styles[variant]} ${className}`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div className="space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function Skeleton({ className = 'h-6 w-full' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-xl bg-[var(--bg-sage)]/75 ${className}`}
    />
  );
}

export function EmptyState({
  icon: Icon = Info,
  title,
  description,
  action,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="cl-card-sage flex flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--bg-surface)] text-[var(--brand-leaf)] shadow-sm">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="max-w-md text-sm text-[var(--text-secondary)]">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  confirmDisabled = false,
  variant = 'primary',
  loading = false,
  onConfirm,
  onCancel,
  children,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  confirmDisabled?: boolean;
  variant?: 'primary' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="cl-card w-full max-w-md space-y-4 p-6">
        <div className="flex items-start justify-between gap-3">
          <h3 id="confirm-dialog-title" className="text-lg font-bold">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="cl-touch flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:bg-[var(--bg-sage-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="text-sm text-[var(--text-secondary)]">{description}</p>
        {children}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant={variant === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            loading={loading}
            disabled={confirmDisabled}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
