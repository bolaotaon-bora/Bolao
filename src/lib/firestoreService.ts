import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  DEFAULT_WHATSAPP_TEMPLATE,
  LIMITS,
  type LotteryModality,
  type PixKeyType,
} from './constants';
import { db, handleFirestoreError, OperationType } from './firebase';
import { isValidSafeHttpsUrl, normalizeHttpsUrl, truncateText } from './formatters';
import type {
  Participation,
  ParticipationStatus,
  PixSettings,
  Pool,
  PoolStatus,
  UserProfile,
} from '../types';

function safeHttpsPhoto(url?: string | null): string {
  const clean = (url || '').trim();
  if (clean.startsWith('https://') && clean.length <= 500 && !/\s/.test(clean)) {
    return clean;
  }
  return '';
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

// ------------------------------------------------------------------
// Users
// ------------------------------------------------------------------
export async function ensureUserProfileDoc(params: {
  uid: string;
  email: string;
  displayName: string | null;
  photoURL: string | null;
}): Promise<UserProfile> {
  const userRef = doc(db, 'users', params.uid);
  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const initialName = truncateText(
      params.displayName || params.email.split('@')[0] || 'Participante',
      LIMITS.fullNameMax
    );
    const payload = {
      uid: params.uid,
      email: params.email.slice(0, 160),
      role: 'user' as const,
      fullName: initialName.length >= 2 ? initialName : 'Participante',
      cpf: '',
      whatsapp: '',
      pixKey: '',
      pixKeyType: '' as const,
      photoURL: safeHttpsPhoto(params.photoURL),
      onboardingComplete: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, payload);
    const createdSnap = await getDoc(userRef);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }
}

