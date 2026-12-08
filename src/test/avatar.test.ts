import { describe, it, expect, vi, afterEach } from 'vitest';
import { cameraErrorMessage, startCamera, validateImageFile, avatarPath, MAX_IMAGE_BYTES } from '../lib/avatar';

afterEach(() => { vi.unstubAllGlobals(); });

describe('foto de perfil: validación de archivos', () => {
  it('acepta JPG, PNG y WebP pequeños', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(validateImageFile({ type, size: 1000 })).toBeNull();
    }
  });
  it('rechaza archivos que no son imagen (por ejemplo SVG o HTML)', () => {
    expect(validateImageFile({ type: 'image/svg+xml', size: 100 })).not.toBeNull();
    expect(validateImageFile({ type: 'text/html', size: 100 })).not.toBeNull();
  });
  it('rechaza imágenes de más de 5 MB', () => {
    expect(validateImageFile({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 })).not.toBeNull();
  });
  it('guarda la foto solo en la carpeta de la propia persona', () => {
    expect(avatarPath('abc')).toBe('abc/avatar.jpg');
  });
});

describe('permiso de cámara', () => {
  it('pide solo video, sin audio', async () => {
    const getUserMedia = vi.fn().mockResolvedValue({ getTracks: () => [] });
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    await startCamera();
    expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: 'user' }, audio: false });
  });
  it('rechaza con "denied" cuando la persona niega el permiso', async () => {
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockRejectedValue({ name: 'NotAllowedError' }) } });
    await expect(startCamera()).rejects.toThrow('denied');
  });
  it('rechaza con "unavailable" si no hay cámara', async () => {
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: vi.fn().mockRejectedValue({ name: 'NotFoundError' }) } });
    await expect(startCamera()).rejects.toThrow('unavailable');
  });
  it('rechaza con "unsupported" si el navegador no tiene cámara web', async () => {
    vi.stubGlobal('navigator', {});
    await expect(startCamera()).rejects.toThrow('unsupported');
  });
  it('el mensaje de permiso denegado ofrece la galería como alternativa', () => {
    expect(cameraErrorMessage('denied')).toMatch(/galería/);
  });
});
