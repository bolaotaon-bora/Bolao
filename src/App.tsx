/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryView } from './components/HistoryView';
import { HomeView } from './components/HomeView';
import { LoginView } from './components/LoginView';
import { OnboardingView } from './components/OnboardingView';
import { ProfileView } from './components/ProfileView';
import { AdminView } from './components/admin/AdminView';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { useHashRoute } from './hooks/useHashRoute';
import { parseFriendlyError } from './lib/firebase';
import {
  subscribePixSettings,
  subscribePools,
  subscribeUserParticipations,
} from './lib/firestoreService';
import type { Participation, PixSettings, Pool } from './types';

function AuthenticatedApp() {
  const {
    firebaseUser,
    profile,
    authReady,
    profileLoading,
    isAdmin,
    needsOnboarding,
  } = useAuth();
  const { showToast } = useToast();
  const [route, navigate] = useHashRoute();

  const [pools, setPools] = useState<Pool[]>([]);
  const [poolsLoading, setPoolsLoading] = useState(true);
  const [pixSettings, setPixSettings] = useState<PixSettings | null>(null);
  const [participations, setParticipations] = useState<Participation[]>([]);
  const [participationsLoading, setParticipationsLoading] = useState(true);

  const uid = firebaseUser?.uid;

  useEffect(() => {
    if (!authReady || !uid) {
      setPools([]);
      setPixSettings(null);
      setParticipations([]);
      return;
    }

    setPoolsLoading(true);
    setParticipationsLoading(true);

    const unsubPools = subscribePools(
      (items) => {
        setPools(items);
        setPoolsLoading(false);
      },
      (err) => {
        setPoolsLoading(false);
        showToast({
          type: 'error',
          title: 'Erro ao carregar bolões',
          description: parseFriendlyError(err),
        });
      }
    );

    const unsubPix = subscribePixSettings(
      (settings) => setPixSettings(settings),
      (err) => {
        showToast({
          type: 'error',
          title: 'Erro ao carregar chave Pix',
          description: parseFriendlyError(err),
        });
      }
    );

    const unsubParticipations = subscribeUserParticipations(
      uid,
      (items) => {
        setParticipations(items);
        setParticipationsLoading(false);
      },
      (err) => {
        setParticipationsLoading(false);
        showToast({
          type: 'error',
          title: 'Erro ao carregar participações',
          description: parseFriendlyError(err),
        });
      }
    );

    return () => {
      unsubPools();
      unsubPix();
      unsubParticipations();
    };
  }, [authReady, uid, showToast]);

  // Redirect non-admins away from #/admin
  useEffect(() => {
    if (authReady && firebaseUser && route === 'admin' && !isAdmin) {
      navigate('inicio');
    }
  }, [authReady, firebaseUser, route, isAdmin, navigate]);

  if (!authReady || (firebaseUser && profileLoading && !profile)) {
    return (
      <div className="min-h-screen bg-[#f8faf9] flex flex-col items-center justify-center p-6">
        <p className="font-display text-lg font-semibold text-emerald-950">Bolão Ta On</p>
        <p className="mt-2 text-xs text-slate-500">Carregando sua conta...</p>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginView />;
  }

  if (needsOnboarding) {
    return <OnboardingView />;
  }

  return (
    <AppShell route={route} onNavigate={navigate}>
      {route === 'inicio' && (
        <HomeView
          pools={pools}
          poolsLoading={poolsLoading}
          pixSettings={pixSettings}
          participations={participations}
          onNavigate={navigate}
        />
      )}
      {route === 'historico' && (
        <HistoryView
          participations={participations}
          loading={participationsLoading}
          onGoHome={() => navigate('inicio')}
        />
      )}
      {route === 'perfil' && <ProfileView />}
      {route === 'admin' && <AdminView pools={pools} pixSettings={pixSettings} />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <AuthenticatedApp />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
