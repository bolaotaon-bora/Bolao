import type { Timestamp } from 'firebase/firestore';
import type { LotteryModality, PixKeyType } from '../lib/constants';

export type UserRole = 'user' | 'admin';
export type PoolStatus = 'aberto' | 'fechado' | 'encerrado';
export type ParticipationStatus =
  | 'aguardando_envio'
  | 'em_analise'
  | 'confirmado'
  | 'recusado';

export interface UserProfile {
  uid: string;
  email: string;
  role: UserRole;
  fullName: string;
  cpf: string;
  whatsapp: string;
  pixKey: string;
  pixKeyType: PixKeyType | '';
  photoURL: string;
  onboardingComplete: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface PixSettings {
  pixKey: string;
  pixKeyType: PixKeyType;
  receiverName: string;
  bankName: string;
  whatsappTemplate: string;
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export interface Pool {
  id: string;
  modality: LotteryModality;
  title: string;
  contestNumber: string;
  drawDate: string; // YYYY-MM-DD
  drawTime: string; // HH:MM or ''
  quotaPrice: number;
  maxQuotas: number;
  confirmedQuotas: number;
  rules: string;
  status: PoolStatus;
  isFeatured: boolean;
  isPublic: boolean;
  resultNumbers: string;
  prizeSummary: string;
  createdBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Participation {
  id: string;
  poolId: string;
  poolTitle: string;
  poolModality: string;
  poolDrawDate: string;
  userId: string;
  userName: string;
  userCpf: string;
  userWhatsapp: string;
  userPixKey: string;
  userPixKeyType: string;
  quotas: number;
  unitPrice: number;
  totalAmount: number;
  receiptUrl: string;
  status: ParticipationStatus;
  rejectionReason: string;
  reviewedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type AppRoute = 'inicio' | 'historico' | 'perfil' | 'admin';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
