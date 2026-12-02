# Instalar las apps para otra escuela

Las dos apps (alumnos `truevento-alumnos` y gestión `truevento-app`) son una plantilla: todo lo que es de una escuela
está en `schools/<escuela>/`. Truevento es `schools/truevento/` y es la que se usa si no se indica otra.

| Qué | Dónde |
|---|---|
| Nombre, app, WhatsApp, email, dominios, zona horaria, playa (viento), trip | `schools/<escuela>/school.json` |
| Logos e íconos | `schools/<escuela>/brand/` |
| Colores (opcional) | `schools/<escuela>/brand/theme.css` |
| Qué escuela se compila | variable `VITE_SCHOOL=<escuela>` en Vercel (sin ella: `truevento`) |

Cada escuela tiene **su propio** proyecto de Supabase y **sus propios** dos proyectos de Vercel: los datos de una escuela
nunca se mezclan con los de otra.

## 1. Crear la escuela

```bash
node scripts/new-school.mjs kite-bahia      # crea schools/kite-bahia/
```

Completá `schools/kite-bahia/school.json`. Mientras quede un `CAMBIAR` (o la playa en 0, 0), la compilación se frena
con un mensaje que dice qué falta.

| Campo | Ejemplo | Para qué |
|---|---|---|
| `name` | `VENTO BAHIA` | título de las apps, menú, notificaciones |
| `fullName` | `Vento Bahia Kite` | mensajes de WhatsApp, privacidad, instalación |
| `tagline` | `KITESCHOOL` | línea chica bajo el nombre en la guía de instalación |
| `appName` | `Vento Bahia` | nombre del ícono en el celular |
| `storagePrefix` | `kite-bahia` | nombre de lo que se guarda en el celular. **No cambiarlo después**: cierra la sesión de todos |
| `urls.students` / `urls.management` / `urls.web` | `https://app.ventobahia.com` | invitaciones, guía de instalación |
| `usernameDomain` | `ventobahia.com` | los usuarios entran como `usuario@ventobahia.com` (un dominio que exista; no se manda ningún correo) |
| `whatsapp` | `+55 71 99999-0000` | los alumnos acuerdan precio y horario ahí |
| `email` | `hola@ventobahia.com` | texto de privacidad |
| `timezone` | `America/Bahia` | "hoy", horarios y pronóstico (nombre IANA; con horario de verano funciona igual) |
| `region` | `Bahia` (es/pt/en) | "Horarios de Bahia (UTC−3)" |
| `address` | `Praia do Forte, Bahia` | pie de la guía de instalación |
| `spot` | nombre, `lat`, `lon` | dónde se calcula el viento (sacar las coordenadas de Google Maps, en el agua) |
| `trip.enabled` | `true` / `false` | si los alumnos pueden reservar el trip desde la app |
| `trip.name` / `trip.description` | `Día en las dunas` (es/pt/en) | nombre y descripción del trip |
| `theme.background` | `#07060f` | color de fondo del ícono y de la barra del celular |

### Logos (`brand/`)

`new-school.mjs` copia los de Truevento para que compile; **hay que reemplazarlos todos** con los mismos nombres y medidas:

| Archivo | Medida |
|---|---|
| `logo.svg` | logo redondo, cuadrado (pantalla de entrada) |
| `logo.png` | el mismo, 512×512 |
| `logo-mark.svg` | logo chico (menú, pestaña del navegador) |
| `icons/icon-192.png`, `icons/icon-512.png` | ícono de la app, sin bordes transparentes |
| `icons/icon-maskable-512.png` | ícono con margen (Android lo recorta en círculo) |
| `icons/apple-touch-icon.png` | 180×180, fondo lleno (iPhone) |
| `icons/favicon-64.png` | 64×64 |
| `icons/badge-96.png` | 96×96, blanco sobre transparente (notificaciones de Android) |

### Colores (opcional)