export function subscribeUserProfile(
  uid: string,
  onData: (profile: UserProfile | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function updateUserProfile(
  uid: string,
  data: {
    fullName: string;
    cpf: string;
    whatsapp: string;
    pixKey: string;
    pixKeyType: PixKeyType | '';
    onboardingComplete?: boolean;
    photoURL?: string;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      fullName: truncateText(data.fullName, LIMITS.fullNameMax),
      cpf: truncateText(data.cpf, LIMITS.cpfMax),
      whatsapp: truncateText(data.whatsapp, LIMITS.whatsappMax),
      pixKey: truncateText(data.pixKey, LIMITS.pixKeyMax),
      pixKeyType: data.pixKeyType,
      updatedAt: serverTimestamp(),
    };
    if (typeof data.onboardingComplete === 'boolean') {
      payload.onboardingComplete = data.onboardingComplete;
    }
    if (typeof data.photoURL === 'string') {
      payload.photoURL = safeHttpsPhoto(data.photoURL);
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listAllUsers(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ------------------------------------------------------------------
// Settings (Admin Pix & WhatsApp Template)
// ------------------------------------------------------------------
export function subscribePixSettings(
  onData: (settings: PixSettings | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'settings/pix';
  return onSnapshot(
    doc(db, 'settings', 'pix'),
    (snap) => {
      onData(snap.exists() ? (snap.data() as PixSettings) : null);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export async function savePixSettings(
  adminUid: string,
  input: {
    pixKey: string;
    pixKeyType: PixKeyType;
    receiverName: string;
    bankName: string;
    whatsappTemplate: string;
  }
): Promise<void> {
  const path = 'settings/pix';
  const ref = doc(db, 'settings', 'pix');
  try {
    const snap = await getDoc(ref);
    const payload = {
      pixKey: truncateText(input.pixKey, LIMITS.pixKeyMax),
      pixKeyType: input.pixKeyType,
      receiverName: truncateText(input.receiverName, LIMITS.receiverNameMax),
      bankName: truncateText(input.bankName, LIMITS.bankNameMax),
      whatsappTemplate:
        truncateText(input.whatsappTemplate, LIMITS.whatsappTemplateMax) ||
        DEFAULT_WHATSAPP_TEMPLATE,
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ------------------------------------------------------------------
// Pools (Bolões)
// ------------------------------------------------------------------
export function subscribePools(
  onData: (pools: Pool[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'pools';
  const q = query(
    collection(db, path),
    where('isPublic', '==', true),
    orderBy('drawDate', 'desc'),
    limit(50)
  );
  let innerUnsub: Unsubscribe | null = null;
  let cancelled = false;

  const mainUnsub = onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Pool, 'id'>),
      }));
      onData(items);
    },
    (error) => {
      // Fallback without orderBy if composite index isn't ready yet
      if (error.message.includes('index') && !cancelled) {
        const fallbackQ = query(
          collection(db, path),
          where('isPublic', '==', true),
          limit(50)
        );
        innerUnsub = onSnapshot(
          fallbackQ,
          (snap) => {
            const items = snap.docs
              .map((d) => ({
                id: d.id,
                ...(d.data() as Omit<Pool, 'id'>),
              }))
              .sort((a, b) => b.drawDate.localeCompare(a.drawDate));
            onData(items);
          },
          (fallbackErr) => {
            if (onError) onError(fallbackErr);
            else handleFirestoreError(fallbackErr, OperationType.LIST, path);
          }
        );
        return;
      }
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );

  return () => {
    cancelled = true;
    mainUnsub();
    if (innerUnsub) innerUnsub();
  };
}

export interface PoolFormInput {
  modality: LotteryModality;
  title: string;
  contestNumber: string;
  drawDate: string;
  drawTime: string;
  quotaPrice: number;
  maxQuotas: number;
  rules: string;
  status: PoolStatus;
  isFeatured: boolean;
  resultNumbers: string;
  prizeSummary: string;
}

export async function createPool(adminUid: string, input: PoolFormInput): Promise<string> {
  const path = 'pools';
  const newRef = doc(collection(db, path));
  try {
    const payload = {
      modality: input.modality,
      title: truncateText(input.title, LIMITS.poolTitleMax),
      contestNumber: truncateText(input.contestNumber, LIMITS.contestNumberMax),
      drawDate: input.drawDate,
      drawTime: input.drawTime,
      quotaPrice: roundMoney(input.quotaPrice),
      maxQuotas: Math.max(1, Math.min(LIMITS.maxQuotasPerPool, Math.floor(input.maxQuotas))),
      confirmedQuotas: 0,
      rules: truncateText(input.rules, LIMITS.poolRulesMax),
      status: input.status,
      isFeatured: Boolean(input.isFeatured),
      isPublic: true,
      resultNumbers: truncateText(input.resultNumbers, LIMITS.resultNumbersMax),
      prizeSummary: truncateText(input.prizeSummary, LIMITS.prizeSummaryMax),
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(newRef, payload);
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${newRef.id}`);
  }
}

export async function updatePool(poolId: string, input: Partial<PoolFormInput>): Promise<void> {
  const path = `pools/${poolId}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (input.modality !== undefined) payload.modality = input.modality;
    if (input.title !== undefined) payload.title = truncateText(input.title, LIMITS.poolTitleMax);
    if (input.contestNumber !== undefined) {
      payload.contestNumber = truncateText(input.contestNumber, LIMITS.contestNumberMax);
    }
    if (input.drawDate !== undefined) payload.drawDate = input.drawDate;
    if (input.drawTime !== undefined) payload.drawTime = input.drawTime;
    if (input.quotaPrice !== undefined) payload.quotaPrice = roundMoney(input.quotaPrice);
    if (input.maxQuotas !== undefined) {
      payload.maxQuotas = Math.max(1, Math.min(LIMITS.maxQuotasPerPool, Math.floor(input.maxQuotas)));
    }
    if (input.rules !== undefined) payload.rules = truncateText(input.rules, LIMITS.poolRulesMax);
    if (input.status !== undefined) payload.status = input.status;
    if (input.isFeatured !== undefined) payload.isFeatured = Boolean(input.isFeatured);
    if (input.resultNumbers !== undefined) {
      payload.resultNumbers = truncateText(input.resultNumbers, LIMITS.resultNumbersMax);
    }
    if (input.prizeSummary !== undefined) {
      payload.prizeSummary = truncateText(input.prizeSummary, LIMITS.prizeSummaryMax);
    }
    await updateDoc(doc(db, 'pools', poolId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePool(poolId: string): Promise<void> {
  const path = `pools/${poolId}`;
  try {
    await deleteDoc(doc(db, 'pools', poolId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ------------------------------------------------------------------
// Participations
// ------------------------------------------------------------------
export function subscribeUserParticipations(
  userId: string,
  onData: (items: Participation[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'participations';
  const q = query(collection(db, path), where('userId', '==', userId), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Participation, 'id'>),
        }))
        .sort((a, b) => (b.poolDrawDate || '').localeCompare(a.poolDrawDate || ''));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribePoolParticipations(
  poolId: string,
  onData: (items: Participation[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = 'participations';
  const q = query(collection(db, path), where('poolId', '==', poolId), limit(300));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Participation, 'id'>),
        }))
        .sort((a, b) => a.userName.localeCompare(b.userName, 'pt-BR'));
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function upsertUserParticipation(params: {
  pool: Pool;
  profile: UserProfile;
  quotas: number;
  receiptUrl: string;
}): Promise<ParticipationStatus> {
  const participationId = `${params.pool.id}_${params.profile.uid}`;
  const path = `participations/${participationId}`;
  const ref = doc(db, 'participations', participationId);

  const cleanQuotas = Math.max(
    1,
    Math.min(LIMITS.maxQuotasPerParticipation, Math.floor(params.quotas))
  );
  const cleanUrl = normalizeHttpsUrl(params.receiptUrl);
  const hasValidUrl = isValidSafeHttpsUrl(cleanUrl);
  const nextStatus: ParticipationStatus = hasValidUrl ? 'em_analise' : 'aguardando_envio';
  const totalAmount = roundMoney(cleanQuotas * params.pool.quotaPrice);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload = {
        poolId: params.pool.id,
        poolTitle: truncateText(params.pool.title, LIMITS.poolTitleMax),
        poolModality: truncateText(params.pool.modality, 40),
        poolDrawDate: params.pool.drawDate.slice(0, 10),
        userId: params.profile.uid,
        userName: truncateText(params.profile.fullName, LIMITS.fullNameMax),
        userCpf: truncateText(params.profile.cpf, LIMITS.cpfMax),
        userWhatsapp: truncateText(params.profile.whatsapp, LIMITS.whatsappMax),
        userPixKey: truncateText(params.profile.pixKey, LIMITS.pixKeyMax),
        userPixKeyType: truncateText(params.profile.pixKeyType, 20),
        quotas: cleanQuotas,
        unitPrice: roundMoney(params.pool.quotaPrice),
        totalAmount,
        receiptUrl: cleanUrl,
        status: nextStatus,
        rejectionReason: '',
        reviewedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
    } else {
      const existing = snap.data() as Participation;
      const updateTotal = roundMoney(cleanQuotas * existing.unitPrice);
      await updateDoc(ref, {
        quotas: cleanQuotas,
        totalAmount: updateTotal,
        receiptUrl: cleanUrl,
        status: nextStatus,
        rejectionReason: '',
        userName: truncateText(params.profile.fullName, LIMITS.fullNameMax),
        userCpf: truncateText(params.profile.cpf, LIMITS.cpfMax),
        userWhatsapp: truncateText(params.profile.whatsapp, LIMITS.whatsappMax),
        userPixKey: truncateText(params.profile.pixKey, LIMITS.pixKeyMax),
        userPixKeyType: truncateText(params.profile.pixKeyType, 20),
        updatedAt: serverTimestamp(),
      });
    }
    return nextStatus;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function reviewParticipation(params: {
  participation: Participation;
  adminUid: string;
  nextStatus: ParticipationStatus;
  rejectionReason?: string;
}): Promise<void> {
  const partRef = doc(db, 'participations', params.participation.id);
  const poolRef = doc(db, 'pools', params.participation.poolId);
  const path = `participations/${params.participation.id}`;

  try {
    await runTransaction(db, async (tx) => {
      const partSnap = await tx.get(partRef);
      const poolSnap = await tx.get(poolRef);
      if (!partSnap.exists()) throw new Error('Participação não encontrada.');
      if (!poolSnap.exists()) throw new Error('Bolão não encontrado.');

      const currentPart = partSnap.data() as Participation;
      const currentPool = poolSnap.data() as Pool;

      const wasConfirmed = currentPart.status === 'confirmado';
      const willBeConfirmed = params.nextStatus === 'confirmado';
      let delta = 0;
      if (!wasConfirmed && willBeConfirmed) delta = currentPart.quotas;
      if (wasConfirmed && !willBeConfirmed) delta = -currentPart.quotas;

      const nextConfirmed = Math.max(
        0,
        Math.min(currentPool.maxQuotas, currentPool.confirmedQuotas + delta)
      );

      tx.update(partRef, {
        status: params.nextStatus,
        rejectionReason:
          params.nextStatus === 'recusado'
            ? truncateText(params.rejectionReason || '', LIMITS.rejectionReasonMax)
            : '',
        reviewedBy: params.adminUid,
        updatedAt: serverTimestamp(),
      });

      if (delta !== 0) {
        tx.update(poolRef, {
          confirmedQuotas: nextConfirmed,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteParticipation(participation: Participation): Promise<void> {
  const partRef = doc(db, 'participations', participation.id);
  const poolRef = doc(db, 'pools', participation.poolId);
  try {
    await runTransaction(db, async (tx) => {
      const partSnap = await tx.get(partRef);
      const poolSnap = await tx.get(poolRef);
      if (partSnap.exists() && poolSnap.exists()) {
        const currentPart = partSnap.data() as Participation;
        const currentPool = poolSnap.data() as Pool;
        if (currentPart.status === 'confirmado') {
          tx.update(poolRef, {
            confirmedQuotas: Math.max(0, currentPool.confirmedQuotas - currentPart.quotas),
            updatedAt: serverTimestamp(),
          });
        }
      }
      tx.delete(partRef);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `participations/${participation.id}`);
  }
}

export function isAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase());
}
