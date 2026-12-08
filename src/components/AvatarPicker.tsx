import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  cameraErrorMessage, fileToAvatarBlob, removeAvatar, saveAvatar, startCamera, stopCamera, storageUsage,
  toAvatarBlob, validateImageFile, type CameraErrorKind,
} from '../lib/avatar';

interface Props {
  userId: string;
  current: string | null;
  onChange: (dataUrl: string | null) => void;
  onClose: () => void;
  addToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

type Step = 'menu' | 'camera' | 'preview';

export function AvatarPicker({ userId, current, onChange, onClose, addToast }: Props) {
  const [step, setStep] = useState<Step>('menu');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [usage, setUsage] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    storageUsage().then(u => u && setUsage(`Espacio usado por GYMBRO'S en este dispositivo: ${u.usedKb} KB de ${u.quotaMb} MB disponibles.`));
    return () => stopCamera(streamRef.current);
  }, []);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const showPreview = (b: Blob) => {
    setBlob(b);
    setPreviewUrl(URL.createObjectURL(b));
    setStep('preview');
  };

  const openCamera = async () => {
    try {
      const stream = await startCamera(); // aquí el navegador muestra la ventana de permiso
      streamRef.current = stream;
      setStep('camera');
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      });
    } catch (e) {
      addToast(cameraErrorMessage((e as Error).message as CameraErrorKind), 'error');
    }
  };

  const capture = async () => {
    if (!videoRef.current) return;
    try {
      const b = await toAvatarBlob(videoRef.current);
      stopCamera(streamRef.current);
      streamRef.current = null;
      showPreview(b);
    } catch (e) {
      addToast((e as Error).message, 'error');
    }
  };

  const pickFile = async (file?: File) => {
    if (!file) return;
    const problem = validateImageFile(file);
    if (problem) { addToast(problem, 'error'); return; }
    try { showPreview(await fileToAvatarBlob(file)); }
    catch { addToast('No se pudo leer la imagen.', 'error'); }
  };

  const save = async () => {
    if (!blob) return;
    setBusy(true);
    try {
      await saveAvatar(userId, blob);
      const reader = new FileReader();
      reader.onload = () => { onChange(String(reader.result)); addToast('Foto de perfil actualizada.', 'success'); onClose(); };
      reader.readAsDataURL(blob);
    } catch (e) {
      addToast(`No se pudo guardar la foto: ${(e as Error).message}`, 'error');
    } finally { setBusy(false); }
  };

  const remove = async () => {
    setBusy(true);
    try { await removeAvatar(userId); onChange(null); addToast('Foto eliminada.', 'info'); onClose(); }
    catch (e) { addToast(`No se pudo eliminar: ${(e as Error).message}`, 'error'); }
    finally { setBusy(false); }
  };

  const cancelCamera = () => { stopCamera(streamRef.current); streamRef.current = null; setStep('menu'); };

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 400, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}
      onClick={() => { stopCamera(streamRef.current); onClose(); }}
    >
      <div className="glass-card" role="dialog" aria-label="Foto de perfil" onClick={e => e.stopPropagation()}
        style={{ borderRadius: '1rem', padding: '1.5rem', width: '100%', maxWidth: '360px', border: '1px solid hsl(var(--border))' }}>
        <h3 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: '1.4rem', marginBottom: '0.75rem' }}>FOTO DE PERFIL</h3>

        {step === 'menu' && (
          <div style={{ display: 'grid', gap: '0.6rem' }}>
            <p style={{ fontSize: '0.8rem', color: 'hsl(var(--smoke))' }}>
              La cámara solo se usa para tomar tu foto: no se graba video ni audio. Tu navegador te pedirá permiso y puedes negarlo.
              La foto se guarda reducida (256 px) en tu cuenta y en este dispositivo para verla sin conexión.
            </p>
            {current && <img src={current} alt="Tu foto actual" style={{ width: 96, height: 96, borderRadius: '50%', objectFit: 'cover', margin: '0 auto', border: '2px solid hsl(var(--neon))' }} />}
            <button className="btn-neon" onClick={openCamera}>📷 Tomar foto</button>
            <button className="btn-edit" onClick={() => fileRef.current?.click()}>🖼️ Elegir de la galería</button>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden
              onChange={e => { void pickFile(e.target.files?.[0]); e.target.value = ''; }} />
            {current && <button className="btn-danger" disabled={busy} onClick={remove}>Quitar foto</button>}
            {usage && <p style={{ fontSize: '0.7rem', color: 'hsl(var(--smoke))' }}>{usage}</p>}
            <button className="btn-ghost" onClick={onClose}>Cerrar</button>
          </div>
        )}

        {step === 'camera' && (
          <div style={{ display: 'grid', gap: '0.6rem' }}>
            <video ref={videoRef} playsInline muted style={{ width: '100%', borderRadius: '0.75rem', background: '#000', transform: 'scaleX(-1)' }} />
            <button className="btn-neon" onClick={capture}>Capturar</button>
            <button className="btn-ghost" onClick={cancelCamera}>Cancelar</button>
          </div>
        )}

        {step === 'preview' && previewUrl && (
          <div style={{ display: 'grid', gap: '0.6rem', justifyItems: 'center' }}>
            <img src={previewUrl} alt="Vista previa" style={{ width: 160, height: 160, borderRadius: '50%', objectFit: 'cover', border: '2px solid hsl(var(--neon))' }} />
            <div style={{ display: 'flex', gap: '0.5rem', width: '100%' }}>
              <button className="btn-neon" style={{ flex: 1 }} disabled={busy} onClick={save}>{busy ? 'Guardando…' : 'Guardar'}</button>
              <button className="btn-ghost" style={{ flex: 1 }} disabled={busy} onClick={() => setStep('menu')}>Repetir</button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
