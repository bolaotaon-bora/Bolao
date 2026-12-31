import { useState, type FormEvent } from 'react';
import { LogOut, Check } from 'lucide-react';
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

export function OnboardingView() {
  const { firebaseUser, profile, logout } = useAuth();
  const { showToast } = useToast();

  const [fullName, setFullName] = useState(profile?.fullName || firebaseUser?.displayName || '');
  const [cpf, setCpf] = useState(profile?.cpf || '');
  const [whatsapp, setWhatsapp] = useState(profile?.whatsapp || '');
  const [pixKeyType, setPixKeyType] = useState<PixKeyType | ''>(profile?.pixKeyType || '');
  const [pixKey, setPixKey] = useState(profile?.pixKey || '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;

    const nextErrors: Record<string, string> = {};
    if (fullName.trim().length < 3) {
      nextErrors.fullName = 'Informe seu nome completo (mínimo 3 caracteres).';
    }
    if (!isValidCPF(cpf)) {
      nextErrors.cpf = 'Informe um CPF válido no formato 000.000.000-00.';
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
        onboardingComplete: true,
      });
      showToast({
        type: 'success',
        title: 'Cadastro concluído',
        description: 'Agora você já pode participar do bolão ativo.',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao salvar cadastro',
        description: parseFriendlyError(err),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8faf9] flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <span className="font-display text-lg font-bold tracking-tight text-emerald-950 whitespace-nowrap shrink-0">
            Bolão Ta On
          </span>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sair
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10">
        <div className="w-full max-w-xl bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 lg:p-10">
          <p className="text-xs font-medium text-emerald-800 mb-1.5">
            Primeiro acesso · {firebaseUser?.email}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            Complete seu cadastro
          </h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Precisamos destes dados para identificar suas cotas, enviar alertas pelo WhatsApp e organizar eventuais rateios de prêmios.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-5" noValidate>
            <div>
              <label
                htmlFor="onb-name"
                className="block text-sm font-medium text-slate-800 mb-1.5"
              >
                Nome completo <span className="text-rose-700">*</span>
              </label>
              <input
                id="onb-name"
                type="text"
                maxLength={LIMITS.fullNameMax}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ex.: Maria Aparecida Silva"
                className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
              />
              {errors.fullName && (
                <p className="mt-1.5 text-xs text-rose-700">{errors.fullName}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="onb-cpf"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  CPF <span className="text-rose-700">*</span>
                </label>
                <input
                  id="onb-cpf"
                  type="text"
                  inputMode="numeric"
                  maxLength={14}
                  value={cpf}
                  onChange={(e) => setCpf(maskCPF(e.target.value))}
                  placeholder="000.000.000-00"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono tabular-nums text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
                {errors.cpf && (
                  <p className="mt-1.5 text-xs text-rose-700">{errors.cpf}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="onb-whatsapp"
                  className="block text-sm font-medium text-slate-800 mb-1.5"
                >
                  WhatsApp (DDD + número) <span className="text-rose-700">*</span>
                </label>
                <input
                  id="onb-whatsapp"
                  type="tel"
                  inputMode="tel"
                  maxLength={15}
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(maskWhatsApp(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white font-mono tabular-nums text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                />
                {errors.whatsapp && (
                  <p className="mt-1.5 text-xs text-rose-700">{errors.whatsapp}</p>
                )}
              </div>
            </div>

            <div className="pt-5 border-t border-slate-200 space-y-4">
              <div>
                <p className="text-sm font-medium text-slate-800">
                  Sua Chave Pix <span className="font-normal text-slate-500">(opcional agora)</span>
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Usada somente para enviar prêmios ou reembolsos futuros. Você pode alterar depois em Meu Perfil.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="onb-pix-type"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Tipo de chave
                  </label>
                  <select
                    id="onb-pix-type"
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
                    htmlFor="onb-pix-key"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Chave Pix
                  </label>
                  <input
                    id="onb-pix-key"
                    type="text"
                    maxLength={LIMITS.pixKeyMax}
                    value={pixKey}
                    onChange={(e) => setPixKey(e.target.value)}
                    placeholder="CPF, telefone, e-mail ou chave aleatória"
                    className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-900 text-white text-sm font-semibold hover:bg-emerald-950 active:scale-[0.99] transition-all flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {saving ? 'Salvando cadastro...' : 'Concluir cadastro e acessar'}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
