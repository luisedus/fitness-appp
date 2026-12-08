// Foto de perfil: cámara (permiso solo al tocar «Tomar foto») y almacenamiento
// (galería/archivos del dispositivo + Supabase Storage + copia local para uso sin conexión).
import { supabase } from '@/integrations/supabase/client';

export const AVATAR_BUCKET = 'avatars';
export const AVATAR_SIZE = 256;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const avatarCacheKey = (uid: string) => `gymbros_avatar_${uid}`;
export const avatarPath = (uid: string) => `${uid}/avatar.jpg`;

export type CameraErrorKind = 'unsupported' | 'denied' | 'unavailable' | 'busy';

export function cameraErrorMessage(kind: CameraErrorKind): string {
  switch (kind) {
    case 'unsupported': return 'Tu dispositivo o navegador no permite usar la cámara.';
    case 'denied': return 'Permiso de cámara denegado. Puedes elegir una foto de tu galería o activar la cámara en los ajustes del navegador.';
    case 'busy': return 'La cámara está siendo usada por otra aplicación.';
    default: return 'No se encontró una cámara disponible.';
  }
}

export function validateImageFile(file: { type: string; size: number }): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return 'Elige una imagen JPG, PNG o WebP.';
  if (file.size > MAX_IMAGE_BYTES) return 'La imagen pesa más de 5 MB.';
  return null;
}

/** Pide el permiso de cámara (el navegador muestra su ventana). No graba audio. */
export async function startCamera(): Promise<MediaStream> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('unsupported' satisfies CameraErrorKind);
  }
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
  } catch (e) {
    const name = (e as { name?: string })?.name;
    const kind: CameraErrorKind =
      name === 'NotAllowedError' || name === 'SecurityError' ? 'denied'
      : name === 'NotReadableError' || name === 'AbortError' ? 'busy'
      : 'unavailable';
    throw new Error(kind);
  }
}

export function stopCamera(stream: MediaStream | null) {
  stream?.getTracks().forEach(t => t.stop());
}

/** Recorta al centro y reduce a 256×256 JPEG. Así se descartan metadatos (EXIF/ubicación) y el peso es mínimo. */
export async function toAvatarBlob(source: HTMLVideoElement | ImageBitmap): Promise<Blob> {
  const w = source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const h = source instanceof HTMLVideoElement ? source.videoHeight : source.height;
  const side = Math.min(w, h);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx || !side) throw new Error('No se pudo procesar la imagen.');
  ctx.drawImage(source, (w - side) / 2, (h - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  return new Promise((resolve, reject) =>
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('No se pudo procesar la imagen.'))), 'image/jpeg', 0.8),
  );
}

export async function fileToAvatarBlob(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  try { return await toAvatarBlob(bmp); } finally { bmp.close(); }
}

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

/** Pide al navegador que no borre los datos guardados (rutinas y foto) sin que la persona lo pida. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch { /* sin soporte */ }
  return false;
}

export async function storageUsage(): Promise<{ usedKb: number; quotaMb: number } | null> {
  try {
    if (!navigator.storage?.estimate) return null;
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    return { usedKb: Math.round(usage / 1024), quotaMb: Math.round(quota / 1024 / 1024) };
  } catch { return null; }
}

export function getCachedAvatar(uid: string): string | null {
  try { return localStorage.getItem(avatarCacheKey(uid)); } catch { return null; }
}

export async function saveAvatar(uid: string, blob: Blob): Promise<{ cloud: boolean }> {
  const dataUrl = await blobToDataUrl(blob);
  try { localStorage.setItem(avatarCacheKey(uid), dataUrl); } catch { /* sin espacio */ }
  void requestPersistentStorage();
  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(avatarPath(uid), blob, {
    upsert: true, contentType: 'image/jpeg',
  });
  if (error) throw new Error(error.message);
  return { cloud: true };
}

/** Devuelve la foto: primero la copia local y luego intenta actualizarla desde la nube. */
export async function loadAvatar(uid: string): Promise<string | null> {
  const cached = getCachedAvatar(uid);
  try {
    const { data, error } = await supabase.storage.from(AVATAR_BUCKET).download(avatarPath(uid));
    if (error || !data) return cached;
    const dataUrl = await blobToDataUrl(data);
    try { localStorage.setItem(avatarCacheKey(uid), dataUrl); } catch { /* sin espacio */ }
    return dataUrl;
  } catch {
    return cached;
  }
}

export async function removeAvatar(uid: string): Promise<void> {
  try { localStorage.removeItem(avatarCacheKey(uid)); } catch { /* nada */ }
  const { error } = await supabase.storage.from(AVATAR_BUCKET).remove([avatarPath(uid)]);
  if (error) throw new Error(error.message);
}
