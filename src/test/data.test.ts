import { beforeEach, describe, expect, it, vi } from 'vitest';

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from } }));

import { ROUTINES_CACHE_KEY, createRoutine, fetchRoutines, removeRoutine, rowToRoutine, updateMyLevel } from '@/lib/data';

const row = {
  id: 'r1', coach_id: 'c1', coach_name: 'Ana', title: 'Fullbody', description: 'Rutina completa',
  level: 'Principiante', gender: 'todos', exercises: ['Sentadillas 3x15'], created_at: '2026-01-15T12:00:00Z',
};

beforeEach(() => {
  from.mockReset();
  localStorage.clear();
});

describe('capa de datos de rutinas (Supabase)', () => {
  it('convierte una fila de la base de datos al modelo de la app', () => {
    const r = rowToRoutine(row);
    expect(r).toMatchObject({ id: 'r1', coachId: 'c1', coachName: 'Ana', level: 'Principiante', exercises: ['Sentadillas 3x15'] });
    expect(r.createdAt).toMatch(/2026/);
  });

  it('descarga las rutinas y guarda una copia para uso sin conexión', async () => {
    from.mockReturnValue({ select: () => ({ order: () => Promise.resolve({ data: [row], error: null }) }) });
    const res = await fetchRoutines();
    expect(res.fromCache).toBe(false);
    expect(res.routines).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem(ROUTINES_CACHE_KEY)!)).toHaveLength(1);
  });

  it('si no hay conexión, regresa las rutinas guardadas en el dispositivo', async () => {
    localStorage.setItem(ROUTINES_CACHE_KEY, JSON.stringify([rowToRoutine(row)]));
    from.mockReturnValue({ select: () => ({ order: () => Promise.reject(new Error('Failed to fetch')) }) });
    const res = await fetchRoutines();
    expect(res.fromCache).toBe(true);
    expect(res.routines[0].title).toBe('Fullbody');
  });

  it('crea una rutina enviando coach_id y limpiando espacios', async () => {
    const insert = vi.fn().mockReturnValue({ select: () => ({ single: () => Promise.resolve({ data: row, error: null }) }) });
    from.mockReturnValue({ insert });
    const res = await createRoutine({ coachId: 'c1', coachName: 'Ana', title: '  Fullbody ', description: ' Rutina completa ', level: 'Principiante', gender: 'todos', exercises: ['Sentadillas 3x15'] });
    expect(res.error).toBeUndefined();
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ coach_id: 'c1', title: 'Fullbody', description: 'Rutina completa' }));
  });

  it('devuelve el error cuando la política RLS rechaza la escritura', async () => {
    const insert = vi.fn().mockReturnValue({ select: () => ({ single: () => Promise.resolve({ data: null, error: { message: 'new row violates row-level security policy' } }) }) });
    from.mockReturnValue({ insert });
    const res = await createRoutine({ coachId: 'x', coachName: 'X', title: 'Abc', description: 'd', level: 'Pro', gender: 'todos', exercises: ['a'] });
    expect(res.error).toMatch(/row-level security/);
  });

  it('elimina una rutina por id', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null });
    from.mockReturnValue({ delete: () => ({ eq }) });
    expect(await removeRoutine('r1')).toEqual({});
    expect(eq).toHaveBeenCalledWith('id', 'r1');
  });

  it('guarda el nivel del socio en su perfil', async () => {
    const eq = vi.fn().mockResolvedValue({ error: null });
    const update = vi.fn().mockReturnValue({ eq });
    from.mockReturnValue({ update });
    expect(await updateMyLevel('u1', 'Pro')).toEqual({});
    expect(from).toHaveBeenCalledWith('profiles');
    expect(update).toHaveBeenCalledWith({ level: 'Pro' });
    expect(eq).toHaveBeenCalledWith('id', 'u1');
  });
});
