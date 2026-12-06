# GYMBRO'S — PWA para gimnasios

Aplicación web progresiva (instalable en el teléfono) para que los **socios** de un gimnasio entrenen con rutinas de su nivel, los **coaches** publiquen y mantengan esas rutinas y el **administrador** modere el contenido y los usuarios.

- Publicada en: https://fitness-appp1.lovable.app
- Proyecto final de *Desarrollo Móvil Integral* — UTAGS, IDGS-10 (septiembre–diciembre 2026)
- Autor: Luis Eduardo Ruíz Muro

## Funciones

| Rol | Qué puede hacer |
|---|---|
| Visitante | Registrarse (con aviso de privacidad), ver la distancia al gimnasio con GPS, instalar la app |
| Socio | Explorar rutinas por músculo / nivel / género, cambiar su nivel |
| Coach | Crear, editar y eliminar **sus** rutinas; ver socios |
| Administrador | Gestionar usuarios y bloqueos, moderar rutinas, ver la bitácora de actividad |

## Tecnologías

React 18 · TypeScript · Vite · Tailwind CSS · shadcn/ui · React Router · Supabase (Auth, PostgreSQL con RLS, Edge Functions) · vite-plugin-pwa (Workbox) · Vitest.

## Arquitectura

```
Dispositivo (PWA)            Supabase (nube)                  Terceros
React + service worker  ──►  Auth · API REST · PostgreSQL ──► Google Maps, WhatsApp
copia local de rutinas       RLS por rol · Edge Functions     Geolocation API (navegador)
```

- `src/pages`, `src/components`: interfaz.
- `src/lib/auth.ts`: fachada de autenticación y perfiles.
- `src/lib/data.ts`: acceso a rutinas en Supabase con copia local para uso sin conexión.
- `src/lib/geo.ts`: distancia al gimnasio (el permiso de GPS solo se pide al tocar el botón).
- `supabase/migrations`: esquema y políticas RLS. `supabase/functions`: funciones edge.

## Ejecutar en local

```sh
npm install
npm run dev        # http://localhost:8080
npm run test       # pruebas (Vitest)
npm run build      # compilación de producción con service worker
```

Variables en `.env` (las crea Lovable): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`.

## Base de datos

Aplica las migraciones de `supabase/migrations` en orden. La última (`20261204120000_routines_cloud_and_hardening.sql`):

1. crea la tabla `routines` con RLS (el coach solo escribe sus rutinas; el administrador modera),
2. impide registrarse con el rol `admin`,
3. agrega un trigger contra cambios de rol por parte de usuarios que no son administrador,
4. permite que cada usuario actualice su propio perfil (nivel).

Para crear el administrador, define el secreto `ADMIN_PASSWORD` (mínimo 12 caracteres) en Supabase → Edge Functions → Secrets y llama a la función `create-admin`.

## Permisos móviles

Solo se usa **ubicación (GPS)**, de forma opcional y bajo demanda. No se usan cámara, micrófono, contactos, SMS ni llamadas. Ver la documentación del proyecto, sección 11.

## Versionamiento

Git + Conventional Commits + SemVer. Versión actual: **1.0.0**.
