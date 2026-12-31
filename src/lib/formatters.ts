import { LIMITS, PATTERNS } from './constants';

export function formatCurrencyBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDrawDateBR(dateStr: string): string {
  if (!dateStr || !PATTERNS.drawDate.test(dateStr)) return dateStr || '—';
  const [year, month, day] = dateStr.split('-');
  return `${day}/${month}/${year}`;
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

export function maskCPF(value: string): string {
  const d = digitsOnly(value).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function isValidCPF(cpf: string): boolean {
  const d = digitsOnly(cpf);
  if (d.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(d)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(d[i]) * (10 - i);
  }
  let remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  if (remainder !== Number(d[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(d[i]) * (11 - i);
  }
  remainder = (sum * 10) % 11;
  if (remainder === 10) remainder = 0;
  return remainder === Number(d[10]);
}

export function maskWhatsApp(value: string): string {
  const d = digitsOnly(value).slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

export function isValidWhatsApp(value: string): boolean {
  const d = digitsOnly(value);
  return d.length === 10 || d.length === 11;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const raw = digitsOnly(phone);
  const fullNumber = raw.startsWith('55') && raw.length >= 12 ? raw : `55${raw}`;
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${fullNumber}?text=${encoded}`;
}

export function normalizeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://')) {
    return `https://${trimmed.slice(7)}`;
  }
  return trimmed.slice(0, LIMITS.receiptUrlMax);
}

export function isGoogleDriveUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'drive.google.com' ||
        parsed.hostname.endsWith('.drive.google.com') ||
        parsed.hostname === 'docs.google.com')
    );
  } catch {
    return false;
  }
}

export function isValidSafeHttpsUrl(url: string): boolean {
  if (!url || url.length < 12 || url.length > LIMITS.receiptUrlMax) return false;
  if (!PATTERNS.httpsUrl.test(url)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function truncateText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function interpolateWhatsAppMessage(
  template: string,
  vars: {
    nome?: string;
    bolao?: string;
    modalidade?: string;
    cotas?: string | number;
    total?: string;
    mensagem?: string;
  }
): string {
  return template
    .replaceAll('{nome}', vars.nome || 'participante')
    .replaceAll('{bolao}', vars.bolao || 'Bolão do Momento')
    .replaceAll('{modalidade}', vars.modalidade || '')
    .replaceAll('{cotas}', String(vars.cotas ?? ''))
    .replaceAll('{total}', vars.total || '')
    .replaceAll('{mensagem}', vars.mensagem || '')
    .trim();
}
