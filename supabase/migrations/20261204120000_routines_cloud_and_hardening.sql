-- =====================================================================
-- GYMBRO'S · Migración: rutinas en la nube + endurecimiento de seguridad
-- 1) Tabla public.routines (antes vivía solo en localStorage del navegador)
-- 2) RLS por rol: coach dueño / admin pueden escribir; usuarios autenticados leen
-- 3) handle_new_user ya no acepta role = 'admin' desde el registro público
-- 4) Trigger que impide que un usuario no-admin cambie su propio rol
-- 5) Política para que cada usuario actualice su propio perfil (nivel)
-- =====================================================================

-- ---------- Helper: ¿el usuario es coach? ----------
CREATE OR REPLACE FUNCTION public.is_coach(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = _user_id AND role = 'coach'
  );
$$;

-- ---------- 1) Tabla de rutinas ----------
CREATE TABLE IF NOT EXISTS public.routines (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  coach_id    uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  coach_name  text NOT NULL,
  title       text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 120),
  description text NOT NULL CHECK (char_length(description) BETWEEN 1 AND 1000),
  level       text NOT NULL CHECK (level IN ('Principiante', 'Intermedio', 'Pro')),
  gender      text NOT NULL DEFAULT 'todos' CHECK (gender IN ('todos', 'hombre', 'mujer')),
  exercises   text[] NOT NULL CHECK (cardinality(exercises) BETWEEN 1 AND 30),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS routines_coach_id_idx ON public.routines (coach_id);
CREATE INDEX IF NOT EXISTS routines_level_idx ON public.routines (level);

ALTER TABLE public.routines ENABLE ROW LEVEL SECURITY;

-- ---------- 2) Políticas RLS ----------
DROP POLICY IF EXISTS "Authenticated can read routines" ON public.routines;
CREATE POLICY "Authenticated can read routines"
  ON public.routines FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Coaches can insert own routines" ON public.routines;
CREATE POLICY "Coaches can insert own routines"
  ON public.routines FOR INSERT
  TO authenticated
  WITH CHECK (coach_id = auth.uid() AND public.is_coach(auth.uid()));

DROP POLICY IF EXISTS "Coaches can update own routines" ON public.routines;
CREATE POLICY "Coaches can update own routines"
  ON public.routines FOR UPDATE
  TO authenticated
  USING (coach_id = auth.uid() AND public.is_coach(auth.uid()))
  WITH CHECK (coach_id = auth.uid() AND public.is_coach(auth.uid()));

DROP POLICY IF EXISTS "Coaches can delete own routines" ON public.routines;
CREATE POLICY "Coaches can delete own routines"
  ON public.routines FOR DELETE
  TO authenticated
  USING (coach_id = auth.uid() AND public.is_coach(auth.uid()));

-- El administrador modera: puede borrar o corregir cualquier rutina.
DROP POLICY IF EXISTS "Admin can delete any routine" ON public.routines;
CREATE POLICY "Admin can delete any routine"
  ON public.routines FOR DELETE
  TO authenticated
  USING (public.is_admin(auth.uid()));

DROP POLICY IF EXISTS "Admin can update any routine" ON public.routines;
CREATE POLICY "Admin can update any routine"
  ON public.routines FOR UPDATE
  TO authenticated
  USING (public.is_admin(auth.uid()));

