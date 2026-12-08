import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('@/integrations/supabase/client', () => ({ supabase: { storage: { from: () => ({}) } } }));

import { AvatarPicker } from '../components/AvatarPicker';

const setup = () => {
  const addToast = vi.fn();
  render(<AvatarPicker userId="u1" current={null} onChange={vi.fn()} onClose={vi.fn()} addToast={addToast} />);
  return addToast;
};

describe('AvatarPicker', () => {
  it('explica el uso de la cámara antes de pedir permiso y no la abre solo', () => {
    const getUserMedia = vi.fn();
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
    setup();
    expect(screen.getByText(/no se graba video ni audio/i)).toBeTruthy();
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('al tocar «Tomar foto» pide la cámara y, si se niega, avisa y ofrece la galería', async () => {
    const getUserMedia = vi.fn().mockRejectedValue({ name: 'NotAllowedError' });
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
    const addToast = setup();
    fireEvent.click(screen.getByText(/Tomar foto/));
    await waitFor(() => expect(addToast).toHaveBeenCalled());
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    expect(addToast.mock.calls[0][0]).toMatch(/Permiso de cámara denegado/);
    expect(screen.getByText(/Elegir de la galería/)).toBeTruthy();
  });

  it('si la persona acepta, se muestra la vista de la cámara con el botón Capturar', async () => {
    const stream = { getTracks: () => [{ stop: vi.fn() }] };
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn().mockResolvedValue(stream) }, configurable: true });
    HTMLMediaElement.prototype.play = vi.fn().mockResolvedValue(undefined);
    setup();
    fireEvent.click(screen.getByText(/Tomar foto/));
    expect(await screen.findByText('Capturar')).toBeTruthy();
  });
});
