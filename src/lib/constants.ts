export const ADMIN_EMAIL = 'bolaotaon@gmail.com';

export const LOTTERY_MODALITIES = [
  'Mega-Sena',
  'Lotofácil',
  'Quina',
  'Lotomania',
  'Dupla Sena',
  'Timemania',
  'Outros',
] as const;

export type LotteryModality = (typeof LOTTERY_MODALITIES)[number];

export const PIX_KEY_TYPES = [
  { value: 'cpf', label: 'CPF' },
  { value: 'cnpj', label: 'CNPJ' },
  { value: 'email', label: 'E-mail' },
  { value: 'telefone', label: 'Telefone / Celular' },
  { value: 'aleatoria', label: 'Chave aleatória' },
] as const;

export type PixKeyType = (typeof PIX_KEY_TYPES)[number]['value'];

export const POOL_STATUS_LABELS: Record<'aberto' | 'fechado' | 'encerrado', string> = {
  aberto: 'Aberto para apostas',
  fechado: 'Fechado (aguardando sorteio)',
  encerrado: 'Encerrado',
};

export const PARTICIPATION_STATUS_LABELS: Record<
  'aguardando_envio' | 'em_analise' | 'confirmado' | 'recusado',
  string
> = {
  aguardando_envio: 'Aguardando Envio',
  em_analise: 'Em Análise',
  confirmado: 'Confirmado',
  recusado: 'Recusado',
};

export const DEFAULT_WHATSAPP_TEMPLATE =
  'Olá, {nome}! Passando para avisar sobre o bolão "{bolao}" ({modalidade}). {mensagem}';

// Limits synchronized verbatim with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  fullNameMax: 120,
  cpfMax: 18,
  whatsappMax: 20,
  pixKeyMax: 140,
  receiverNameMax: 120,
  bankNameMax: 80,
  whatsappTemplateMax: 1000,
  poolTitleMax: 120,
  contestNumberMax: 30,
  poolRulesMax: 3000,
  resultNumbersMax: 120,
  prizeSummaryMax: 500,
  receiptUrlMax: 500,
  rejectionReasonMax: 400,
  maxQuotasPerPool: 5000,
  maxQuotasPerParticipation: 500,
} as const;

export const PATTERNS = {
  cpfFormatted: /^\d{3}\.\d{3}\.\d{3}-\d{2}$/,
  whatsappFormatted: /^\(\d{2}\) \d{4,5}-\d{4}$/,
  drawDate: /^\d{4}-\d{2}-\d{2}$/,
  drawTime: /^(\d{2}:\d{2})$/,
  httpsUrl: /^https:\/\/[^\s]+$/,
} as const;
