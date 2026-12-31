import { useEffect, useState, type FormEvent } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { LIMITS, PIX_KEY_TYPES, type PixKeyType } from '../lib/constants';
import { parseFriendlyError } from '../lib/firebase';
import { updateUserProfile } from '../lib/firestoreService';
import {
  isValidCPF,
  isValidWhatsApp,
  maskCPF,
  maskWhatsApp,
} from '../lib/formatters';

export function ProfileView() {
  const { firebaseUser, profile } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(profile?.fullName || '');
  const [cpf, setCpf] = useState(profile?.cpf || '');
  const [whatsapp, setWhatsapp] = useState(profile?.whatsapp || '');
  const [pixKeyType, setPixKeyType] = useState<PixKeyType | ''>(profile?.pixKeyType || '');
  const [pixKey, setPixKey] = useState(profile?.pixKey || '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;
    setFullName(profile.fullName);
    setCpf(profile.cpf);
    setWhatsapp(profile.whatsapp);
    setPixKeyType(profile.pixKeyType);
    setPixKey(profile.pixKey);
  }, [profile]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;

    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 3) {
      nextErrors.fullName = 'Informe seu nome completo.';
    }
    if (!isValidCPF(cpf)) {
      nextErrors.cpf = 'Informe um CPF válido.';
    }
    if (!isValidWhatsApp(whatsapp)) {
      nextErrors.whatsapp = 'Informe um WhatsApp válido com DDD.';
    }
    if (pixKey.trim() && !pixKeyType) {
      nextErrors.pixKeyType = 'Selecione o tipo da chave Pix.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await updateUserProfile(firebaseUser.uid, {
        fullName: fullName.trim(),
        cpf: maskCPF(cpf),
        whatsapp: maskWhatsApp(whatsapp),
        pixKey: pixKey.trim(),
        pixKeyType: pixKey.trim() ? pixKeyType : '',
      });
      showToast({
        type: 'success',
        title: 'Perfil atualizado',
        description: 'Seus dados e chave Pix foram salvos.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar perfil',
        description: parseFriendlyError(err),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Meu perfil
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Mantenha seu WhatsApp e sua chave Pix atualizados para alertas e eventuais rateios de prêmios.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5"
        noValidate
      >
        <div className="flex items-center gap-4 pb-5 border-b border-slate-100">
          {profile?.photoURL ? (
            <img
              src={profile.photoURL}
              alt={profile.fullName}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-emerald-900 text-white font-display font-semibold flex items-center justify-center shrink-0">
              {(profile?.fullName || 'U').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {profile?.fullName}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {firebaseUser?.email} · {profile?.role === 'admin' || firebaseUser?.email?.toLowerCase() === 'bolaotaon@gmail.com' ? 'Administrador' : 'Participante'}
            </p>
          </div>
        </div>

        <div>
          <label
            htmlFor="prof-name"
            className="block text-sm font-medium text-slate-800 mb-1.5"
          >
            Nome completo
          </label>
          <input
            id="prof-name"
            type="text"
            maxLength={LIMITS.fullNameMax}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
          />
          {errors.fullName && (
            <p className="mt-1 text-xs text-rose-700">{errors.fullName}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="prof-cpf"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              CPF
            </label>
            <input
              id="prof-cpf"
              type="text"
              inputMode="numeric"
              maxLength={14}
              value={cpf}
              onChange={(e) => setCpf(maskCPF(e.target.value))}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
            {errors.cpf && (
              <p className="mt-1 text-xs text-rose-700">{errors.cpf}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="prof-wa"
              className="block text-sm font-medium text-slate-800 mb-1.5"
            >
              WhatsApp
            </label>
            <input
              id="prof-wa"
              type="tel"
              inputMode="tel"
              maxLength={15}
              value={whatsapp}
              onChange={(e) => setWhatsapp(maskWhatsApp(e.target.value))}
              className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono tabular-nums text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
            />
            {errors.whatsapp && (
              <p className="mt-1 text-xs text-rose-700">{errors.whatsapp}</p>
            )}
          </div>
        </div>

        <div className="pt-5 border-t border-slate-100 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Chave Pix para recebimento de prêmios
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Visível apenas para você e para o administrador do bolão.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="prof-pix-type"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Tipo de chave
              </label>
              <select
                id="prof-pix-type"
                value={pixKeyType}
                onChange={(e) => setPixKeyType(e.target.value as PixKeyType | '')}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              >
                <option value="">Selecionar</option>
                {PIX_KEY_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              {errors.pixKeyType && (
                <p className="mt-1 text-xs text-rose-700">{errors.pixKeyType}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="prof-pix-key"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Chave Pix
              </label>
              <input
                id="prof-pix-key"
                type="text"
                maxLength={LIMITS.pixKeyMax}
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                placeholder="Informe sua chave Pix"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
            </div>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-900 text-white text-sm font-semibold hover:bg-emerald-950 transition-colors disabled:opacity-60 cursor-pointer min-h-[48px]"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Salvando...' : 'Salvar alterações'}
          </button>
        </div>
      </form>
    </div>
  );
}