-- updated_at automático
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS routines_touch_updated_at ON public.routines;
CREATE TRIGGER routines_touch_updated_at
  BEFORE UPDATE ON public.routines
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Rutinas de ejemplo (sin coach_id: pertenecen al catálogo del gimnasio).
-- Solo se insertan si la tabla está vacía.
INSERT INTO public.routines (coach_id, coach_name, title, description, level, gender, exercises)
SELECT NULL, v.coach_name, v.title, v.description, v.level, v.gender, v.exercises
FROM (VALUES
  ('Carlos Mendoza', 'Fullbody Quema Grasa — 4 Semanas',
   'Rutina de cuerpo completo enfocada en la pérdida de grasa. 4 días por semana, sin equipamiento. Ideal para comenzar tu transformación física con ejercicios funcionales y cardio HIIT.',
   'Principiante', 'todos',
   ARRAY['Sentadillas 3x15','Flexiones 3x10','Jumping Jacks 3x30s','Plancha 3x30s','Zancadas 3x12','Burpees 3x8']),
  ('Carlos Mendoza', 'Hipertrofia Upper/Lower — 6 Semanas',
   'Programa de hipertrofia dividido en tren superior e inferior. 4 días a la semana con énfasis en el volumen progresivo. Requiere acceso a pesas y máquinas de gimnasio.',
   'Intermedio', 'hombre',
   ARRAY['Press de banca 4x8','Remo con barra 4x10','Press militar 3x10','Dominadas 3x8','Sentadilla 4x8','Peso muerto rumano 3x10']),
  ('Laura Gómez', 'Glúteos & Core — Programa Femenino',
   'Rutina enfocada en el desarrollo de glúteos, abdomen y caderas. 3 días por semana alternando zonas. Incluye bandas elásticas y mancuernas ligeras. Resultados visibles en 3 semanas.',
   'Principiante', 'mujer',
   ARRAY['Hip thrust 4x15','Sentadilla sumo 4x12','Patadas de glúteo 3x20','Plancha lateral 3x30s','Abducción con banda 3x15','Curl de isquio 3x12']),
  ('Laura Gómez', 'Yoga Funcional & Flexibilidad',
   'Secuencia de yoga y movilidad articular para mejorar la flexibilidad y reducir lesiones. Perfecta como complemento a cualquier rutina de fuerza. Sesiones de 40-50 minutos.',
   'Principiante', 'mujer',
   ARRAY['Saludo al sol x5','Guerrero I y II','Postura del perro boca abajo','Paloma (cadera)','Torsión espinal','Relajación final 5min']),
  ('Diego Vargas', 'Powerlifting Base — Fuerza Máxima',
   'Programa de fuerza máxima basado en los tres levantamientos principales. Periodización lineal de 8 semanas con testeo de 1RM al final. Solo para atletas con experiencia sólida.',
   'Pro', 'todos',
   ARRAY['Sentadilla trasera 5x3','Peso muerto 5x3','Press de banca 5x3','Good mornings 3x8','Hip thrust pesado 3x6','Fondos lastrados 3x8']),
  ('Diego Vargas', 'CrossFit Metcon — Alta Intensidad',
   'WODs de alta intensidad metabólica con ejercicios olímpicos y funcionales. 5 días a la semana con escalado para cada nivel. Mejora la capacidad cardiovascular y fuerza explosiva.',
   'Pro', 'todos',
   ARRAY['Clean & Jerk 5x3','Muscle-up 3x5','Snatch 4x3','Pistol Squat 3x8','Sprint 100m x8','Double Unders 3x50']),
  ('Carlos Mendoza', 'Cardio & Resistencia — Corredor',
   'Plan de 8 semanas para mejorar la resistencia cardiovascular. Incluye rodajes suaves, intervalos y fartlek. Apto para runners que quieren bajar su tiempo en 5K o 10K.',
   'Intermedio', 'todos',
   ARRAY['Calentamiento 10min','Rodaje suave 30min','Intervalos 6x400m','Fartlek 20min','Abdominales plancha','Estiramiento final 10min']),
  ('Laura Gómez', 'Tonificación Integral — Mujer Activa',
   'Rutina de tonificación total pensada para mujeres activas que buscan definir sin voluminizar. 3-4 días por semana con mancuernas y peso corporal. Resultados en 4 semanas.',
   'Intermedio', 'mujer',
   ARRAY['Sentadilla goblet 3x15','Press con mancuernas 3x12','Remo con mancuerna 3x12','Elevaciones laterales 3x15','Estocadas inversas 3x12','Plancha con rotación 3x10'])
) AS v(coach_name, title, description, level, gender, exercises)
WHERE NOT EXISTS (SELECT 1 FROM public.routines);

-- ---------- 3) Registro: nunca aceptar 'admin' desde el cliente ----------
-- Antes: (raw_user_meta_data->>'role')::app_role permitía registrarse como admin.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, name, email, role, age, gender, level, specialty, certification, experience)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
    NEW.email,
    CASE
      WHEN NEW.raw_user_meta_data->>'role' = 'coach' THEN 'coach'::app_role
      ELSE 'member'::app_role
    END,
    (NEW.raw_user_meta_data->>'age')::integer,
    NEW.raw_user_meta_data->>'gender',
    COALESCE(NEW.raw_user_meta_data->>'level', 'Principiante'),
    NEW.raw_user_meta_data->>'specialty',
    NEW.raw_user_meta_data->>'certification',
    NEW.raw_user_meta_data->>'experience'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- ---------- 4) Nadie (salvo admin / servicio) puede cambiar roles ----------
CREATE OR REPLACE FUNCTION public.prevent_role_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
     AND auth.uid() IS NOT NULL
     AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'No tienes permiso para cambiar el rol de un usuario';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_prevent_role_escalation ON public.profiles;
CREATE TRIGGER profiles_prevent_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_escalation();

-- ---------- 5) Cada usuario puede actualizar su propio perfil (p. ej. nivel) ----------
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());
