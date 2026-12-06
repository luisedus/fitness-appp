import { beforeEach, describe, expect, it, vi } from 'vitest';

const { signInWithPassword, signOut, updateUser, from } = vi.hoisted(() => ({
  signInWithPassword: vi.fn(), signOut: vi.fn(), updateUser: vi.fn(), from: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { signInWithPassword, signOut, updateUser }, from },
}));

import { changePassword, loginUser, registerUser } from '@/lib/auth';

/** Construye el encadenado select().eq().maybeSingle()/single() que usa auth.ts */
function table(result: unknown) {
  const chain: Record<string, unknown> = {};
  chain.select = () => chain;
  chain.eq = () => chain;
  chain.maybeSingle = () => Promise.resolve({ data: result });
  chain.single = () => Promise.resolve({ data: result });
  chain.insert = () => Promise.resolve({});
  return chain;
}

beforeEach(() => {
  signInWithPassword.mockReset();
  signOut.mockReset();
  updateUser.mockReset();
  from.mockReset();
});

describe('inicio de sesión', () => {
  it('rechaza credenciales incorrectas con un mensaje claro', async () => {
    signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Invalid login credentials' } });
    const res = await loginUser('a@a.com', 'mal');
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/incorrectos/i);
  });

  it('pide verificar el correo si no está confirmado', async () => {
    signInWithPassword.mockResolvedValue({ data: {}, error: { message: 'Email not confirmed' } });
    const res = await loginUser('a@a.com', 'x');
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/verificado/i);
  });

  it('cierra la sesión de un usuario bloqueado por el administrador', async () => {
    signInWithPassword.mockResolvedValue({ data: { user: { id: 'u1', email: 'socio@gym.com', user_metadata: {} } }, error: null });
    from.mockImplementation((t: string) => table(t === 'blocked_users' ? { id: 'b1' } : null));
    const res = await loginUser('socio@gym.com', 'ok');
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/bloqueada/i);
    expect(signOut).toHaveBeenCalled();
  });

  it('entrega el rol guardado en el perfil al iniciar sesión', async () => {
    signInWithPassword.mockResolvedValue({ data: { user: { id: 'u2', email: 'coach@gym.com', user_metadata: {} } }, error: null });
    from.mockImplementation((t: string) => table(t === 'profiles' ? { id: 'u2', name: 'Coach', role: 'coach' } : null));
    const res = await loginUser('coach@gym.com', 'ok');
    expect(res.success).toBe(true);
    expect(res.user?.role).toBe('coach');
    expect(res.user?.isAdminMaster).toBe(false);
  });
});

describe('registro', () => {
  it('no permite registrar el correo reservado del administrador', async () => {
    const res = await registerUser({ email: 'ADMIN@admin.com', password: 'abcdef', name: 'X', role: 'member', privacyAccepted: true });
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/reservado/i);
  });
});

describe('cambio de contraseña', () => {
  it('exige mínimo 6 caracteres', async () => {
    const res = await changePassword('123');
    expect(res.success).toBe(false);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('actualiza la contraseña cuando es válida', async () => {
    updateUser.mockResolvedValue({ error: null });
    const res = await changePassword('nueva-segura-1');
    expect(res.success).toBe(true);
    expect(updateUser).toHaveBeenCalledWith({ password: 'nueva-segura-1' });
  });
});
