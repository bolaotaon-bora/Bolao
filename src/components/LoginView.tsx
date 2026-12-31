import { ShieldCheck, FileCheck2, MessageCircle } from 'lucide-react';
import loginArt from '../assets/images/login_emerald_stilllife_1798746058546.jpg';
import { useAuth } from '../context/AuthContext';

export function LoginView() {
  const { loginWithGoogle, signingIn } = useAuth();

  return (
    <div className="min-h-screen bg-[#f8faf9] flex flex-col">
      <header className="w-full border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <span className="font-display text-lg font-bold tracking-tight text-emerald-950 whitespace-nowrap shrink-0">
            Bolão Ta On
          </span>
          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
            Acesso restrito via Google
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {/* Left editorial visual column */}
          <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[520px] bg-emerald-950 overflow-hidden">
            <img
              src={loginArt}
              alt="Caderno de controle financeiro em linho verde esmeralda sobre travertino"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/90 via-emerald-950/45 to-emerald-950/15" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 lg:p-10 text-white">
              <p className="text-xs font-medium text-amber-200 mb-2">
                Mega-Sena · Lotofácil · Quina
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold leading-tight text-white">
                Transparência total em cada cota do seu grupo.
              </h2>
              <p className="mt-3 text-sm text-emerald-50/90 leading-relaxed max-w-md">
                Acompanhe o bolão ativo, copie a chave Pix oficial, envie o link do comprovante no Google Drive e receba confirmações sem planilhas perdidas.
              </p>
            </div>
          </div>

          {/* Right sign-in column */}
          <div className="lg:col-span-6 p-7 sm:p-10 lg:p-12 flex flex-col justify-center">
            <div className="max-w-sm w-full mx-auto">
              <p className="text-xs font-medium text-emerald-800 mb-2">
                Bem-vindo ao grupo
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Entre para participar dos bolões
              </h1>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                O login é feito exclusivamente com sua conta Google para proteger seu cadastro, cotas, chave Pix e permitir o envio automático de comprovantes pelo Google Drive.
              </p>

              <button
                type="button"
                onClick={() => void loginWithGoogle()}
                disabled={signingIn}
                className="mt-8 w-full min-h-[48px] px-5 py-3 rounded-xl bg-white text-slate-800 border border-slate-300 text-sm font-semibold hover:bg-slate-50 active:scale-[0.99] transition-all flex items-center justify-center gap-3 shadow-xs disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                {signingIn ? 'Conectando ao Google...' : 'Continuar com Google'}
              </button>

              <div className="mt-8 pt-6 border-t border-slate-200 space-y-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-4.5 h-4.5 text-emerald-800 shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Seus dados pessoais (CPF, WhatsApp e Pix) ficam visíveis apenas para você e para o administrador do bolão.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <FileCheck2 className="w-4.5 h-4.5 text-emerald-800 shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Comprovantes enviados pelo seu próprio Google Drive, com acompanhamento de análise em tempo real.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <MessageCircle className="w-4.5 h-4.5 text-emerald-800 shrink-0 mt-0.5" />
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Avisos rápidos de fechamento e resultados diretamente pelo WhatsApp cadastrado.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
