import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Save, Trash2, Edit3, Star } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  DEFAULT_WHATSAPP_TEMPLATE,
  LIMITS,
  LOTTERY_MODALITIES,
  PIX_KEY_TYPES,
  type LotteryModality,
  type PixKeyType,
} from '../../lib/constants';
import { parseFriendlyError } from '../../lib/firebase';
import {
  createPool,
  deletePool,
  savePixSettings,
  updatePool,
  type PoolFormInput,
} from '../../lib/firestoreService';
import { formatCurrencyBRL, formatDrawDateBR } from '../../lib/formatters';
import type { PixSettings, Pool, PoolStatus } from '../../types';
import { PoolStatusText } from '../StatusIndicator';

interface AdminPoolsSectionProps {
  pools: Pool[];
  pixSettings: PixSettings | null;
}

const EMPTY_POOL_FORM: PoolFormInput = {
  modality: 'Mega-Sena',
  title: '',
  contestNumber: '',
  drawDate: new Date().toISOString().slice(0, 10),
  drawTime: '20:00',
  quotaPrice: 25,
  maxQuotas: 20,
  rules: '',
  status: 'aberto',
  isFeatured: true,
  resultNumbers: '',
  prizeSummary: '',
};

export function AdminPoolsSection({ pools, pixSettings }: AdminPoolsSectionProps) {
  const { firebaseUser } = useAuth();
  const { showToast } = useToast();

  // Pix settings form
  const [pixKeyType, setPixKeyType] = useState<PixKeyType>(pixSettings?.pixKeyType || 'email');
  const [pixKey, setPixKey] = useState(pixSettings?.pixKey || '');
  const [receiverName, setReceiverName] = useState(pixSettings?.receiverName || '');
  const [bankName, setBankName] = useState(pixSettings?.bankName || '');
  const [savingPix, setSavingPix] = useState(false);

  useEffect(() => {
    if (!pixSettings) return;
    setPixKeyType(pixSettings.pixKeyType);
    setPixKey(pixSettings.pixKey);
    setReceiverName(pixSettings.receiverName);
    setBankName(pixSettings.bankName);
  }, [pixSettings]);

  // Pool form
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PoolFormInput>(EMPTY_POOL_FORM);
  const [savingPool, setSavingPool] = useState(false);
  const [deletingPool, setDeletingPool] = useState<Pool | null>(null);

  const handleSavePix = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (pixKey.trim().length < 3 || receiverName.trim().length < 2) {
      showToast({
        type: 'error',
        title: 'Preencha a chave Pix e o nome do recebedor',
      });
      return;
    }

    setSavingPix(true);
    try {
      await savePixSettings(firebaseUser.uid, {
        pixKey,
        pixKeyType,
        receiverName,
        bankName,
        whatsappTemplate: pixSettings?.whatsappTemplate || DEFAULT_WHATSAPP_TEMPLATE,
      });
      showToast({
        type: 'success',
        title: 'Chave Pix do administrador salva',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar chave Pix',
        description: parseFriendlyError(err),
      });
    } finally {
      setSavingPix(false);
    }
  };

  const handleSubmitPool = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    if (form.title.trim().length < 3) {
      showToast({ type: 'error', title: 'Informe um título para o bolão (mínimo 3 caracteres).' });
      return;
    }
    if (!form.drawDate) {
      showToast({ type: 'error', title: 'Informe a data do sorteio.' });
      return;
    }
    if (!(form.quotaPrice > 0)) {
      showToast({ type: 'error', title: 'O valor da cota deve ser maior que zero.' });
      return;
    }

    setSavingPool(true);
    try {
      if (editingId) {
        await updatePool(editingId, form);
        showToast({ type: 'success', title: 'Bolão atualizado com sucesso' });
      } else {
        await createPool(firebaseUser.uid, form);
        showToast({ type: 'success', title: 'Novo bolão criado e publicado' });
      }
      setEditingId(null);
      setForm(EMPTY_POOL_FORM);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar bolão',
        description: parseFriendlyError(err),
      });
    } finally {
      setSavingPool(false);
    }
  };

  const startEdit = (pool: Pool) => {
    setEditingId(pool.id);
    setForm({
      modality: pool.modality,
      title: pool.title,
      contestNumber: pool.contestNumber,
      drawDate: pool.drawDate,
      drawTime: pool.drawTime,
      quotaPrice: pool.quotaPrice,
      maxQuotas: pool.maxQuotas,
      rules: pool.rules,
      status: pool.status,
      isFeatured: pool.isFeatured,
      resultNumbers: pool.resultNumbers,
      prizeSummary: pool.prizeSummary,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmDelete = async () => {
    if (!deletingPool) return;
    try {
      await deletePool(deletingPool.id);
      if (editingId === deletingPool.id) {
        setEditingId(null);
        setForm(EMPTY_POOL_FORM);
      }
      showToast({ type: 'success', title: 'Bolão removido' });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao remover bolão',
        description: parseFriendlyError(err),
      });
    } finally {
      setDeletingPool(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Pix Settings */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6">
        <h2 className="font-display text-lg font-semibold text-slate-900">
          Chave Pix oficial do administrador
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Esta chave aparece em destaque na tela inicial para todos os participantes realizarem o pagamento das cotas.
        </p>

        <form onSubmit={handleSavePix} className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
          <div>
            <label htmlFor="adm-pix-type" className="block text-xs font-medium text-slate-700 mb-1.5">
              Tipo de chave
            </label>
            <select
              id="adm-pix-type"
              value={pixKeyType}
              onChange={(e) => setPixKeyType(e.target.value as PixKeyType)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            >
              {PIX_KEY_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="adm-pix-key" className="block text-xs font-medium text-slate-700 mb-1.5">
              Chave Pix
            </label>
            <input
              id="adm-pix-key"
              type="text"
              maxLength={LIMITS.pixKeyMax}
              value={pixKey}
              onChange={(e) => setPixKey(e.target.value)}
              placeholder="bolaotaon@gmail.com"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="adm-pix-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Nome do recebedor
            </label>
            <input
              id="adm-pix-name"
              type="text"
              maxLength={LIMITS.receiverNameMax}
              value={receiverName}
              onChange={(e) => setReceiverName(e.target.value)}
              placeholder="Nome completo"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div>
            <label htmlFor="adm-pix-bank" className="block text-xs font-medium text-slate-700 mb-1.5">
              Banco / Instituição
            </label>
            <input
              id="adm-pix-bank"
              type="text"
              maxLength={LIMITS.bankNameMax}
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="Ex.: Nubank, Banco do Brasil"
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-4 pt-1">
            <button
              type="submit"
              disabled={savingPix}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-950 transition-colors disabled:opacity-60 cursor-pointer min-h-[44px]"
            >
              <Save className="w-4 h-4" />
              {savingPix ? 'Salvando...' : 'Salvar chave Pix'}
            </button>
          </div>
        </form>
      </section>

      {/* Create / Edit Pool Form */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {editingId ? 'Editar bolão' : 'Criar novo bolão'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Defina modalidade, valor da cota, regras e status.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_POOL_FORM);
              }}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancelar edição
            </button>
          )}
        </div>

        <form onSubmit={handleSubmitPool} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="pool-mod" className="block text-xs font-medium text-slate-700 mb-1.5">
                Modalidade
              </label>
              <select
                id="pool-mod"
                value={form.modality}
                onChange={(e) => setForm({ ...form, modality: e.target.value as LotteryModality })}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              >
                {LOTTERY_MODALITIES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="pool-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                Título / Nome do bolão
              </label>
              <input
                id="pool-title"
                type="text"
                maxLength={LIMITS.poolTitleMax}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex.: Mega-Sena da Virada — Grupo Oficial"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="pool-contest" className="block text-xs font-medium text-slate-700 mb-1.5">
                Concurso
              </label>
              <input
                id="pool-contest"
                type="text"
                maxLength={LIMITS.contestNumberMax}
                value={form.contestNumber}
                onChange={(e) => setForm({ ...form, contestNumber: e.target.value })}
                placeholder="Ex.: 2810"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label htmlFor="pool-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                Data do sorteio
              </label>
              <input
                id="pool-date"
                type="date"
                value={form.drawDate}
                onChange={(e) => setForm({ ...form, drawDate: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="pool-time" className="block text-xs font-medium text-slate-700 mb-1.5">
                Horário
              </label>
              <input
                id="pool-time"
                type="time"
                value={form.drawTime}
                onChange={(e) => setForm({ ...form, drawTime: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="pool-price" className="block text-xs font-medium text-slate-700 mb-1.5">
                Valor da cota (R$)
              </label>
              <input
                id="pool-price"
                type="number"
                step="0.01"
                min="0.01"
                max="100000"
                value={form.quotaPrice}
                onChange={(e) => setForm({ ...form, quotaPrice: parseFloat(e.target.value) || 0 })}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="pool-max" className="block text-xs font-medium text-slate-700 mb-1.5">
                Máximo de cotas
              </label>
              <input
                id="pool-max"
                type="number"
                min="1"
                max={LIMITS.maxQuotasPerPool}
                value={form.maxQuotas}
                onChange={(e) => setForm({ ...form, maxQuotas: parseInt(e.target.value, 10) || 1 })}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <div className="col-span-2 lg:col-span-1">
              <label htmlFor="pool-status" className="block text-xs font-medium text-slate-700 mb-1.5">
                Status
              </label>
              <select
                id="pool-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as PoolStatus })}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              >
                <option value="aberto">Aberto</option>
                <option value="fechado">Fechado</option>
                <option value="encerrado">Encerrado</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="pool-rules" className="block text-xs font-medium text-slate-700 mb-1.5">
              Regras completas do bolão
            </label>
            <textarea
              id="pool-rules"
              rows={4}
              maxLength={LIMITS.poolRulesMax}
              value={form.rules}
              onChange={(e) => setForm({ ...form, rules: e.target.value })}
              placeholder="Descreva quantidade de jogos, prazo limite do Pix, como será feita a divisão dos prêmios e demais combinados..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pool-result" className="block text-xs font-medium text-slate-700 mb-1.5">
                Dezenas sorteadas <span className="text-slate-400 font-normal">(pós-sorteio)</span>
              </label>
              <input
                id="pool-result"
                type="text"
                maxLength={LIMITS.resultNumbersMax}
                value={form.resultNumbers}
                onChange={(e) => setForm({ ...form, resultNumbers: e.target.value })}
                placeholder="Ex.: 04 - 12 - 23 - 38 - 45 - 59"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white font-mono text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="pool-prize" className="block text-xs font-medium text-slate-700 mb-1.5">
                Resumo da premiação <span className="text-slate-400 font-normal">(opcional)</span>
              </label>
              <input
                id="pool-prize"
                type="text"
                maxLength={LIMITS.prizeSummaryMax}
                value={form.prizeSummary}
                onChange={(e) => setForm({ ...form, prizeSummary: e.target.value })}
                placeholder="Ex.: Quadra premiada — R$ 80,00 por cota"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isFeatured}
                onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-emerald-800 focus:ring-emerald-700"
              />
              Definir como Bolão do Momento em destaque
            </label>

            <button
              type="submit"
              disabled={savingPool}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-900 text-white text-sm font-semibold hover:bg-emerald-950 transition-colors disabled:opacity-60 cursor-pointer min-h-[44px]"
            >
              {editingId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {savingPool
                ? 'Salvando...'
                : editingId
                  ? 'Atualizar bolão'
                  : 'Publicar bolão'}
            </button>
          </div>
        </form>
      </section>

      {/* Existing Pools List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-6 border-b border-slate-100">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Bolões cadastrados ({pools.length})
          </h2>
        </div>

        {pools.length === 0 ? (
          <p className="p-6 text-sm text-slate-500">
            Nenhum bolão criado ainda. Preencha o formulário acima para publicar o primeiro.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {pools.map((pool) => (
              <li
                key={pool.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
                    <span className="font-semibold text-emerald-900">{pool.modality}</span>
                    {pool.contestNumber && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>Concurso {pool.contestNumber}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{formatDrawDateBR(pool.drawDate)}</span>
                    <span aria-hidden="true">·</span>
                    <PoolStatusText status={pool.status} />
                    {pool.isFeatured && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                          <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                          Destaque
                        </span>
                      </>
                    )}
                  </div>
                  <p className="mt-1 text-base font-semibold text-slate-900 truncate">
                    {pool.title}
                  </p>
                  <p className="mt-0.5 text-xs font-mono tabular-nums text-slate-600">
                    {formatCurrencyBRL(pool.quotaPrice)} / cota · {pool.confirmedQuotas}/{pool.maxQuotas} confirmadas
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(pool)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[40px]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingPool(pool)}
                    aria-label={`Excluir ${pool.title}`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 bg-white text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer min-h-[40px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Excluir
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Delete Confirmation Modal */}
      {deletingPool && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <h3 className="font-display text-lg font-semibold text-slate-900">
              Excluir bolão?
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Você está prestes a excluir <strong>{deletingPool.title}</strong>. Esta ação não remove os registros históricos de participações já gravados.
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeletingPool(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer min-h-[40px]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                className="px-4 py-2 rounded-xl bg-rose-700 text-white text-sm font-medium hover:bg-rose-800 cursor-pointer min-h-[40px]"
              >
                Confirmar exclusão
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