`brand/theme.css` pisa los colores de la app. Ejemplo:

```css
:root {
  --color-brand: #0e7490;       /* links, botones secundarios */
  --color-brand-deep: #155e75;
  --color-brand-soft: #e0f2f7;
  --gradient-button: linear-gradient(100deg, #0e7490, #0891b2 55%, #06b6d4);  /* botón principal */
  --gradient-logo: linear-gradient(90deg, #0e7490, #06b6d4 50%, #f59e0b);     /* detalles finos */
}
```

Quedan en el violeta de Truevento algunos detalles (sombras, la animación de carga, gráficos del dashboard).

### Copiar a las apps

```bash
node scripts/sync-schools.mjs           # copia schools/ dentro de las dos apps (Vercel sube cada app por separado)
node scripts/sync-schools.mjs --check   # confirma que están iguales
```

## 2. Base de datos (Supabase)

1. Proyecto nuevo en Supabase. Para una escuela que paga: plan **Pro** (el gratis se pausa a los 7 días sin uso y no
   tiene backups).
2. Generá las migraciones con la zona horaria, el nombre y el trip de la escuela:
   ```bash
   node scripts/school-migrations.mjs kite-bahia
   ```
   - `build/schools/kite-bahia/todo.sql`: todo en un archivo, para pegar en el **SQL Editor**.
   - `build/schools/kite-bahia/migrations/`: para `supabase db push`.
3. **Authentication → Sign In / Providers**: largo mínimo de contraseña 8. Desactivá *Allow new users to sign up*
   solo si los alumnos no se registran solos.
4. **Authentication → URL Configuration**: *Site URL* = la dirección de la app de gestión.
5. Notificaciones: ver `truevento-app/README.md`, *Notificaciones en el celular* (`private.push_config` con la URL
   `/api/push` de **esta** gestión y su propio `PUSH_SECRET`).

## 3. Vercel (dos proyectos)

**Gestión** (carpeta `truevento-app`):

| Variable | Valor |
|---|---|
| `VITE_SCHOOL` | `kite-bahia` |
| `VITE_SUPABASE_URL`, `SUPABASE_URL` | URL del proyecto de Supabase de esta escuela |
| `VITE_SUPABASE_ANON_KEY`, `SUPABASE_ANON_KEY` | clave anon / publishable |
| `SUPABASE_SERVICE_ROLE_KEY` | clave service_role (secreta) |
| `VITE_USERNAME_DOMAIN`, `USERNAME_DOMAIN` | el `usernameDomain` del `school.json` (**obligatorio**: sin él, crear accesos da error) |
| `VITE_STUDENTS_APP_URL` | opcional; por defecto `urls.students` |
| `VAPID_*`, `VITE_VAPID_PUBLIC_KEY`, `PUSH_SECRET` | claves propias de esta escuela (`npx web-push generate-vapid-keys`) |
| `VAPID_SUBJECT` | `mailto:` de la escuela |

**Alumnos** (carpeta `truevento-alumnos`): `VITE_SCHOOL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
`VITE_USERNAME_DOMAIN` y `VITE_VAPID_PUBLIC_KEY`, con los mismos valores.

Después: dominios de cada proyecto (los de `urls`) y publicar.

## 4. Primer ingreso

1. Abrí la gestión: pide crear el primer administrador y el nombre de la escuela.
2. Cargá instructores y precios; creá el código de administración para la app de alumnos.
3. Probá desde un celular: registrarse como alumno, pedir una clase, confirmarla desde la gestión, notificaciones.

## Qué no cambia por escuela

- Los textos generales (reglas de la escuela, tutorial) son los de Truevento con el nombre cambiado: revisalos con el
  dueño antes de entregar.
- Las funciones del servidor (`truevento-app/api`) leen dominio y correo de las variables de Vercel, no del `school.json`.
- La página web (`truevento-web`) no es parte de la plantilla.
