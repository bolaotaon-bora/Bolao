import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  ExternalLink,
  MessageCircle,
  Copy,
  Search,
  Eye,
  FolderOpen,
  FolderPlus,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { LIMITS } from '../../lib/constants';
import {
  DriveAuthError,
  ensureAdminPoolFolder,
  getDrivePreviewUrl,
  saveCopyToAdminFolder,
} from '../../lib/driveService';
import { parseFriendlyError } from '../../lib/firebase';
import { reviewParticipation } from '../../lib/firestoreService';
import { buildWhatsAppLink, formatCurrencyBRL } from '../../lib/formatters';
import type { Participation, Pool } from '../../types';
import { ParticipationStatusText } from '../StatusIndicator';

interface AdminParticipantsSectionProps {
  pools: Pool[];
  selectedPoolId: string;
  onSelectPoolId: (poolId: string) => void;
  participations: Participation[];
  loading: boolean;
}

type StatusFilter = 'todos' | 'em_analise' | 'confirmado' | 'aguardando_envio' | 'recusado';

export function AdminParticipantsSection({
  pools,
  selectedPoolId,
  onSelectPoolId,
  participations,
  loading,
}: AdminParticipantsSectionProps) {
  const { firebaseUser, driveAccessToken, connectGoogleDrive, clearDriveToken } = useAuth();
  const { showToast } = useToast();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('todos');
  const [searchTerm, setSearchTerm] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Participation | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [previewTarget, setPreviewTarget] = useState<Participation | null>(null);
  const [copyConfirmTarget, setCopyConfirmTarget] = useState<Participation | null>(null);
  const [folderBusy, setFolderBusy] = useState(false);

  const selectedPool = useMemo(
    () => pools.find((p) => p.id === selectedPoolId) || null,
    [pools, selectedPoolId]
  );

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return participations.filter((item) => {
      if (statusFilter !== 'todos' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.userName.toLowerCase().includes(q) ||
        item.userCpf.toLowerCase().includes(q) ||
        item.userWhatsapp.toLowerCase().includes(q)
      );
    });
  }, [participations, statusFilter, searchTerm]);

  const metrics = useMemo(() => {
    const confirmed = participations.filter((p) => p.status === 'confirmado');
    const inReview = participations.filter((p) => p.status === 'em_analise');
    const pending = participations.filter((p) => p.status === 'aguardando_envio');
    return {
      totalCount: participations.length,
      confirmedQuotas: confirmed.reduce((s, p) => s + p.quotas, 0),
      confirmedAmount: confirmed.reduce((s, p) => s + p.totalAmount, 0),
      inReviewCount: inReview.length,
      pendingCount: pending.length,
    };
  }, [participations]);

  const handleApprove = async (item: Participation) => {
    if (!firebaseUser) return;
    setBusyId(item.id);
    try {
      await reviewParticipation({
        participation: item,
        adminUid: firebaseUser.uid,
        nextStatus: 'confirmado',
      });
      showToast({
        type: 'success',
        title: 'Participação confirmada',
        description: `${item.userName} (${item.quotas} ${item.quotas === 1 ? 'cota' : 'cotas'}) efetivado.`,
      });
      if (previewTarget?.id === item.id) {
        setPreviewTarget({ ...item, status: 'confirmado', rejectionReason: '' });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao aprovar',
        description: parseFriendlyError(err),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!firebaseUser || !rejectTarget) return;
    setBusyId(rejectTarget.id);
    try {
      await reviewParticipation({
        participation: rejectTarget,
        adminUid: firebaseUser.uid,
        nextStatus: 'recusado',
        rejectionReason: rejectReason,
      });
      showToast({
        type: 'info',
        title: 'Comprovante recusado',
        description: `${rejectTarget.userName} poderá corrigir e reenviar.`,
      });
      if (previewTarget?.id === rejectTarget.id) {
        setPreviewTarget(null);
      }
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao recusar',
        description: parseFriendlyError(err),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyUserPix = async (pixKey: string, userName: string) => {
    if (!pixKey) return;
    try {
      await navigator.clipboard.writeText(pixKey);
      showToast({
        type: 'success',
        title: 'Chave Pix copiada',
        description: `Chave de ${userName} copiada para rateio.`,
      });
    } catch {
      showToast({ type: 'error', title: 'Não foi possível copiar a chave.' });
    }
  };

  const [createdFolderUrl, setCreatedFolderUrl] = useState<string>('');

  const handlePrepareAdminFolder = async () => {
    setFolderBusy(true);
    try {
      const token = driveAccessToken || (await connectGoogleDrive());
      if (!token) return;
      const folder = await ensureAdminPoolFolder(token, selectedPool?.title);
      setCreatedFolderUrl(folder.webViewLink);
      showToast({
        type: 'success',
        title: 'Pasta pronta no seu Google Drive',
        description: 'Toque em "Abrir pasta" para visualizar em nova aba.',
      });
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearDriveToken();
        showToast({
          type: 'info',
          title: 'Reconecte sua conta Google Drive',
          description: 'Sua sessão expirou. Tente novamente.',
        });
      } else {
        showToast({
          type: 'error',
          title: 'Erro ao preparar pasta',
          description: parseFriendlyError(err),
        });
      }
    } finally {
      setFolderBusy(false);
    }
  };

  const handleExecuteCopyToFolder = async () => {
    if (!copyConfirmTarget) return;
    setBusyId(copyConfirmTarget.id);
    try {
      const token = driveAccessToken || (await connectGoogleDrive());
      if (!token) return;
      const result = await saveCopyToAdminFolder(token, {
        receiptUrl: copyConfirmTarget.receiptUrl,
        poolTitle: copyConfirmTarget.poolTitle,
        userName: copyConfirmTarget.userName,
        quotas: copyConfirmTarget.quotas,
      });
      setCreatedFolderUrl(result.folderUrl);
      showToast({
        type: 'success',
        title: 'Cópia salva no seu Google Drive',
        description: `Arquivado na pasta "${copyConfirmTarget.poolTitle}".`,
      });
    } catch (err) {
      if (err instanceof DriveAuthError) {
        clearDriveToken();
        showToast({
          type: 'info',
          title: 'Reconecte sua conta Google Drive',
          description: 'Sua sessão expirou. Tente novamente.',
        });
      } else {
        showToast({
          type: 'error',
          title: 'Não foi possível salvar cópia',
          description: parseFriendlyError(err),
        });
      }
    } finally {
      setBusyId(null);
      setCopyConfirmTarget(null);
    }
  };

  if (pools.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
        Crie um bolão na aba <strong>Bolões &amp; Pix</strong> para gerenciar participantes e comprovantes.
      </div>
    );
  }

  const previewIframeUrl = previewTarget ? getDrivePreviewUrl(previewTarget.receiptUrl) : null;

  return (
    <div className="space-y-6">
      {/* Pool Selector + KPI Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="w-full md:max-w-md">
            <label htmlFor="adm-pool-select" className="block text-xs font-medium text-slate-600 mb-1.5">
              Bolão selecionado
            </label>
            <select
              id="adm-pool-select"
              value={selectedPoolId}
              onChange={(e) => {
                onSelectPoolId(e.target.value);
                setCreatedFolderUrl('');
              }}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            >
              {pools.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.modality} — {p.title}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={folderBusy}
              onClick={() => void handlePrepareAdminFolder()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 cursor-pointer min-h-[42px] whitespace-nowrap"
            >
              <FolderPlus className="w-4 h-4 text-emerald-800" />
              {folderBusy ? 'Preparando...' : 'Pasta no Drive'}
            </button>
            {createdFolderUrl && (
              <a
                href={createdFolderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-950 min-h-[42px] whitespace-nowrap"
              >
                <FolderOpen className="w-4 h-4" />
                Abrir pasta
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pt-4 border-t border-slate-100">
          <div>
            <p className="text-xs text-slate-500">Arrecadado</p>
            <p className="font-mono tabular-nums text-base font-semibold text-emerald-900">
              {formatCurrencyBRL(metrics.confirmedAmount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Cotas confirmadas</p>
            <p className="font-mono tabular-nums text-base font-semibold text-slate-900">
              {metrics.confirmedQuotas} / {selectedPool?.maxQuotas ?? 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Em análise</p>
            <p className="font-mono tabular-nums text-base font-semibold text-sky-700">
              {metrics.inReviewCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Aguardando envio</p>
            <p className="font-mono tabular-nums text-base font-semibold text-amber-700">
              {metrics.pendingCount}
            </p>
          </div>
        </div>

        {/* Search + Filter */}
        <div className="pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome, CPF ou WhatsApp"
              className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'todos', label: 'Todos' },
                { id: 'em_analise', label: 'Em Análise' },
                { id: 'aguardando_envio', label: 'Aguardando' },
                { id: 'confirmado', label: 'Confirmados' },
                { id: 'recusado', label: 'Recusados' },
              ] as { id: StatusFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer min-h-[36px] ${
                  statusFilter === tab.id
                    ? 'bg-emerald-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Participants Table / Mobile Cards */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 bg-slate-100 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
          Nenhum participante encontrado para este filtro.
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {/* Desktop table */}
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3.5 px-5">Participante</th>
                  <th className="py-3.5 px-3">Contato &amp; Pix</th>
                  <th className="py-3.5 px-3 text-right">Cotas</th>
                  <th className="py-3.5 px-3 text-right">Total</th>
                  <th className="py-3.5 px-3">Comprovante</th>
                  <th className="py-3.5 px-3">Status</th>
                  <th className="py-3.5 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((item) => {
                  const waHref = buildWhatsAppLink(
                    item.userWhatsapp,
                    `Olá, ${item.userName}! Sobre sua participação no bolão "${item.poolTitle}" (${item.quotas} ${item.quotas === 1 ? 'cota' : 'cotas'}): `
                  );
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-4 px-5">
                        <p className="font-semibold text-slate-900">{item.userName}</p>
                        <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                          CPF: {item.userCpf || '—'}
                        </p>
                      </td>
                      <td className="py-4 px-3 space-y-1">
                        <p className="text-xs font-mono tabular-nums text-slate-700">
                          {item.userWhatsapp || '—'}
                        </p>
                        {item.userPixKey ? (
                          <button
                            type="button"
                            onClick={() => void handleCopyUserPix(item.userPixKey, item.userName)}
                            className="inline-flex items-center gap-1 text-xs text-emerald-800 hover:underline cursor-pointer"
                            title="Copiar chave Pix do participante para rateio"
                          >
                            <Copy className="w-3 h-3 shrink-0" />
                            <span className="max-w-[150px] truncate">{item.userPixKey}</span>
                          </button>
                        ) : (
                          <p className="text-xs text-slate-400">Pix não informado</p>
                        )}
                      </td>
                      <td className="py-4 px-3 text-right font-mono tabular-nums text-slate-900">
                        {item.quotas}
                      </td>
                      <td className="py-4 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                        {formatCurrencyBRL(item.totalAmount)}
                      </td>
                      <td className="py-4 px-3">
                        {item.receiptUrl ? (
                          <div className="flex flex-col items-start gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewTarget(item)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline whitespace-nowrap cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              Visualizar
                            </button>
                            <a
                              href={item.receiptUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 whitespace-nowrap"
                            >
                              Abrir no Drive
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Sem envio</span>
                        )}
                      </td>
                      <td className="py-4 px-3">
                        <ParticipationStatusText status={item.status} />
                        {item.rejectionReason && (
                          <p
                            className="text-xs text-rose-700 mt-1 max-w-[160px] truncate"
                            title={item.rejectionReason}
                          >
                            {item.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="py-4 px-5">
                        <div className="flex items-center justify-end gap-1.5">
                          {item.status !== 'confirmado' && (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => void handleApprove(item)}
                              title="Aprovar / Efetivar"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-950 disabled:opacity-50 cursor-pointer whitespace-nowrap min-h-[34px]"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Aprovar
                            </button>
                          )}
                          {item.status !== 'recusado' && (
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() => {
                                setRejectTarget(item);
                                setRejectReason(item.rejectionReason || '');
                              }}
                              title="Recusar"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-700 text-xs font-medium hover:bg-rose-50 disabled:opacity-50 cursor-pointer whitespace-nowrap min-h-[34px]"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Recusar
                            </button>
                          )}
                          {item.userWhatsapp && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Chamar ${item.userName} no WhatsApp`}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-slate-200 text-emerald-800 hover:bg-emerald-50"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet cards */}
          <ul className="lg:hidden divide-y divide-slate-100">
            {filtered.map((item) => {
              const waHref = buildWhatsAppLink(
                item.userWhatsapp,
                `Olá, ${item.userName}! Sobre sua participação no bolão "${item.poolTitle}" (${item.quotas} ${item.quotas === 1 ? 'cota' : 'cotas'}): `
              );
              return (
                <li key={item.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{item.userName}</p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                        CPF: {item.userCpf || '—'} · {item.userWhatsapp || '—'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                        {formatCurrencyBRL(item.totalAmount)}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500">
                        {item.quotas} {item.quotas === 1 ? 'cota' : 'cotas'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <ParticipationStatusText status={item.status} />
                    {item.userPixKey ? (
                      <button
                        type="button"
                        onClick={() => void handleCopyUserPix(item.userPixKey, item.userName)}
                        className="inline-flex items-center gap-1 text-emerald-800 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span className="max-w-[180px] truncate">Pix: {item.userPixKey}</span>
                      </button>
                    ) : (
                      <span className="text-slate-400">Pix não informado</span>
                    )}
                  </div>

                  {item.rejectionReason && (
                    <p className="text-xs text-rose-700">Motivo: {item.rejectionReason}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {item.receiptUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewTarget(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium text-emerald-800 hover:bg-slate-50 cursor-pointer min-h-[40px]"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Visualizar
                      </button>
                    )}
                    {item.status !== 'confirmado' && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => void handleApprove(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-900 text-white text-xs font-medium hover:bg-emerald-950 cursor-pointer min-h-[40px]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Aprovar
                      </button>
                    )}
                    {item.status !== 'recusado' && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => {
                          setRejectTarget(item);
                          setRejectReason(item.rejectionReason || '');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 text-rose-700 text-xs font-medium hover:bg-rose-50 cursor-pointer min-h-[40px]"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Recusar
                      </button>
                    )}
                    {item.userWhatsapp && (
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-emerald-800 text-xs font-medium hover:bg-emerald-50 min-h-[40px]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Integrated Receipt Preview Modal */}
      {previewTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="p-4 sm:px-6 border-b border-slate-200 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="font-display text-base sm:text-lg font-semibold text-slate-900 truncate">
                  Comprovante · {previewTarget.userName}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  {previewTarget.quotas} {previewTarget.quotas === 1 ? 'cota' : 'cotas'} ·{' '}
                  {formatCurrencyBRL(previewTarget.totalAmount)} · CPF {previewTarget.userCpf || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTarget(null)}
                aria-label="Fechar visualização"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-[320px] sm:min-h-[460px] bg-slate-100 relative">
              {previewIframeUrl ? (
                <iframe
                  src={previewIframeUrl}
                  title={`Comprovante de ${previewTarget.userName}`}
                  className="w-full h-full min-h-[320px] sm:min-h-[460px] border-0"
                  allow="autoplay"
                />
              ) : (
                <div className="h-full min-h-[260px] flex flex-col items-center justify-center p-6 text-center gap-3">
                  <p className="text-sm text-slate-600 max-w-sm">
                    Este link não oferece visualização embutida. Abra em uma nova aba para conferir o comprovante.
                  </p>
                  <a
                    href={previewTarget.receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-950"
                  >
                    <ExternalLink className="w-4 h-4" />
                    Abrir comprovante
                  </a>
                </div>
              )}
            </div>

            <div className="p-4 sm:px-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={previewTarget.receiptUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir no Drive
                </a>
                {previewIframeUrl && (
                  <button
                    type="button"
                    disabled={busyId === previewTarget.id}
                    onClick={() => setCopyConfirmTarget(previewTarget)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-medium text-emerald-800 hover:bg-emerald-50 cursor-pointer min-h-[40px]"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    Salvar na minha pasta
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {previewTarget.status !== 'recusado' && (
                  <button
                    type="button"
                    disabled={busyId === previewTarget.id}
                    onClick={() => {
                      setRejectTarget(previewTarget);
                      setRejectReason(previewTarget.rejectionReason || '');
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer min-h-[40px]"
                  >
                    <XCircle className="w-4 h-4" />
                    Recusar
                  </button>
                )}
                {previewTarget.status !== 'confirmado' && (
                  <button
                    type="button"
                    disabled={busyId === previewTarget.id}
                    onClick={() => void handleApprove(previewTarget)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-900 text-white text-xs font-semibold hover:bg-emerald-950 cursor-pointer min-h-[40px]"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Aprovar / Efetivar
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Saving Copy to Admin Drive Folder */}
      {copyConfirmTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Salvar cópia no seu Google Drive?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Isso criará uma cópia do comprovante de <strong>{copyConfirmTarget.userName}</strong> dentro da pasta{' '}
              <strong>Bolão Ta On — Comprovantes / {copyConfirmTarget.poolTitle}</strong> no seu Google Drive.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCopyConfirmTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[40px]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyId === copyConfirmTarget.id}
                onClick={() => void handleExecuteCopyToFolder()}
                className="px-4 py-2 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-950 disabled:opacity-60 cursor-pointer min-h-[40px]"
              >
                Confirmar e salvar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-[60] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Recusar comprovante
            </h3>
            <p className="text-sm text-slate-600">
              Informe um motivo opcional para <strong>{rejectTarget.userName}</strong> corrigir e reenviar.
            </p>
            <textarea
              rows={3}
              maxLength={LIMITS.rejectionReasonMax}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ex.: O arquivo está ilegível ou não corresponde ao valor das cotas."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[40px]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyId === rejectTarget.id}
                onClick={() => void handleConfirmReject()}
                className="px-4 py-2 rounded-xl bg-rose-700 text-white text-sm font-medium hover:bg-rose-800 disabled:opacity-60 cursor-pointer min-h-[40px]"
              >
                Confirmar recusa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
