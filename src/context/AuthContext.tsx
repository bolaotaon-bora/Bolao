import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, parseFriendlyError, testConnection } from '../lib/firebase';
import {
  ensureUserProfileDoc,
  isAdminEmail,
  subscribeUserProfile,
} from '../lib/firestoreService';
import type { UserProfile } from '../types';
import { useToast } from './ToastContext';

// Access token kept strictly in memory (never localStorage or sessionStorage)
let cachedDriveToken: string | null = null;

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  profileLoading: boolean;
  signingIn: boolean;
  driveAccessToken: string | null;
  isAdmin: boolean;
  needsOnboarding: boolean;
  loginWithGoogle: () => Promise<string | null>;
  connectGoogleDrive: () => Promise<string | null>;
  clearDriveToken: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { showToast } = useToast();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [driveAccessToken, setDriveAccessToken] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        void testConnection();
      } else {
        cachedDriveToken = null;
        setDriveAccessToken(null);
        setProfile(null);
        setProfileLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const uid = firebaseUser?.uid;
  const email = firebaseUser?.email;
  const displayName = firebaseUser?.displayName ?? null;
  const photoURL = firebaseUser?.photoURL ?? null;

  useEffect(() => {
    if (!authReady || !uid || !email) {
      return;
    }

    let active = true;
    let unsubscribeProfile: (() => void) | undefined;
    setProfileLoading(true);

    ensureUserProfileDoc({ uid, email, displayName, photoURL })
      .then((initialProfile) => {
        if (!active) return;
        setProfile(initialProfile);
        setProfileLoading(false);

        unsubscribeProfile = subscribeUserProfile(
          uid,
          (liveProfile) => {
            if (active && liveProfile) {
              setProfile(liveProfile);
            }
          },
          (err) => {
            if (active) {
              showToast({
                type: 'error',
                title: 'Erro ao sincronizar perfil',
                description: parseFriendlyError(err),
              });
            }
          }
        );
      })
      .catch((err) => {
        if (!active) return;
        setProfileLoading(false);
        showToast({
          type: 'error',
          title: 'Não foi possível carregar seu perfil',
          description: parseFriendlyError(err),
        });
      });

    return () => {
      active = false;
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, [authReady, uid, email, displayName, photoURL, showToast]);

  const clearDriveToken = useCallback(() => {
    cachedDriveToken = null;
    setDriveAccessToken(null);
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<string | null> => {
    setSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken ?? null;
      if (token) {
        cachedDriveToken = token;
        setDriveAccessToken(token);
      }
      showToast({
        type: 'success',
        title: 'Acesso realizado com sucesso',
      });
      return token;
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Falha ao entrar com Google',
        description: parseFriendlyError(err),
      });
      return null;
    } finally {
      setSigningIn(false);
    }
  }, [showToast]);

  const connectGoogleDrive = useCallback(async (): Promise<string | null> => {
    if (cachedDriveToken) return cachedDriveToken;
    setSigningIn(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken ?? null;
      if (!token) {
        showToast({
          type: 'error',
          title: 'Permissão do Google Drive não retornada',
          description: 'Tente novamente autorizando o acesso ao Google Drive na janela do Google.',
        });
        return null;
      }
      cachedDriveToken = token;
      setDriveAccessToken(token);
      return token;
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Não foi possível conectar o Google Drive',
        description: parseFriendlyError(err),
      });
      return null;
    } finally {
      setSigningIn(false);
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
      cachedDriveToken = null;
      setDriveAccessToken(null);
      setProfile(null);
      showToast({
        type: 'info',
        title: 'Você saiu da sua conta',
      });
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Erro ao sair',
        description: parseFriendlyError(err),
      });
    }
  }, [showToast]);

  const isAdmin = Boolean(firebaseUser?.emailVerified && isAdminEmail(firebaseUser.email));
  const needsOnboarding = Boolean(
    firebaseUser && profile && !profileLoading && !profile.onboardingComplete
  );

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        profileLoading,
        signingIn,
        driveAccessToken,
        isAdmin,
        needsOnboarding,
        loginWithGoogle,
        connectGoogleDrive,
        clearDriveToken,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
