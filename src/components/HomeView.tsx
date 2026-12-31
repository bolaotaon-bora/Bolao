import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Copy,
  Check,
  ExternalLink,
  Minus,
  Plus,
  Send,
  AlertCircle,
  Trophy,
  Info,
  Upload,
  FileText,
  Link2,
  X,
} from 'lucide-react';
import heroBackdrop from '../assets/images/hero_emerald_backdrop_1798746058914.jpg';
import emptyPoolArt from '../assets/images/empty_pool_minimal_1798746059113.jpg';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ADMIN_EMAIL, LIMITS, PIX_KEY_TYPES } from '../lib/constants';
import {
  DriveAuthError,
  uploadReceiptToDrive,
  validateReceiptFile,
} from '../lib/driveService';
import { parseFriendlyError } from '../lib/firebase';
import { upsertUserParticipation } from '../lib/firestoreService';
import {
  formatCurrencyBRL,
  formatDrawDateBR,
  isGoogleDriveUrl,
  isValidSafeHttpsUrl,
  normalizeHttpsUrl,
} from '../lib/formatters';
import type { AppRoute, Participation, PixSettings, Pool } from '../types';
import { ParticipationStatusText, PoolStatusText } from './StatusIndicator';

interface HomeViewProps {
  pools: Pool[];
  poolsLoading: boolean;
  pixSettings: PixSettings | null;
  participations: Participation[];
  onNavigate: (route: AppRoute) => void;
}

