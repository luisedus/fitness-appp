import { supabase } from '@/integrations/supabase/client';

export type Level = 'Principiante' | 'Intermedio' | 'Pro';
export type TargetGender = 'todos' | 'hombre' | 'mujer';

/** Perfil de socio usado en la interfaz (el nivel se guarda en profiles.level). */
export interface Member {
  id: string;
  name: string;
  email: string;
  age: number;
  gender: 'hombre' | 'mujer';
  level: Level;
  joinDate: string;
}

export interface Routine {
  id: string;
  coachId: string | null;
  coachName: string;
  title: string;
  description: string;
  level: Level;
  gender: TargetGender;
  exercises: string[];
  createdAt: string;
}

export type RoutineInput = Omit<Routine, 'id' | 'createdAt'>;

export interface RoutineRow {
  id: string;
  coach_id: string | null;
  coach_name: string;
  title: string;
  description: string;
  level: string;
  gender: string;
  exercises: string[];
  created_at: string;
}

// Copia local de la última lista descargada: permite consultar rutinas sin conexión (PWA).
export const ROUTINES_CACHE_KEY = 'gymbros_routines_cache';

export function rowToRoutine(row: RoutineRow): Routine {
  return {
    id: row.id,
    coachId: row.coach_id,
    coachName: row.coach_name,
    title: row.title,
    description: row.description,
    level: row.level as Level,
    gender: row.gender as TargetGender,
    exercises: row.exercises ?? [],
    createdAt: new Date(row.created_at).toLocaleDateString('es-MX'),
  };
}

function readCache(): Routine[] {
  try {
    const raw = localStorage.getItem(ROUTINES_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Routine[]) : [];
  } catch {
    return [];
  }
}

function writeCache(routines: Routine[]) {
  try {
    localStorage.setItem(ROUTINES_CACHE_KEY, JSON.stringify(routines));
  } catch {
    /* almacenamiento lleno o bloqueado: la app sigue funcionando en línea */
  }
}

export interface RoutinesResult {
  routines: Routine[];
  /** true cuando no hubo conexión/error y se muestran las rutinas guardadas en el dispositivo. */
  fromCache: boolean;
}

// --- Routines (Supabase) ---
export async function fetchRoutines(): Promise<RoutinesResult> {
  try {
    const { data, error } = await supabase
      .from('routines')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const routines = (data as RoutineRow[]).map(rowToRoutine);
    writeCache(routines);
    return { routines, fromCache: false };
  } catch {
    return { routines: readCache(), fromCache: true };
  }
}

export async function createRoutine(input: RoutineInput): Promise<{ routine?: Routine; error?: string }> {
  const { data, error } = await supabase
    .from('routines')
    .insert({
      coach_id: input.coachId,
      coach_name: input.coachName,
      title: input.title.trim(),
      description: input.description.trim(),
      level: input.level,
      gender: input.gender,
      exercises: input.exercises,
    })
    .select()
    .single();
  if (error) return { error: error.message };
  return { routine: rowToRoutine(data as RoutineRow) };
}

export async function editRoutine(
  id: string,
  input: Partial<Pick<RoutineInput, 'title' | 'description' | 'level' | 'gender' | 'exercises'>>,
): Promise<{ routine?: Routine; error?: string }> {
  const { data, error } = await supabase
    .from('routines')
    .update(input)
    .eq('id', id)
    .select()
    .single();
  if (error) return { error: error.message };
  return { routine: rowToRoutine(data as RoutineRow) };
}

export async function removeRoutine(id: string): Promise<{ error?: string }> {
  const { error } = await supabase.from('routines').delete().eq('id', id);
  return error ? { error: error.message } : {};
}

// --- Perfil: nivel del socio (profiles.level) ---
export async function updateMyLevel(userId: string, level: Level): Promise<{ error?: string }> {
  const { error } = await supabase.from('profiles').update({ level }).eq('id', userId);
  return error ? { error: error.message } : {};
}
