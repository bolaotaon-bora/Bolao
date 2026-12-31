import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { DRIVE_SCOPE } from './driveService';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope(DRIVE_SCOPE);
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Verifique sua configuração do Firebase (cliente offline).');
      return false;
    }
    return true;
  }
}

export function parseFriendlyError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    const msg = parsed.error || raw;
    if (msg.includes('Missing or insufficient permissions') || msg.includes('PERMISSION_DENIED')) {
      return 'Sem permissão para concluir esta operação. Verifique se sua conta Google está verificada.';
    }
    if (msg.includes('Quota exceeded')) {
      return 'Limite diário do banco de dados atingido. A cota é renovada à meia-noite (horário do Pacífico).';
    }
    return msg;
  } catch {
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'O login com Google foi cancelado antes de concluir.';
    }
    if (raw.includes('auth/popup-blocked')) {
      return 'O navegador bloqueou a janela de login. Permita pop-ups para este site e tente novamente.';
    }
    if (raw.includes('auth/unauthorized-domain')) {
      return `Este domínio (${window.location.hostname}) não está autorizado no Firebase. Adicione apenas "${window.location.hostname}" (sem https:// e sem barra) em Authentication > Settings > Authorized domains.`;
    }
    if (raw.includes('auth/operation-not-allowed')) {
      return 'O login com Google não está ativado no Firebase Authentication.';
    }
    if (raw.includes('auth/network-request-failed')) {
      return 'Falha de conexão com o Firebase. Verifique sua internet e tente novamente.';
    }
    if (raw.includes('Missing or insufficient permissions')) {
      return 'Sem permissão para concluir esta operação.';
    }
    return raw || 'Não foi possível concluir a operação.';
  }
}
