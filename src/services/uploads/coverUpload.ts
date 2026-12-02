import type { ImagePickerAsset } from 'expo-image-picker';
import { File } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { Platform } from 'react-native';

import { apiRequest } from '@/services/api/client';

interface CoverUploadSignature {
  signature: string;
  timestamp: number;
  apiKey: string;
  cloudName: string;
  assetFolder: string;
  publicId: string;
  overwrite: boolean;
  allowedFormats: string[];
  maxFileSizeBytes: number;
  context: string;
  resourceType: 'image';
}

interface CloudinaryUploadResponse {
  secure_url?: unknown;
  error?: { message?: unknown };
}

interface SanitizedUploadError {
  name: string;
  message: string;
  cause?: SanitizedUploadError | string;
}

const MIME_TYPES: Record<string, { mimeType: string; format: string }> = {
  jpg: { mimeType: 'image/jpeg', format: 'jpg' },
  jpeg: { mimeType: 'image/jpeg', format: 'jpg' },
  png: { mimeType: 'image/png', format: 'png' },
  webp: { mimeType: 'image/webp', format: 'webp' },
};

function getImageType(asset: ImagePickerAsset): { mimeType: string; format: string } {
  const mimeType = asset.mimeType?.toLowerCase();
  if (mimeType) {
    const type = Object.values(MIME_TYPES).find((candidate) => candidate.mimeType === mimeType);
    if (type) return type;
    throw new Error('Choose a JPG, PNG, or WebP image for the cover.');
  }

  const uriPath = asset.uri.split(/[?#]/u)[0] ?? '';
  const extension = uriPath.match(/\.([a-z0-9]+)$/iu)?.[1]?.toLowerCase()
    ?? asset.fileName?.match(/\.([a-z0-9]+)$/iu)?.[1]?.toLowerCase()
    ?? '';
  const type = MIME_TYPES[extension];
  if (!type) throw new Error('Choose a JPG, PNG, or WebP image for the cover.');
  return type;
}

function uploadErrorMessage(payload: unknown): string | undefined {
  if (payload === null || typeof payload !== 'object' || !('error' in payload)) return undefined;
  const error = payload.error;
  if (error === null || typeof error !== 'object' || !('message' in error)) return undefined;
  return typeof error.message === 'string' ? error.message : undefined;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function sanitizeDiagnostic(value: string, secrets: string[]): string {
  let sanitized = value;
  for (const secret of secrets) {
    if (secret) sanitized = sanitized.split(secret).join('[redacted]');
  }
  return sanitized
    .replace(/\bBearer\s+\S+/giu, 'Bearer [redacted]')
    .replace(/(?:file|content):\/\/[^\s"'<>]+/giu, '[local-uri]')
    .replace(/https?:\/\/[^\s"'<>]+/giu, '[url]')
    .replace(/((?:api[_-]?key|signature|token|authorization)\s*[:=]\s*)[^\s,;]+/giu, '$1[redacted]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/gu, '[redacted]')
    .replace(/[A-Za-z0-9_-]{32,}/gu, '[redacted]')
    .slice(0, 240);
}

function ownDataProperty(value: object, key: string): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor && 'value' in descriptor ? descriptor.value : undefined;
}

function sanitizedErrorDetails(
  error: unknown,
  secrets: string[],
  depth = 0,
): SanitizedUploadError {
  if (error instanceof Error || (typeof error === 'object' && error !== null)) {
    const name = error instanceof Error ? error.name : ownDataProperty(error, 'name');
    const message = error instanceof Error ? error.message : ownDataProperty(error, 'message');
    const details: SanitizedUploadError = {
      name: sanitizeDiagnostic(typeof name === 'string' ? name : 'NonErrorRejection', secrets),
      message: sanitizeDiagnostic(typeof message === 'string' ? message : 'A non-Error value was thrown.', secrets),
    };
    const cause = ownDataProperty(error, 'cause');
    if (cause !== undefined) {
      if (typeof cause === 'object' && cause !== null && depth < 2) {
        details.cause = sanitizedErrorDetails(cause, secrets, depth + 1);
      } else if (typeof cause === 'string') {
        details.cause = sanitizeDiagnostic(cause, secrets);
      } else if (typeof cause !== 'object') {
        details.cause = sanitizeDiagnostic(String(cause), secrets);
      } else {
        details.cause = '[cause chain truncated]';
      }
    }
    return details;
  }

  return {
    name: 'NonErrorRejection',
    message: typeof error === 'string'
      ? sanitizeDiagnostic(error, secrets)
      : 'A non-Error value was thrown.',
  };
}

function formatSanitizedError(details: SanitizedUploadError): string {
  const lines = [`${details.name}: ${details.message}`];
  let cause = details.cause;
  while (cause !== undefined && lines.length < 3) {
    if (typeof cause === 'string') {
      lines.push(`Cause: ${cause}`);
      break;
    }
    lines.push(`Cause: ${cause.name}: ${cause.message}`);
    cause = cause.cause;
  }
  return lines.join('\n').slice(0, 800);
}

export class CoverUploadError extends Error {
  readonly diagnosticDetails: string;

  constructor(details: SanitizedUploadError) {
    super('Could not reach cover storage. Check your connection and try again.');
    this.name = 'CoverUploadError';
    this.diagnosticDetails = formatSanitizedError(details);
  }
}

export async function uploadBookCover(asset: ImagePickerAsset): Promise<string> {
  if (asset.type && asset.type !== 'image') {
    throw new Error('Choose an image file for the cover.');
  }

  const imageType = getImageType(asset);
  if (typeof asset.fileSize !== 'number' || !Number.isFinite(asset.fileSize) || asset.fileSize <= 0) {
    throw new Error('The image size could not be verified. Please select the image again.');
  }

  const signature = await apiRequest<CoverUploadSignature>('/uploads/covers/signature', {
    method: 'POST',
    authenticated: true,
  });

  if (asset.fileSize > signature.maxFileSizeBytes) {
    throw new Error('Cover images must be 5 MiB or smaller.');
  }
  if (!signature.allowedFormats.includes(imageType.format)) {
    throw new Error('Choose a JPG, PNG, or WebP image for the cover.');
  }

  const form = new FormData();
  const fileName = `cover.${imageType.format}`;
  if (Platform.OS === 'web') {
    let imageBlob: Blob;
    try {
      const localResponse = await expoFetch(asset.uri);
      imageBlob = await localResponse.blob();
    } catch {
      throw new Error('The selected cover could not be read. Please choose it again.');
    }
    if (imageBlob.size > signature.maxFileSizeBytes) {
      throw new Error('Cover images must be 5 MiB or smaller.');
    }
    form.append('file', imageBlob, fileName);
  } else {
    form.append('file', new File(asset.uri), fileName);
  }
  form.append('api_key', signature.apiKey);
  form.append('timestamp', String(signature.timestamp));
  form.append('signature', signature.signature);
  form.append('asset_folder', signature.assetFolder);
  form.append('public_id', signature.publicId);
  form.append('context', signature.context);
  form.append('overwrite', String(signature.overwrite));
  form.append('allowed_formats', signature.allowedFormats.join(','));

  let response: Response;
  try {
    response = await expoFetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/${signature.resourceType}/upload`,
      { method: 'POST', body: form },
    );
  } catch (error) {
    const details = sanitizedErrorDetails(error, [signature.apiKey, signature.signature]);
    console.warn('[cover-upload]', {
      hostname: 'api.cloudinary.com',
      stage: 'multipart-fetch',
      error: details,
    });
    throw new CoverUploadError(details);
  }

  let payload: CloudinaryUploadResponse;
  try {
    payload = await response.json() as CloudinaryUploadResponse;
  } catch {
    throw new Error('Cover storage returned an invalid response. Please try again.');
  }

  if (!response.ok) {
    throw new Error(uploadErrorMessage(payload) ?? 'Cover upload failed. Please try again.');
  }

  if (typeof payload.secure_url !== 'string') {
    throw new Error('Cover storage did not return a secure image URL. Please try again.');
  }
  let secureUrl: URL;
  try {
    secureUrl = new URL(payload.secure_url);
  } catch {
    throw new Error('Cover storage returned an invalid image URL. Please try again.');
  }
  const allowedExtensions = signature.allowedFormats.map(escapeRegExp).join('|');
  // Dynamic Folder Mode's asset_folder is separate from the public delivery path.
  const signedAssetPath = new RegExp(
    `^/${escapeRegExp(signature.cloudName)}/${signature.resourceType}/upload/(?:v\\d+/)?${escapeRegExp(signature.publicId)}\\.(?:${allowedExtensions})$`,
    'iu',
  );
  if (
    secureUrl.protocol !== 'https:' ||
    secureUrl.hostname !== 'res.cloudinary.com' ||
    secureUrl.search ||
    secureUrl.hash ||
    !signedAssetPath.test(secureUrl.pathname)
  ) {
    throw new Error('Cover storage returned an invalid secure image URL. Please try again.');
  }

  return secureUrl.toString();
}
