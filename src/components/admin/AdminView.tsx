import { useEffect, useState } from 'react';
import { Users, Settings2, MessageCircle, Rocket } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { parseFriendlyError } from '../../lib/firebase';
import { subscribePoolParticipations } from '../../lib/firestoreService';
import type { Participation, PixSettings, Pool } from '../../types';
import { AdminParticipantsSection } from './AdminParticipantsSection';
import { AdminPoolsSection } from './AdminPoolsSection';
import { AdminWhatsAppSection } from './AdminWhatsAppSection';

type AdminTab = 'participantes' | 'boloes' | 'whatsapp' | 'publicacao';

interface AdminViewProps {
  pools: Pool[];
  pixSettings: PixSettings | null;
}

export function AdminView({ pools, pixSettings }: AdminViewProps) {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>('participantes');
  const [selectedPoolId, setSelectedPoolId] = useState<string>('');
  const [poolParticipations, setPoolParticipations] = useState<Participation[]>([]);
  const [loadingParticipations, setLoadingParticipations] = useState(false);

  useEffect(() => {
    if (pools.length === 0) {
      setSelectedPoolId('');
      setPoolParticipations([]);
      return;
    }
    const stillExists = pools.some((p) => p.id === selectedPoolId);
    if (!stillExists) {
      const preferred = pools.find((p) => p.isFeatured) || pools[0];
      setSelectedPoolId(preferred.id);
    }
  }, [pools, selectedPoolId]);

  useEffect(() => {
    if (!isAdmin || !selectedPoolId) {
      setPoolParticipations([]);
      return;
    }
    setLoadingParticipations(true);
    const unsub = subscribePoolParticipations(
      selectedPoolId,
      (items) => {
        setPoolParticipations(items);
        setLoadingParticipations(false);
      },
      (err) => {
        setLoadingParticipations(false);
        showToast({
          type: 'error',
          title: 'Erro ao carregar participantes',
          description: parseFriendlyError(err),
        });
      }
    );
    return unsub;
  }, [isAdmin, selectedPoolId, showToast]);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center max-w-lg mx-auto">
        <h1 className="font-display text-xl font-semibold text-slate-900">
          Acesso restrito
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          O painel administrativo é exclusivo da conta <strong className="font-semibold">bolaotaon@gmail.com</strong>.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Painel Administrativo
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Gerencie bolões, chave Pix, conferência de comprovantes no Google Drive e alertas via WhatsApp.
        </p>
      </div>

      {/* Segmented Admin Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'participantes', label: 'Participantes', icon: Users },
            { id: 'boloes', label: 'Bolões & Pix', icon: Settings2 },
            { id: 'whatsapp', label: 'Alertas WhatsApp', icon: MessageCircle },
            { id: 'publicacao', label: 'GitHub Pages', icon: Rocket },
          ] as { id: AdminTab; label: string; icon: typeof Users }[]
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer min-h-[42px] ${
                active
                  ? 'bg-emerald-900 text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'participantes' && (
        <AdminParticipantsSection
          pools={pools}
          selectedPoolId={selectedPoolId}
          onSelectPoolId={setSelectedPoolId}
          participations={poolParticipations}
          loading={loadingParticipations}
        />
      )}

      {tab === 'boloes' && <AdminPoolsSection pools={pools} pixSettings={pixSettings} />}

      {tab === 'whatsapp' && (
        <AdminWhatsAppSection
          pools={pools}
          selectedPoolId={selectedPoolId}
          onSelectPoolId={setSelectedPoolId}
          participations={poolParticipations}
        />
      )}

      {tab === 'publicacao' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 max-w-3xl">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              Guia rápido: Firebase &amp; GitHub Pages
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              A navegação já usa HashRouter (<code className="font-mono text-xs">#/inicio</code>,{' '}
              <code className="font-mono text-xs">#/historico</code>,{' '}
              <code className="font-mono text-xs">#/perfil</code>,{' '}
              <code className="font-mono text-xs">#/admin</code>), compatível com hospedagem estática no GitHub Pages.
            </p>
          </div>

          <ol className="space-y-4 text-sm text-slate-700 list-decimal list-inside leading-relaxed">
            <li>
              <strong>Subir para o GitHub:</strong> crie um repositório no GitHub e envie os arquivos do projeto (ou conecte pela opção de sincronização com GitHub).
            </li>
            <li>
              <strong>Build estático com caminhos relativos:</strong> no <code className="font-mono text-xs">vite.config.ts</code>, mantenha <code className="font-mono text-xs">base: './'</code> e rode <code className="font-mono text-xs">npm run build</code> para gerar a pasta <code className="font-mono text-xs">dist/</code>.
            </li>
            <li>
              <strong>Ativar GitHub Pages:</strong> em <em>Settings &gt; Pages</em> do repositório, escolha publicar pela branch <code className="font-mono text-xs">gh-pages</code> ou via GitHub Actions apontando para <code className="font-mono text-xs">dist/</code>.
            </li>
            <li>
              <strong>Domínios autorizados no Firebase:</strong> acesse <em>Firebase Console &gt; Authentication &gt; Settings &gt; Authorized domains</em> e adicione <code className="font-mono text-xs">SEU_USUARIO.github.io</code> para o login Google funcionar em produção.
            </li>
            <li>
              <strong>Regras de segurança:</strong> revise o arquivo <code className="font-mono text-xs">firestore.rules</code> na raiz do projeto antes de divulgar o link amplamente.
            </li>
          </ol>
        </div>
      )}
    </div>
  );
}