type UploadMode = 'arquivo' | 'link';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function HomeView({
  pools,
  poolsLoading,
  pixSettings,
  participations,
  onNavigate,
}: HomeViewProps) {
  const { profile, isAdmin, driveAccessToken, connectGoogleDrive, clearDriveToken } = useAuth();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const defaultPool = useMemo(() => {
    const featuredOpen = pools.find((p) => p.isFeatured && p.status === 'aberto');
    if (featuredOpen) return featuredOpen;
    const anyFeatured = pools.find((p) => p.isFeatured);
    if (anyFeatured) return anyFeatured;
    const anyOpen = pools.find((p) => p.status === 'aberto');
    return anyOpen || pools[0] || null;
  }, [pools]);

  const [selectedPoolId, setSelectedPoolId] = useState<string>('');
  const activePool = useMemo(() => {
    if (selectedPoolId) {
      const found = pools.find((p) => p.id === selectedPoolId);
      if (found) return found;
    }
    return defaultPool;
  }, [pools, selectedPoolId, defaultPool]);

  const currentParticipation = useMemo(() => {
    if (!activePool) return null;
    return participations.find((p) => p.poolId === activePool.id) || null;
  }, [participations, activePool]);

  const [quotas, setQuotas] = useState<number>(1);
  const [uploadMode, setUploadMode] = useState<UploadMode>('arquivo');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [receiptUrl, setReceiptUrl] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [uploadStage, setUploadStage] = useState('');
  const [copiedPix, setCopiedPix] = useState(false);
  const [urlError, setUrlError] = useState('');

  useEffect(() => {
    if (currentParticipation) {
      setQuotas(currentParticipation.quotas);
      setReceiptUrl(currentParticipation.receiptUrl || '');
    } else {
      setQuotas(1);
      setReceiptUrl('');
    }
    setSelectedFile(null);
    setFileError('');
    setUrlError('');
  }, [
    activePool?.id,
    currentParticipation?.id,
    currentParticipation?.receiptUrl,
    currentParticipation?.quotas,
  ]);

  const handleCopyPix = async () => {
    if (!pixSettings?.pixKey) return;
    try {
      await navigator.clipboard.writeText(pixSettings.pixKey);
      setCopiedPix(true);
      showToast({
        type: 'success',
        title: 'Chave Pix copiada',
        description: `${pixSettings.pixKey} pronta para colar no seu banco.`,
      });
      window.setTimeout(() => setCopiedPix(false), 2400);
    } catch {
      showToast({
        type: 'error',
        title: 'Não foi possível copiar automaticamente',
        description: 'Selecione a chave Pix manualmente e copie.',
      });
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      setFileError('');
      return;
    }
    const validationErr = validateReceiptFile(file);
    if (validationErr) {
      setSelectedFile(null);
      setFileError(validationErr);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setFileError('');
    setSelectedFile(file);
  };

  const handleSubmitParticipation = async (e: FormEvent) => {
    e.preventDefault();
    if (!activePool || !profile) return;

    setSubmitting(true);
    setUrlError('');
    setFileError('');

    try {
      let finalReceiptUrl = normalizeHttpsUrl(receiptUrl);

      if (uploadMode === 'arquivo' && selectedFile) {
        setUploadStage('Conectando ao Google Drive...');
        let token = driveAccessToken;
        if (!token) {
          token = await connectGoogleDrive();
        }
        if (!token) {
          setUploadStage('');
          setSubmitting(false);
          return;
        }

        setUploadStage('Enviando comprovante e compartilhando com o Admin...');
        let uploaded;
        try {
          uploaded = await uploadReceiptToDrive(token, {
            file: selectedFile,
            poolModality: activePool.modality,
            poolTitle: activePool.title,
            userName: profile.fullName,
            quotas,
          });
        } catch (uploadErr) {
          if (uploadErr instanceof DriveAuthError) {
            clearDriveToken();
            showToast({
              type: 'info',
              title: 'Sessão do Google Drive expirada',
              description: 'Toque novamente em enviar para reconectar sua conta Google.',
            });
            setUploadStage('');
            setSubmitting(false);
            return;
          }
          throw uploadErr;
        }

        finalReceiptUrl = uploaded.webViewLink;
        setReceiptUrl(finalReceiptUrl);
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';

        if (!uploaded.sharedWithAdmin) {
          showToast({
            type: 'info',
            title: 'Arquivo enviado ao seu Drive',
            description: `Não foi possível compartilhar automaticamente. Libere visualização para ${ADMIN_EMAIL} no Drive se necessário.`,
          });
        }
      } else if (uploadMode === 'link' && finalReceiptUrl && !isValidSafeHttpsUrl(finalReceiptUrl)) {
        setUrlError('Cole um link válido começando com https:// (ex.: link do Google Drive).');
        setUploadStage('');
        setSubmitting(false);
        return;
      }

      setUploadStage('Salvando participação...');
      const nextStatus = await upsertUserParticipation({
        pool: activePool,
        profile,
        quotas,
        receiptUrl: finalReceiptUrl,
      });

      if (nextStatus === 'em_analise') {
        showToast({
          type: 'success',
          title: 'Comprovante enviado para análise',
          description: `Seu arquivo já foi encaminhado para ${ADMIN_EMAIL} conferir e aprovar.`,
        });
      } else {
        showToast({
          type: 'success',
          title: 'Reserva registrada',
          description: 'Envie o comprovante assim que realizar o Pix.',
        });
      }
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar participação',
        description: parseFriendlyError(err),
      });
    } finally {
      setUploadStage('');
      setSubmitting(false);
    }
  };

  if (poolsLoading) {
    return (
      <div className="space-y-6">
        <div className="h-56 bg-slate-200/70 rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-72 bg-slate-200/70 rounded-2xl animate-pulse" />
          <div className="lg:col-span-5 h-72 bg-slate-200/70 rounded-2xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (!activePool) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-6 p-8 sm:p-12 flex flex-col justify-center">
          <p className="text-xs font-medium text-emerald-800 mb-2">Bolão do Momento</p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Nenhum bolão publicado ainda
          </h1>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-md">
            Assim que o administrador abrir um novo bolão, você verá aqui as regras, o valor da cota, a chave Pix e o envio do comprovante.
          </p>
          {isAdmin && (
            <div className="mt-6">
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-emerald-900 text-white text-sm font-semibold hover:bg-emerald-950 transition-colors cursor-pointer min-h-[44px]"
              >
                Criar primeiro bolão no Admin
              </button>
            </div>
          )}
        </div>
        <div className="lg:col-span-6 min-h-[240px] lg:min-h-[340px] bg-slate-100">
          <img
            src={emptyPoolArt}
            alt="Vidro fosco verde esmeralda sobre gesso claro"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </div>
    );
  }

  const remainingQuotas = Math.max(0, activePool.maxQuotas - activePool.confirmedQuotas);
  const progressPct =
    activePool.maxQuotas > 0
      ? Math.min(100, Math.round((activePool.confirmedQuotas / activePool.maxQuotas) * 100))
      : 0;
  const maxAllowedForUser = Math.min(
    LIMITS.maxQuotasPerParticipation,
    Math.max(
      1,
      remainingQuotas +
        (currentParticipation?.status === 'confirmado' ? currentParticipation.quotas : 0)
    )
  );
  const estimatedTotal = quotas * activePool.quotaPrice;
  const isConfirmed = currentParticipation?.status === 'confirmado';
  const canSubmit = activePool.status === 'aberto' && !isConfirmed;
  const normalizedPreview = normalizeHttpsUrl(receiptUrl);
  const looksLikeDrive = normalizedPreview ? isGoogleDriveUrl(normalizedPreview) : false;
  const pixTypeLabel =
    PIX_KEY_TYPES.find((t) => t.value === pixSettings?.pixKeyType)?.label ||
    pixSettings?.pixKeyType;

  return (
    <div className="space-y-6">
      {/* Switcher if multiple pools exist */}
      {pools.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {pools.slice(0, 8).map((pool) => {
            const isSelected = pool.id === activePool.id;
            return (
              <button
                key={pool.id}
                type="button"
                onClick={() => setSelectedPoolId(pool.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[38px] border ${
                  isSelected
                    ? 'bg-emerald-900 text-white border-emerald-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                }`}
              >
                {pool.modality} · {pool.title}
              </button>
            );
          })}
        </div>
      )}

      {/* Hero Featured Pool Card */}
      <section className="relative rounded-2xl overflow-hidden bg-emerald-950 text-white">
        <img
          src={heroBackdrop}
          alt="Fundo editorial em pedra verde esmeralda com arcos dourados"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-emerald-950/95 via-emerald-950/80 to-emerald-950/45" />

        <div className="relative p-6 sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-emerald-100/90 mb-3">
            <span className="font-semibold text-amber-200">{activePool.modality}</span>
            {activePool.contestNumber && (
              <>
                <span aria-hidden="true">·</span>
                <span>Concurso {activePool.contestNumber}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              Sorteio {formatDrawDateBR(activePool.drawDate)}
              {activePool.drawTime ? ` às ${activePool.drawTime}` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <PoolStatusText status={activePool.status} inverted />
          </div>

          <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white max-w-2xl">
            {activePool.title}
          </h1>

          {/* 4-column summary strip aligned inside hero bottom */}
          <div className="mt-8 pt-6 border-t border-white/15 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs text-emerald-200/80">Valor por cota</p>
              <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-white">
                {formatCurrencyBRL(activePool.quotaPrice)}
              </p>
            </div>
            <div>
              <p className="text-xs text-emerald-200/80">Cotas confirmadas</p>
              <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-white">
                {activePool.confirmedQuotas} / {activePool.maxQuotas}
              </p>
            </div>
            <div>
              <p className="text-xs text-emerald-200/80">Cotas disponíveis</p>
              <p className="mt-1 font-mono tabular-nums text-xl sm:text-2xl font-semibold text-amber-200">
                {remainingQuotas}
              </p>
            </div>
            <div className="col-span-2 lg:col-span-1 flex flex-col justify-end">
              <div className="flex items-center justify-between text-xs text-emerald-100 mb-2">
                <span>Preenchimento</span>
                <span className="font-mono tabular-nums">{progressPct}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-amber-300 rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Post-draw result banner if published */}
      {(activePool.resultNumbers || activePool.prizeSummary) && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900">Resultado do sorteio</h2>
            {activePool.resultNumbers && (
              <p className="mt-1 font-mono tabular-nums text-base font-semibold text-emerald-900">
                {activePool.resultNumbers}
              </p>
            )}
            {activePool.prizeSummary && (
              <p className="mt-1 text-sm text-slate-600">{activePool.prizeSummary}</p>
            )}
          </div>
        </section>
      )}

      {/* Main 2-column grid: Left Pix + Rules | Right Participation Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left column */}
        <div className="lg:col-span-6 space-y-6">
          {/* Admin Pix Card */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Pagamento via Pix
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Transfira o valor total das suas cotas para a chave oficial do administrador.
              </p>
            </div>

            {pixSettings?.pixKey ? (
              <div className="mt-5 pt-5 border-t border-slate-100 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500">Chave ({pixTypeLabel})</p>
                    <p className="mt-0.5 font-mono text-sm sm:text-base font-semibold text-slate-900 break-all">
                      {pixSettings.pixKey}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyPix()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-900 text-white text-sm font-medium hover:bg-emerald-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
                  >
                    {copiedPix ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    {copiedPix ? 'Copiada!' : 'Copiar Chave Pix'}
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-3 border-t border-slate-100">
                  <div>
                    <span className="text-slate-500">Recebedor</span>
                    <p className="text-slate-900 font-medium mt-0.5">
                      {pixSettings.receiverName}
                    </p>
                  </div>
                  {pixSettings.bankName && (
                    <div>
                      <span className="text-slate-500">Instituição</span>
                      <p className="text-slate-900 font-medium mt-0.5">
                        {pixSettings.bankName}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-5 pt-5 border-t border-slate-100 flex items-start gap-2.5 text-sm text-slate-600">
                <Info className="w-4.5 h-4.5 text-amber-700 shrink-0 mt-0.5" />
                <span>
                  O administrador ainda não cadastrou a chave Pix. Aguarde a publicação ou entre em contato pelo WhatsApp.
                </span>
              </div>
            )}
          </section>

          {/* Pool Rules */}
          <section className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Regras do bolão
            </h2>
            <p className="mt-3 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {activePool.rules ||
                'As regras detalhadas serão publicadas pelo administrador antes do encerramento das apostas.'}
            </p>
          </section>
        </div>

        {/* Right column: Participation & Direct Google Drive Upload */}
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Sua participação
            </h2>
            <ParticipationStatusText
              status={currentParticipation?.status || 'aguardando_envio'}
            />
          </div>

          {/* Rejection feedback */}
          {currentParticipation?.status === 'recusado' && (
            <div className="mt-4 p-4 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
              <AlertCircle className="w-4.5 h-4.5 text-rose-700 shrink-0 mt-0.5" />
              <div className="text-xs text-rose-900 leading-relaxed">
                <p className="font-semibold">Comprovante recusado pelo administrador</p>
                <p className="mt-0.5">
                  {currentParticipation.rejectionReason ||
                    'Envie novamente o arquivo do comprovante abaixo ou confira a permissão do link.'}
                </p>
              </div>
            </div>
          )}

          {/* Confirmed notice */}
          {isConfirmed && currentParticipation && (
            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-4 py-4 border-b border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">Cotas confirmadas</p>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-emerald-900">
                    {currentParticipation.quotas}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Valor pago</p>
                  <p className="mt-1 font-mono tabular-nums text-2xl font-semibold text-slate-900">
                    {formatCurrencyBRL(currentParticipation.totalAmount)}
                  </p>
                </div>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                Seu pagamento foi validado pelo administrador. Guarde esta tela e acompanhe o resultado do sorteio aqui mesmo ou pelo WhatsApp.
              </p>
              {currentParticipation.receiptUrl && (
                <a
                  href={currentParticipation.receiptUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-medium text-emerald-800 hover:text-emerald-950 transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  Abrir comprovante enviado
                </a>
              )}
            </div>
          )}

          {/* Active Participation Form */}
          {!isConfirmed && (
            <form onSubmit={handleSubmitParticipation} className="mt-5 space-y-5" noValidate>
              {/* Quota selector */}
              <div>
                <label className="block text-sm font-medium text-slate-800 mb-2">
                  Quantidade de cotas
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={!canSubmit || quotas <= 1}
                    onClick={() => setQuotas((q) => Math.max(1, q - 1))}
                    aria-label="Diminuir cotas"
                    className="w-11 h-11 rounded-xl border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={maxAllowedForUser}
                    disabled={!canSubmit}
                    value={quotas}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (Number.isNaN(val)) setQuotas(1);
                      else setQuotas(Math.max(1, Math.min(maxAllowedForUser, val)));
                    }}
                    className="w-24 min-h-[44px] text-center font-mono tabular-nums text-base font-semibold rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700 disabled:bg-slate-50"
                  />
                  <button
                    type="button"
                    disabled={!canSubmit || quotas >= maxAllowedForUser}
                    onClick={() => setQuotas((q) => Math.min(maxAllowedForUser, q + 1))}
                    aria-label="Aumentar cotas"
                    className="w-11 h-11 rounded-xl border border-slate-300 bg-white flex items-center justify-center text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                  </button>

                  <div className="ml-auto text-right">
                    <p className="text-xs text-slate-500">Valor total</p>
                    <p className="font-mono tabular-nums text-xl font-bold text-emerald-950">
                      {formatCurrencyBRL(estimatedTotal)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Segmented mode toggle: Upload vs Link */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-800">Comprovante Pix</span>
                  <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setUploadMode('arquivo')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        uploadMode === 'arquivo'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Enviar arquivo
                    </button>
                    <button
                      type="button"
                      onClick={() => setUploadMode('link')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        uploadMode === 'link'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Colar link
                    </button>
                  </div>
                </div>

                {uploadMode === 'arquivo' ? (
                  <div className="space-y-2.5">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Selecione a foto ou PDF do comprovante. Ele será salvo no Google Drive e compartilhado automaticamente apenas com{' '}
                      <strong className="font-semibold text-slate-800">{ADMIN_EMAIL}</strong>.
                    </p>

                    <input
                      ref={fileInputRef}
                      id="receipt-file"
                      type="file"
                      accept="image/*,application/pdf"
                      disabled={!canSubmit || submitting}
                      onChange={handleFileChange}
                      className="sr-only"
                    />

                    {!selectedFile ? (
                      <label
                        htmlFor="receipt-file"
                        className={`flex flex-col items-center justify-center gap-2 p-6 rounded-xl border border-dashed transition-colors text-center ${
                          canSubmit
                            ? 'border-emerald-700/40 bg-emerald-50/40 hover:bg-emerald-50 cursor-pointer'
                            : 'border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <Upload className="w-6 h-6 text-emerald-800" />
                        <div>
                          <p className="text-sm font-medium text-emerald-950">
                            Toque para escolher foto ou PDF
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            JPG, PNG, WEBP ou PDF (até 10 MB)
                          </p>
                        </div>
                      </label>
                    ) : (
                      <div className="flex items-center gap-3 p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/60">
                        <FileText className="w-5 h-5 text-emerald-800 shrink-0" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {selectedFile.name}
                          </p>
                          <p className="text-xs text-slate-600 font-mono tabular-nums">
                            {formatFileSize(selectedFile.size)} · Pronto para enviar
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          aria-label="Remover arquivo selecionado"
                          className="p-1.5 text-slate-500 hover:text-slate-800 cursor-pointer rounded-lg"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    )}

                    {fileError && <p className="text-xs text-rose-700">{fileError}</p>}

                    {currentParticipation?.receiptUrl && !selectedFile && (
                      <div className="flex items-center justify-between gap-2 text-xs pt-1">
                        <span className="text-slate-600">Comprovante já enviado anteriormente.</span>
                        <a
                          href={currentParticipation.receiptUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-emerald-800 hover:underline whitespace-nowrap"
                        >
                          Abrir atual
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Suba o comprovante no seu Google Drive, libere como{' '}
                      <strong className="font-semibold text-slate-800">
                        “Qualquer pessoa com o link pode ver”
                      </strong>{' '}
                      e cole o link aqui.
                    </p>
                    <input
                      id="receipt-url"
                      type="url"
                      maxLength={LIMITS.receiptUrlMax}
                      disabled={!canSubmit}
                      value={receiptUrl}
                      onChange={(e) => {
                        setReceiptUrl(e.target.value);
                        if (urlError) setUrlError('');
                      }}
                      placeholder="https://drive.google.com/file/d/..."
                      className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700 disabled:bg-slate-50"
                    />
                    {urlError && <p className="text-xs text-rose-700">{urlError}</p>}
                    {!urlError && normalizedPreview && (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span
                          className={
                            looksLikeDrive ? 'text-emerald-800 font-medium' : 'text-amber-700'
                          }
                        >
                          {looksLikeDrive
                            ? 'Link do Google Drive identificado.'
                            : 'Link externo — prefira links do Google Drive.'}
                        </span>
                        {isValidSafeHttpsUrl(normalizedPreview) && (
                          <a
                            href={normalizedPreview}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-800 hover:underline whitespace-nowrap shrink-0"
                          >
                            Testar link
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {canSubmit ? (
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-900 text-white text-sm font-semibold hover:bg-emerald-950 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  {uploadMode === 'arquivo' && selectedFile ? (
                    <Upload className="w-4 h-4" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  {submitting
                    ? uploadStage || 'Enviando...'
                    : uploadMode === 'arquivo' && selectedFile
                      ? 'Enviar comprovante e confirmar pedido'
                      : receiptUrl.trim()
                        ? 'Atualizar comprovante para análise'
                        : 'Salvar reserva de cotas'}
                </button>
              ) : (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
                  Este bolão não está mais aberto para novas inscrições ou alterações de comprovante.
                </p>
              )}
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
