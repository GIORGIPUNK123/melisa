import { supabase } from '../../db/supabase';

export const AVATAR_BUCKET = 'avatars';
export const AVATAR_SIGNED_URL_TTL = 60 * 60;
export const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

const AVATAR_PATH_PREFIX = `${AVATAR_BUCKET}/`;
const AVATAR_FILE_NAME = 'avatar';
const AVATAR_UPDATED_EVENT = 'melisa:avatar-updated';
const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
};
const ALLOWED_MIME_TYPES = new Set(Object.values(MIME_BY_EXTENSION));

type CachedAvatarUrl = {
  url: string;
  expiresAt: number;
};

const signedUrlCache = new Map<string, CachedAvatarUrl>();
const missingAvatarCache = new Map<string, number>();
const MISSING_AVATAR_TTL = 10_000;

export const isAvatarStoragePath = (value?: string | null): boolean =>
  typeof value === 'string' &&
  value.trim().startsWith(AVATAR_PATH_PREFIX) &&
  value.trim().slice(AVATAR_PATH_PREFIX.length).includes('/');

// Avatars are always stored at avatars/<userId>/avatar, so we can derive the
// path from the user id instead of reading an avatar_url column.
export const avatarPathForUser = (
  userId?: string | null,
): string | undefined => {
  const id = userId?.trim();
  return id ? `${AVATAR_PATH_PREFIX}${id}/${AVATAR_FILE_NAME}` : undefined;
};

const toObjectPath = (storagePath: string): string =>
  storagePath.startsWith(AVATAR_PATH_PREFIX)
    ? storagePath.slice(AVATAR_PATH_PREFIX.length)
    : storagePath;

const getContentType = (file: File): string => {
  const mimeType = file.type.toLowerCase() === 'image/jpg'
    ? 'image/jpeg'
    : file.type.toLowerCase();

  if (ALLOWED_MIME_TYPES.has(mimeType)) return mimeType;

  const extension = file.name.split('.').pop()?.toLowerCase();
  const fromName = extension ? MIME_BY_EXTENSION[extension] : undefined;
  if (fromName) return fromName;

  throw new Error('Use a PNG, JPG, WebP, GIF, or AVIF image.');
};

export const validateAvatarFile = (file: File): string => {
  if (file.size > MAX_AVATAR_BYTES) {
    throw new Error('Profile photos must be 5 MB or smaller.');
  }

  return getContentType(file);
};

export const uploadAvatar = async (
  userId: string,
  file: File,
): Promise<string> => {
  const contentType = validateAvatarFile(file);
  const objectPath = `${userId}/${AVATAR_FILE_NAME}`;
  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .upload(objectPath, file, {
      contentType,
      cacheControl: '0',
      upsert: true,
    });

  if (error) {
    throw new Error(error.message || 'Could not upload profile photo');
  }

  return `${AVATAR_PATH_PREFIX}${objectPath}`;
};

export const deleteAvatarObject = async (
  storagePath: string | null | undefined,
  userId: string,
): Promise<void> => {
  const path = storagePath?.trim();
  const expectedPath = `${AVATAR_PATH_PREFIX}${userId}/${AVATAR_FILE_NAME}`;
  if (path !== expectedPath) return;

  const { error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .remove([`${userId}/${AVATAR_FILE_NAME}`]);

  if (error) {
    throw new Error(error.message || 'Could not remove profile photo');
  }
};

export const getCachedAvatarUrl = (
  value?: string | null,
): string | null | undefined => {
  const source = value?.trim();
  if (!source || !isAvatarStoragePath(source)) return undefined;

  const cached = signedUrlCache.get(source);
  if (!cached || cached.expiresAt <= Date.now() + 60_000) return undefined;

  return cached.url;
};

const wasMissingRecently = (source: string): boolean => {
  const expiresAt = missingAvatarCache.get(source);
  if (!expiresAt) return false;
  if (expiresAt <= Date.now()) {
    missingAvatarCache.delete(source);
    return false;
  }
  return true;
};

export const clearAvatarUrlCache = (value?: string | null): void => {
  const source = value?.trim();
  if (!source) return;

  signedUrlCache.delete(source);
  missingAvatarCache.delete(source);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<string>(AVATAR_UPDATED_EVENT, { detail: source }),
    );
  }
};

export const subscribeToAvatarUpdates = (
  listener: (storagePath: string) => void,
): (() => void) => {
  if (typeof window === 'undefined') return () => {};

  const handler = (event: Event) => {
    listener((event as CustomEvent<string>).detail);
  };

  window.addEventListener(AVATAR_UPDATED_EVENT, handler);
  return () => window.removeEventListener(AVATAR_UPDATED_EVENT, handler);
};

export const resolveAvatarUrl = async (
  value?: string | null,
): Promise<string | null> => {
  const source = value?.trim();
  if (!source) return null;

  // Existing HTTP avatar URLs stay supported for backwards compatibility.
  if (!isAvatarStoragePath(source)) return source;

  if (wasMissingRecently(source)) return null;

  const cached = getCachedAvatarUrl(source);
  if (cached) return cached;

  const { data, error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .createSignedUrl(toObjectPath(source), AVATAR_SIGNED_URL_TTL);

  if (error || !data?.signedUrl) {
    // The object may not exist yet (user has no photo). Suppress immediate
    // retries briefly, but allow a later retry so newly uploaded photos show.
    missingAvatarCache.set(source, Date.now() + MISSING_AVATAR_TTL);
    throw new Error(error?.message || 'Could not load profile photo');
  }

  signedUrlCache.set(source, {
    url: data.signedUrl,
    expiresAt: Date.now() + AVATAR_SIGNED_URL_TTL * 1000,
  });

  return data.signedUrl;
};
