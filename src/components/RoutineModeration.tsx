import { useCallback, useEffect, useState } from 'react';
import { type Routine, fetchRoutines, removeRoutine } from '../lib/data';
import { logActivity } from '../lib/auth';
import { checkRoutineProfanity } from '../lib/profanity';

interface RoutineModerationProps {
  adminId: string;
  addToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

/** Moderación del administrador: revisa todas las rutinas publicadas y elimina las inapropiadas. */
export function RoutineModeration({ adminId, addToast }: RoutineModerationProps) {
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { routines: list } = await fetchRoutines();
    setRoutines(list);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const handleDelete = async (routine: Routine) => {
    const { error } = await removeRoutine(routine.id);
    setConfirmId(null);
    if (error) {
      addToast('No se pudo eliminar la rutina: ' + error, 'error');
      return;
    }
    await logActivity(adminId, 'DELETE_ROUTINE', `Rutina eliminada por moderación: ${routine.title} (${routine.coachName})`);
    addToast('🗑️ Rutina eliminada por moderación.', 'info');
    await load();
  };

  if (loading) {
    return <div style={{ textAlign: 'center', padding: '3rem', color: 'hsl(var(--smoke))' }}>Cargando rutinas…</div>;
  }

  return (
    <div>
      <h3 style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: '1.4rem', marginBottom: '0.25rem' }}>
        <span style={{ color: 'hsl(var(--foreground))' }}>📋 MODERACIÓN DE </span>
        <span style={{ color: 'hsl(0 70% 50%)' }}>RUTINAS</span>
      </h3>
      <p style={{ color: 'hsl(var(--smoke))', fontSize: '0.85rem', marginBottom: '1rem' }}>
        {routines.length} rutina{routines.length !== 1 ? 's' : ''} publicada{routines.length !== 1 ? 's' : ''}. Elimina las que sean inapropiadas.
      </p>

      {routines.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'hsl(var(--smoke))' }}>No hay rutinas publicadas.</div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid hsl(var(--border))' }}>
                {['Título', 'Coach', 'Nivel', 'Fecha', 'Alerta', ''].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '0.6rem 0.5rem', color: 'hsl(var(--smoke))', fontWeight: 600 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {routines.map(r => {
                const flagged = checkRoutineProfanity(r.title, r.description, r.exercises).hasProfanity;
                return (
                  <tr key={r.id} style={{ borderBottom: '1px solid hsl(var(--border))' }}>
                    <td style={{ padding: '0.6rem 0.5rem' }}>{r.title}</td>
                    <td style={{ padding: '0.6rem 0.5rem' }}>{r.coachName}</td>
                    <td style={{ padding: '0.6rem 0.5rem' }}>{r.level}</td>
                    <td style={{ padding: '0.6rem 0.5rem' }}>{r.createdAt}</td>
                    <td style={{ padding: '0.6rem 0.5rem' }}>{flagged ? '⚠️ Lenguaje ofensivo' : '—'}</td>
                    <td style={{ padding: '0.6rem 0.5rem', textAlign: 'right' }}>
                      {confirmId === r.id ? (
                        <span style={{ display: 'inline-flex', gap: '0.4rem' }}>
                          <button className="btn-danger" onClick={() => handleDelete(r)}>Confirmar</button>
                          <button className="btn-ghost" onClick={() => setConfirmId(null)}>Cancelar</button>
                        </span>
                      ) : (
                        <button className="btn-danger" onClick={() => setConfirmId(r.id)}>Eliminar</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
