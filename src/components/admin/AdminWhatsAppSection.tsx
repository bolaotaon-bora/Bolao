import { useMemo, useState } from 'react';
import { Copy, MessageCircle, Check } from 'lucide-react';
import { useToast } from '../../context/ToastContext';
import {
  buildWhatsAppLink,
  formatCurrencyBRL,
  interpolateWhatsAppMessage,
} from '../../lib/formatters';
import type { Participation, Pool } from '../../types';
import { ParticipationStatusText } from '../StatusIndicator';

type Audience = 'todos' | 'pendente' | 'em_analise' | 'confirmado' | 'recusado';

interface AdminWhatsAppSectionProps {
  pools: Pool[];
  selectedPoolId: string;
  onSelectPoolId: (poolId: string) => void;
  participations: Participation[];
}

const PRESET_MESSAGES = [
  {
    label: 'Lembrete de comprovante',
    text: 'Passando para lembrar de enviar o link do comprovante Pix no Google Drive para garantirmos suas cotas antes do fechamento.',
  },
  {
    label: 'Fechamento em breve',
    text: 'O bolão será encerrado em breve! Confira suas cotas e envie seu comprovante para não ficar de fora.',
  },
  {
    label: 'Resultado publicado',
    text: 'O resultado do sorteio já está disponível no painel Bolão Ta On! Acesse para conferir as dezenas sorteadas.',
  },
];

export function AdminWhatsAppSection({
  pools,
  selectedPoolId,
  onSelectPoolId,
  participations,
}: AdminWhatsAppSectionProps) {
  const { showToast } = useToast();
  const [audience, setAudience] = useState<Audience>('pendente');
  const [message, setMessage] = useState(PRESET_MESSAGES[0].text);
  const [copiedContacts, setCopiedContacts] = useState(false);

  const selectedPool = useMemo(
    () => pools.find((p) => p.id === selectedPoolId) || null,
    [pools, selectedPoolId]
  );

  const recipients = useMemo(() => {
    return participations.filter((item) => {
      if (!item.userWhatsapp) return false;
      if (audience === 'todos') return true;
      if (audience === 'pendente') return item.status === 'aguardando_envio';
      return item.status === audience;
    });
  }, [participations, audience]);

  const handleCopyList = async () => {
    if (recipients.length === 0) {
      showToast({ type: 'info', title: 'Nenhum contato neste filtro' });
      return;
    }
    const text = recipients
      .map((r) => `${r.userName} - ${r.userWhatsapp} (${r.quotas} cotas · ${formatCurrencyBRL(r.totalAmount)})`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedContacts(true);
      showToast({
        type: 'success',
        title: `${recipients.length} contatos copiados`,
      });
      window.setTimeout(() => setCopiedContacts(false), 2200);
    } catch {
      showToast({ type: 'error', title: 'Não foi possível copiar os contatos.' });
    }
  };

  const renderMessageFor = (item: Participation) =>
    interpolateWhatsAppMessage(
      'Olá, {nome}! Sobre o bolão "{bolao}" ({modalidade} — {cotas} cotas, {total}): {mensagem}',
      {
        nome: item.userName.split(' ')[0],
        bolao: selectedPool?.title || item.poolTitle,
        modalidade: selectedPool?.modality || item.poolModality,
        cotas: item.quotas,
        total: formatCurrencyBRL(item.totalAmount),
        mensagem: message,
      }
    );

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex-1 max-w-md">
            <label htmlFor="wa-pool" className="block text-xs font-medium text-slate-600 mb-1.5">
              Bolão
            </label>
            <select
              id="wa-pool"
              value={selectedPoolId}
              onChange={(e) => onSelectPoolId(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            >
              {pools.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.modality} — {p.title}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => void handleCopyList()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer min-h-[44px] whitespace-nowrap shrink-0"
          >
            {copiedContacts ? <Check className="w-4 h-4 text-emerald-800" /> : <Copy className="w-4 h-4" />}
            {copiedContacts ? 'Lista copiada!' : `Copiar lista (${recipients.length})`}
          </button>
        </div>

        <div>
          <p className="text-xs font-medium text-slate-600 mb-2">Modelos rápidos</p>
          <div className="flex flex-wrap gap-2">
            {PRESET_MESSAGES.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setMessage(preset.text)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer min-h-[34px]"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="wa-message" className="block text-sm font-medium text-slate-800 mb-1.5">
            Mensagem do alerta
          </label>
          <textarea
            id="wa-message"
            rows={4}
            maxLength={1000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Escreva a mensagem que será aberta automaticamente no WhatsApp de cada participante..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
          />
          <p className="mt-1.5 text-xs text-slate-500">
            O link já inclui automaticamente o nome do participante, o título do bolão e a quantidade de cotas.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: 'pendente', label: 'Aguardando Envio' },
              { id: 'em_analise', label: 'Em Análise' },
              { id: 'confirmado', label: 'Confirmados' },
              { id: 'recusado', label: 'Recusados' },
              { id: 'todos', label: 'Todos' },
            ] as { id: Audience; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAudience(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
                audience === tab.id
                  ? 'bg-emerald-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Dispatch List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-100">
          <h2 className="font-display text-base font-semibold text-slate-900">
            Disparo rápido via WhatsApp ({recipients.length})
          </h2>
        </div>

        {recipients.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            Nenhum participante com WhatsApp cadastrado neste filtro.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recipients.map((item) => {
              const href = buildWhatsAppLink(item.userWhatsapp, renderMessageFor(item));
              return (
                <li
                  key={item.id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{item.userName}</p>
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mt-0.5">
                      <span className="font-mono tabular-nums">{item.userWhatsapp}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.quotas} {item.quotas === 1 ? 'cota' : 'cotas'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <ParticipationStatusText status={item.status} />
                    </div>
                  </div>
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-950 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Enviar WhatsApp
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
