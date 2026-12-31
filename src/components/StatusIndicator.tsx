import { CheckCircle2, Clock, AlertCircle, XCircle, Lock, Unlock } from 'lucide-react';
import {
  PARTICIPATION_STATUS_LABELS,
  POOL_STATUS_LABELS,
} from '../lib/constants';
import type { ParticipationStatus, PoolStatus } from '../types';

export function ParticipationStatusText({ status }: { status: ParticipationStatus }) {
  const config = {
    aguardando_envio: {
      icon: Clock,
      color: 'text-amber-700',
    },
    em_analise: {
      icon: AlertCircle,
      color: 'text-sky-700',
    },
    confirmado: {
      icon: CheckCircle2,
      color: 'text-emerald-800',
    },
    recusado: {
      icon: XCircle,
      color: 'text-rose-700',
    },
  }[status];

  const Icon = config.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${config.color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="whitespace-nowrap">{PARTICIPATION_STATUS_LABELS[status]}</span>
    </span>
  );
}

export function PoolStatusText({
  status,
  inverted = false,
}: {
  status: PoolStatus;
  inverted?: boolean;
}) {
  const Icon = status === 'aberto' ? Unlock : Lock;
  const color = inverted
    ? status === 'aberto'
      ? 'text-emerald-200'
      : 'text-amber-200'
    : status === 'aberto'
      ? 'text-emerald-800'
      : status === 'fechado'
        ? 'text-amber-700'
        : 'text-slate-600';

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${color}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span className="whitespace-nowrap">{POOL_STATUS_LABELS[status]}</span>
    </span>
  );
}
