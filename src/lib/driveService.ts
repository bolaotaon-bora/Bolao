import { ADMIN_EMAIL } from './constants';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const MAX_RECEIPT_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ACCEPTED_RECEIPT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
] as const;

export interface UploadedDriveReceipt {
  fileId: string;
  fileName: string;
  webViewLink: string;
  sharedWithAdmin: boolean;
}

export class DriveAuthError extends Error {
  constructor(message = 'Sessão do Google Drive expirada. Reconecte sua conta Google.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export function extractDriveFileId(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (
      !parsed.hostname.includes('drive.google.com') &&
      !parsed.hostname.includes('docs.google.com')
    ) {
      return null;
    }

    const fileMatch = parsed.pathname.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
    if (fileMatch) return fileMatch[1];

    const idParam = parsed.searchParams.get('id');
    if (idParam && /^[a-zA-Z0-9_-]{10,}$/.test(idParam)) return idParam;

    return null;
  } catch {
    return null;
  }
}

export function getDrivePreviewUrl(url: string): string | null {
  const fileId = extractDriveFileId(url);
  if (!fileId) return null;
  return `https://drive.google.com/file/d/${fileId}/preview`;
}

function sanitizeFileSegment(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
}

function getExtension(file: File): string {
  const match = file.name.match(/\.([a-zA-Z0-9]{2,5})$/);
  if (match) return match[1].toLowerCase();
  if (file.type === 'application/pdf') return 'pdf';
  if (file.type === 'image/png') return 'png';
  if (file.type === 'image/webp') return 'webp';
  return 'jpg';
}

export function validateReceiptFile(file: File): string | null {
  if (file.size === 0) return 'O arquivo selecionado está vazio.';
  if (file.size > MAX_RECEIPT_FILE_BYTES) {
    return 'O arquivo excede o limite de 10 MB. Envie uma imagem mais leve ou PDF.';
  }
  const typeOk =
    ACCEPTED_RECEIPT_MIME_TYPES.includes(
      file.type as (typeof ACCEPTED_RECEIPT_MIME_TYPES)[number]
    ) || file.type.startsWith('image/');
  if (!typeOk) {
    return 'Formato não suportado. Envie uma imagem (JPG, PNG, WEBP) ou PDF.';
  }
  return null;
}

async function parseDriveError(res: Response): Promise<string> {
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  try {
    const json = (await res.json()) as { error?: { message?: string } };
    return json.error?.message || `Erro no Google Drive (${res.status}).`;
  } catch {
    return `Erro no Google Drive (${res.status}).`;
  }
}

export async function uploadReceiptToDrive(
  accessToken: string,
  params: {
    file: File;
    poolModality: string;
    poolTitle: string;
    userName: string;
    quotas: number;
  }
): Promise<UploadedDriveReceipt> {
  const today = new Date().toISOString().slice(0, 10);
  const ext = getExtension(params.file);
  const fileName = [
    'Comprovante',
    sanitizeFileSegment(params.poolModality),
    sanitizeFileSegment(params.poolTitle),
    sanitizeFileSegment(params.userName),
    `${params.quotas}c`,
    today,
  ]
    .filter(Boolean)
    .join('_') + `.${ext}`;

  const metadata = {
    name: fileName,
    mimeType: params.file.type || 'application/octet-stream',
    description: `Comprovante Bolão Ta On — ${params.poolTitle} (${params.userName}, ${params.quotas} cotas)`,
  };

  const formData = new FormData();
  formData.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  formData.append('file', params.file);

  const uploadRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink,mimeType',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: formData,
    }
  );

  if (!uploadRes.ok) {
    const msg = await parseDriveError(uploadRes);
    throw new Error(msg);
  }

  const uploaded = (await uploadRes.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };

  // Share strictly with Admin email (bolaotaon@gmail.com) as reader — keeps receipt private!
  let sharedWithAdmin = false;
  const shareRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(uploaded.id)}/permissions?sendNotificationEmail=false`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'reader',
        type: 'user',
        emailAddress: ADMIN_EMAIL,
      }),
    }
  );

  if (shareRes.status === 401) {
    throw new DriveAuthError();
  }
  sharedWithAdmin = shareRes.ok;

  const webViewLink =
    uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;

  return {
    fileId: uploaded.id,
    fileName: uploaded.name || fileName,
    webViewLink,
    sharedWithAdmin,
  };
}

async function findOrCreateFolder(
  accessToken: string,
  folderName: string,
  parentId?: string
): Promise<{ id: string; webViewLink: string }> {
  const escapedName = folderName.replace(/'/g, "\\'");
  const queryParts = [
    "mimeType = 'application/vnd.google-apps.folder'",
    `name = '${escapedName}'`,
    'trashed = false',
  ];
  if (parentId) {
    queryParts.push(`'${parentId}' in parents`);
  }

  const listUrl =
    'https://www.googleapis.com/drive/v3/files?' +
    new URLSearchParams({
      q: queryParts.join(' and '),
      fields: 'files(id,name,webViewLink)',
      pageSize: '5',
    }).toString();

  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!listRes.ok) {
    throw new Error(await parseDriveError(listRes));
  }

  const listJson = (await listRes.json()) as {
    files?: { id: string; name: string; webViewLink?: string }[];
  };
  const existing = listJson.files?.[0];
  if (existing) {
    return {
      id: existing.id,
      webViewLink: existing.webViewLink || `https://drive.google.com/drive/folders/${existing.id}`,
    };
  }

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
        ...(parentId ? { parents: [parentId] } : {}),
      }),
    }
  );

  if (!createRes.ok) {
    throw new Error(await parseDriveError(createRes));
  }

  const created = (await createRes.json()) as { id: string; webViewLink?: string };
  return {
    id: created.id,
    webViewLink: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
  };
}

export async function ensureAdminPoolFolder(
  accessToken: string,
  poolTitle?: string
): Promise<{ id: string; webViewLink: string }> {
  const rootFolder = await findOrCreateFolder(accessToken, 'Bolão Ta On — Comprovantes');
  if (!poolTitle) return rootFolder;
  const cleanTitle = poolTitle.trim().slice(0, 80);
  if (!cleanTitle) return rootFolder;
  return findOrCreateFolder(accessToken, cleanTitle, rootFolder.id);
}

export async function saveCopyToAdminFolder(
  accessToken: string,
  params: {
    receiptUrl: string;
    poolTitle: string;
    userName: string;
    quotas: number;
  }
): Promise<{ id: string; webViewLink: string; folderUrl: string }> {
  const fileId = extractDriveFileId(params.receiptUrl);
  if (!fileId) {
    throw new Error('Este link não é de um arquivo direto do Google Drive.');
  }

  const folder = await ensureAdminPoolFolder(accessToken, params.poolTitle);
  const copyName = `Comprovante_${sanitizeFileSegment(params.userName)}_${params.quotas}c`;

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/copy?fields=id,name,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: copyName,
        parents: [folder.id],
      }),
    }
  );

  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    throw new Error(
      'O Google Drive não permitiu copiar diretamente para sua pasta por restrição de permissão. Use "Abrir no Drive" para salvar manualmente se desejar.'
    );
  }

  const copied = (await res.json()) as { id: string; webViewLink?: string };
  return {
    id: copied.id,
    webViewLink: copied.webViewLink || `https://drive.google.com/file/d/${copied.id}/view`,
    folderUrl: folder.webViewLink,
  };
}
