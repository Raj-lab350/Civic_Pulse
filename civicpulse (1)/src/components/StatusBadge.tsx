import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Hammer,
  Hourglass,
  Info,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  PRIORITY_LABELS,
  STATUS_LABELS,
  type ComplaintPriority,
  type ComplaintStatus,
} from '../shared/civicLogic';

export function PriorityLabel({ priority }: { priority: ComplaintPriority }) {
  const styles: Record<ComplaintPriority, { text: string; Icon: typeof AlertOctagon }> = {
    critical: { text: 'text-rose-700', Icon: AlertOctagon },
    high: { text: 'text-amber-700', Icon: AlertTriangle },
    medium: { text: 'text-blue-700', Icon: Info },
    low: { text: 'text-slate-600', Icon: Clock },
  };
  const { text, Icon } = styles[priority] ?? styles.medium;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{PRIORITY_LABELS[priority]}</span>
    </span>
  );
}

export function StatusLabel({ status }: { status: ComplaintStatus }) {
  const styles: Record<ComplaintStatus, { text: string; Icon: typeof Clock }> = {
    submitted: { text: 'text-slate-700', Icon: Clock },
    assigned: { text: 'text-blue-700', Icon: Hourglass },
    in_progress: { text: 'text-indigo-700', Icon: Hammer },
    completion_requested: { text: 'text-amber-700', Icon: ShieldAlert },
    resolved: { text: 'text-teal-700', Icon: CheckCircle2 },
    disputed: { text: 'text-rose-700', Icon: AlertTriangle },
    rejected_spam: { text: 'text-slate-500', Icon: XCircle },
  };
  const { text, Icon } = styles[status] ?? styles.submitted;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${text}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{STATUS_LABELS[status]}</span>
    </span>
  );
}
