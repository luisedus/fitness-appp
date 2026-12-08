import { supabase } from '@/integrations/supabase/client';
import { getPrivacyConsentError } from './privacy';

export type UserRole = 'coach' | 'member' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  isAdminMaster?: boolean;
  specialty?: string;
  certification?: string;
  experience?: string;
  age?: number;
  gender?: string;
  level?: string;
}

function buildAuthUser(id: string, email: string, profile: any, metadata: any): AuthUser {
  const role = (profile?.role as UserRole) || 'member';
  return {
    id,
    email,
    name: profile?.name || metadata?.name || email,
    role,
    isAdminMaster: role === 'admin',
    specialty: profile?.specialty || undefined,
    certification: profile?.certification || undefined,
    experience: profile?.experience || undefined,
    age: profile?.age || undefined,
    gender: profile?.gender || undefined,
    level: profile?.level || undefined,
  };
}

// En el APK (Capacitor) el origen es https://localhost; los enlaces de los correos deben abrir el sitio publicado.
const PUBLISHED_URL = 'https://fitness-appp1.lovable.app';
export function getAppOrigin(): string {
  const cap = (typeof window !== 'undefined' ? (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor : undefined);
  return cap?.isNativePlatform?.() ? PUBLISHED_URL : window.location.origin;
}

// ─── Log activity ───────────────────────────
export async function logActivity(userId: string, action: string, details?: string) {
  try {
    await supabase.from('activity_logs').insert({
      user_id: userId,
      action,
      details,
      user_agent: navigator.userAgent,
    });
  } catch {}
}

// ─── Registration ───────────────────────────
export async function registerUser(data: {
  email: string;
  password: string;
  name: string;
  role: UserRole;
  privacyAccepted: boolean;
  age?: number;
  gender?: string;
  level?: string;
  specialty?: string;
  certification?: string;
  experience?: string;
}): Promise<{ success: boolean; message: string }> {
  const consentError = getPrivacyConsentError(data.privacyAccepted);
  if (consentError) return { success: false, message: consentError };

  if (data.email.toLowerCase() === 'admin@admin.com') {
    return { success: false, message: 'Este email está reservado.' };
  }

  const { error } = await supabase.auth.signUp({
    email: data.email,
    password: data.password,
    options: {
      data: {
        name: data.name,
        role: data.role,
        age: data.age,
        gender: data.gender,
        level: data.level,
        specialty: data.specialty,
        certification: data.certification,
        experience: data.experience,
      },
      emailRedirectTo: getAppOrigin(),
    },
  });

  if (error) {
    if (error.message.includes('already registered')) {
      return { success: false, message: 'Este email ya está registrado.' };
    }
    return { success: false, message: error.message };
  }

  return {
    success: true,
    message: '📧 Te hemos enviado un email de verificación. Revisa tu bandeja de entrada (y spam) para confirmar tu cuenta.',
  };
}

// ─── Login ──────────────────────────────────
export async function loginUser(email: string, password: string): Promise<{
  success: boolean;
  user?: AuthUser;
  message: string;
}> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    if (error.message.includes('Email not confirmed')) {
      return { success: false, message: '📧 Tu email no ha sido verificado. Revisa tu correo para confirmarlo.' };
    }
    if (error.message.includes('Invalid login credentials')) {
      return { success: false, message: 'Email o contraseña incorrectos.' };
    }
    return { success: false, message: error.message };
  }

  if (!data.user) {
    return { success: false, message: 'Error al iniciar sesión.' };
  }

  // Admin bypasses block check
  if (data.user.email?.toLowerCase() !== 'admin@admin.com') {
    const { data: blocked } = await supabase
      .from('blocked_users')
      .select('id')
      .eq('user_id', data.user.id)
      .maybeSingle();

    if (blocked) {
      await supabase.auth.signOut();
      return { success: false, message: '🚫 Tu cuenta ha sido bloqueada. Contacta al administrador.' };
    }
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .single();

  const user = buildAuthUser(data.user.id, data.user.email || email, profile, data.user.user_metadata);

  // Log login
  await logActivity(user.id, 'LOGIN', `Inicio de sesión: ${email}`);

  return { success: true, user, message: '¡Bienvenido de vuelta!' };
}

// ─── Resend verification email ──────────────
export async function resendVerificationEmail(email: string): Promise<{ success: boolean; message: string }> {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: getAppOrigin() },
  });

  if (error) return { success: false, message: error.message };
  return { success: true, message: '📧 Email de verificación reenviado. Revisa tu correo.' };
}

// ─── Password Recovery ─────────────────────
export async function sendPasswordReset(email: string): Promise<{ success: boolean; message: string }> {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${getAppOrigin()}/reset-password`,
  });

  if (error) return { success: false, message: error.message };
  return { success: true, message: '📧 Se ha enviado un enlace de recuperación a tu correo.' };
}

export async function updatePassword(newPassword: string): Promise<{ success: boolean; message: string }> {
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) return { success: false, message: error.message };
  return { success: true, message: '¡Contraseña actualizada exitosamente!' };
}

export async function changePassword(newPassword: string): Promise<{ success: boolean; message: string }> {
  if (newPassword.length < 6) {
    return { success: false, message: 'La contraseña debe tener al menos 6 caracteres.' };
  }
  return updatePassword(newPassword);
}

// ─── Session ────────────────────────────────
async function userFromSession(session: { user: { id: string; email?: string | null; user_metadata?: any } } | null): Promise<AuthUser | null> {
  if (!session?.user) return null;
  let profile: any = null;
  try {
    const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
    profile = data;
  } catch {
    // Sin red o error al leer el perfil: se entra con los datos de la sesión.
  }
  return buildAuthUser(session.user.id, session.user.email || '', profile, session.user.user_metadata);
}

export async function getSession(): Promise<AuthUser | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    return await userFromSession(session);
  } catch {
    return null;
  }
}

export async function logoutUser() {
  await supabase.auth.signOut();
}

export function onAuthStateChange(callback: (user: AuthUser | null) => void) {
  return supabase.auth.onAuthStateChange((_event, session) => {
    // No se hacen consultas a Supabase dentro de este callback: puede bloquear
    // getSession() y dejar la app en "Cargando". Se difiere con setTimeout.
    setTimeout(() => {
      userFromSession(session).then(callback).catch(() => callback(null));
    }, 0);
  });
}
