import { useMemo, useState } from 'react';
import { ExternalLink, History } from 'lucide-react';
import { formatCurrencyBRL, formatDrawDateBR } from '../lib/formatters';
import type { Participation } from '../types';
import { ParticipationStatusText } from './StatusIndicator';

type HistoryFilter = 'todos' | 'confirmado' | 'em_analise' | 'pendente';

interface HistoryViewProps {
  participations: Participation[];
  loading: boolean;
  onGoHome: () => void;
}

export function HistoryView({ participations, loading, onGoHome }: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>('todos');

  const filtered = useMemo(() => {
    if (filter === 'todos') return participations;
    if (filter === 'pendente') {
      return participations.filter(
        (p) => p.status === 'aguardando_envio' || p.status === 'recusado'
      );
    }
    return participations.filter((p) => p.status === filter);
  }, [participations, filter]);

  const totalConfirmedAmount = useMemo(
    () =>
      participations
        .filter((p) => p.status === 'confirmado')
        .reduce((acc, item) => acc + item.totalAmount, 0),
    [participations]
  );

  const totalConfirmedQuotas = useMemo(
    () =>
      participations
        .filter((p) => p.status === 'confirmado')
        .reduce((acc, item) => acc + item.quotas, 0),
    [participations]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Histórico de participações
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Acompanhe todos os bolões em que você reservou cotas e o status de cada comprovante.
          </p>
        </div>

        <div className="flex items-center gap-6 text-right shrink-0">
          <div>
            <p className="text-xs text-slate-500">Cotas confirmadas</p>
            <p className="font-mono tabular-nums text-lg font-semibold text-slate-900">
              {totalConfirmedQuotas}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Total confirmado</p>
            <p className="font-mono tabular-nums text-lg font-semibold text-emerald-900">
              {formatCurrencyBRL(totalConfirmedAmount)}
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'todos', label: 'Todos' },
            { id: 'confirmado', label: 'Confirmados' },
            { id: 'em_analise', label: 'Em Análise' },
            { id: 'pendente', label: 'Pendentes / Recusados' },
          ] as { id: HistoryFilter; label: string }[]
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[38px] ${
                active
                  ? 'bg-emerald-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-12 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center">
          <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-4">
            <History className="w-5 h-5" />
          </div>
          <h2 className="text-base font-semibold text-slate-900">
            Nenhuma participação encontrada
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-sm mx-auto">
            {filter === 'todos'
              ? 'Você ainda não participou de nenhum bolão. Confira o bolão ativo na tela inicial.'
              : 'Não há registros com o filtro selecionado.'}
          </p>
          {filter === 'todos' && (
            <button
              type="button"
              onClick={onGoHome}
              className="mt-5 px-5 py-2.5 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-950 transition-colors cursor-pointer min-h-[44px]"
            >
              Ver bolão do momento
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3.5 px-5">Bolão</th>
                  <th className="py-3.5 px-4">Sorteio</th>
                  <th className="py-3.5 px-4 text-right">Cotas</th>
                  <th className="py-3.5 px-4 text-right">Total</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-5 text-right">Comprovante</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-slate-900">{item.poolTitle}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{item.poolModality}</p>
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                      {formatDrawDateBR(item.poolDrawDate)}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900">
                      {item.quotas}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900">
                      {formatCurrencyBRL(item.totalAmount)}
                    </td>
                    <td className="py-3.5 px-4">
                      <ParticipationStatusText status={item.status} />
                      {item.status === 'recusado' && item.rejectionReason && (
                        <p className="text-xs text-rose-700 mt-0.5 max-w-[200px] truncate">
                          {item.rejectionReason}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {item.receiptUrl ? (
                        <a
                          href={item.receiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 hover:underline whitespace-nowrap"
                        >
                          Abrir
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">Não enviado</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <ul className="md:hidden divide-y divide-slate-100">
            {filtered.map((item) => (
              <li key={item.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {item.poolTitle}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {item.poolModality} · Sorteio {formatDrawDateBR(item.poolDrawDate)}
                    </p>
                  </div>
                  <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 shrink-0">
                    {formatCurrencyBRL(item.totalAmount)}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-3 text-xs">
                  <ParticipationStatusText status={item.status} />
                  <div className="flex items-center gap-3">
                    <span className="font-mono tabular-nums text-slate-600">
                      {item.quotas} {item.quotas === 1 ? 'cota' : 'cotas'}
                    </span>
                    {item.receiptUrl && (
                      <a
                        href={item.receiptUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-800 font-medium"
                      >
                        Comprovante
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>

                {item.status === 'recusado' && item.rejectionReason && (
                  <p className="text-xs text-rose-700 leading-snug">
                    Motivo: {item.rejectionReason}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
