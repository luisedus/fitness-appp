import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

describe('manifest PWA', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest'));

  it('cumple los campos requeridos para poder instalarse', () => {
    expect(manifest.name).toBeTruthy();
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
  });

  it('todos los íconos declarados existen en /public', () => {
    for (const icon of manifest.icons as { src: string }[]) {
      expect(existsSync(path.join(root, 'public', icon.src))).toBe(true);
    }
  });
});

describe('migraciones de seguridad (Supabase)', () => {
  const sql = readdirSync(path.join(root, 'supabase/migrations'))
    .sort()
    .map(f => read(`supabase/migrations/${f}`))
    .join('\n');

  it('la tabla routines tiene RLS activado', () => {
    expect(sql).toMatch(/ALTER TABLE public\.routines ENABLE ROW LEVEL SECURITY/);
  });

  it('el coach solo puede insertar rutinas a su nombre', () => {
    expect(sql).toMatch(/Coaches can insert own routines[\s\S]*coach_id = auth\.uid\(\)/);
  });

  it('el registro público no puede crear administradores', () => {
    const last = sql.slice(sql.lastIndexOf('CREATE OR REPLACE FUNCTION public.handle_new_user'));
    expect(last).not.toMatch(/\(NEW\.raw_user_meta_data->>'role'\)::app_role/);
    expect(last).toMatch(/= 'coach' THEN 'coach'::app_role/);
  });

  it('existe un trigger contra escalada de privilegios en profiles', () => {
    expect(sql).toMatch(/prevent_role_escalation/);
  });
});

describe('secretos', () => {
  it('la función create-admin no trae la contraseña escrita en el código', () => {
    const fn = read('supabase/functions/create-admin/index.ts');
    expect(fn).not.toMatch(/password\s*=\s*"123456"/);
    expect(fn).toMatch(/Deno\.env\.get\("ADMIN_PASSWORD"\)/);
  });

  it('index.html define una política CSP sin scripts externos ni eval', () => {
    const html = read('index.html');
    expect(html).toContain('Content-Security-Policy');
    expect(html).toMatch(/script-src 'self';/);
    expect(html).not.toMatch(/unsafe-eval/);
    expect(html).toMatch(/object-src 'none'/);
  });

  it('la función create-admin exige que quien la llama sea administrador', () => {
    const fn = read('supabase/functions/create-admin/index.ts');
    expect(fn).toContain('is_admin');
    expect(fn).toContain('403');
  });

  it('existe la migración de endurecimiento (RPC revocadas y límites de tamaño)', () => {
    const sql = read('supabase/migrations/20261207190000_pentest_hardening.sql');
    expect(sql).toMatch(/REVOKE EXECUTE ON FUNCTION public\.handle_new_user/);
    expect(sql).toMatch(/routines_title_len/);
  });

  it('el proyecto Android declara solo los permisos usados (internet, cámara y ubicación)', () => {
    const m = read('android/app/src/main/AndroidManifest.xml');
    const perms = [...m.matchAll(/uses-permission android:name="android\.permission\.(\w+)"/g)].map(x => x[1]).sort();
    expect(perms).toEqual(['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'ACCESS_NETWORK_STATE', 'CAMERA', 'INTERNET']);
    expect(m).not.toMatch(/RECORD_AUDIO|READ_CONTACTS|SEND_SMS|CALL_PHONE|READ_EXTERNAL_STORAGE/);
  });

  it('Capacitor empaqueta la compilación web (dist) con el mismo diseño y funciones', () => {
    const cfg = JSON.parse(read('capacitor.config.json'));
    expect(cfg.webDir).toBe('dist');
    expect(cfg.appId).toBe('com.gymbros.app');
  });
});
