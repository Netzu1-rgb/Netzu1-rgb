---
name: ciberseguridad
description: Revisión y endurecimiento de seguridad de apps web (React/Vite, Supabase, Vercel, PWA). Úsala al crear una app nueva, antes de publicar, al agregar login, roles, datos personales, pagos, funciones del servidor o códigos de invitación, y cuando pidan "buscar vulnerabilidades", "auditar" o "hacer segura" una app.
---

# Ciberseguridad incorporada

Actúa como un agente de seguridad: primero inventario, después pruebas, después arreglos
verificados, y al final un informe de riesgos claro para alguien no técnico.

## Reglas

- Nunca imprimas secretos (contraseñas, claves service_role, VAPID privada, tokens). Si un
  comando puede mostrarlos, enmascáralos antes (`sed -E 's/(password:)[^,}]*/\1<oculto>/'`).
  Si uno aparece igual, dilo y trátalo como comprometido: hay que cambiarlo.
- Nada de pruebas destructivas ni de fuerza bruta contra producción. En producción, solo
  consultas de lectura; los ataques se simulan en la base local (`npx supabase start`).
- Cambios en producción (migraciones, publicar, cambiar contraseñas o variables) solo con
  confirmación explícita de la persona, y siempre con instantánea antes/después de los datos.
- Cada arreglo lleva su prueba (SQL en `supabase/tests`, unitaria o Playwright).

## 1. Inventario

- Qué se publica y dónde (dominios, proyectos de Vercel, proyecto de Supabase).
- Variables de entorno: **todo lo que empieza con `VITE_` termina en el código público**. Solo
  pueden ser `VITE_` la URL de Supabase, la clave anon/publishable y claves públicas (VAPID
  pública). Contraseñas, service_role, VAPID privada, secretos compartidos: nunca.
- Funciones del servidor (`api/*.ts`) y quién puede llamarlas.
- Datos personales que guarda la app (nombres, teléfonos, pesos) y dinero.

## 2. Pruebas (en orden)

1. **Secretos**
   - `bash .claude/skills/ciberseguridad/scripts/secrets.sh` busca en el historial de git y en el código publicado (bundle) de cada URL.
   - Revisa también los archivos `.env*` versionados.
2. **Base de datos**: `psql ... -f .claude/skills/ciberseguridad/scripts/db-audit.sql` contra la base local (y en producción, solo de lectura). Debe dar vacío o explicado:
   - tablas sin RLS;
   - permisos directos de `anon` sobre tablas;
   - políticas `using (true)` o para `public`/`anon`;
   - funciones `security definer` sin `search_path`;
   - funciones que `anon` puede ejecutar (revisar una por una qué devuelven);
   - vistas sin `security_invoker`;
   - esquemas privados accesibles.
3. **Lógica de permisos**: por cada rol (anónimo, alumno, instructor, admin), comprobar con
   pruebas SQL (`set role` + `request.jwt.claims`) que no lee ni cambia datos ajenos.
4. **Códigos, invitaciones y logins**: ¿se pueden adivinar probando muchos? Hace falta límite
   de intentos que **persista** (un `raise` deshace el registro del intento: devuelve un error
   como dato o regístralo antes). Códigos de admin: largos (12+ caracteres), con vencimiento y
   usos limitados.
5. **Autenticación**:
   - contraseña mínima de 8 en el servidor (no solo en la pantalla);
   - protección de contraseñas filtradas;
   - límites de intentos de Supabase;
   - si el registro abierto es necesario;
   - que no exista un modo de "entrar sin contraseña".
6. **Funciones del servidor**:
   - comprueban el token y el rol en cada llamada;
   - validan la entrada;
   - comparan secretos en tiempo constante;
   - no devuelven errores internos;
   - `Cache-Control: no-store`.
7. **Navegador**: `bash .claude/skills/ciberseguridad/scripts/headers.sh URL...` debe mostrar:
   - CSP sin scripts en línea (mover scripts a archivos);
   - HSTS;
   - X-Frame-Options o frame-ancestors;
   - nosniff;
   - Referrer-Policy;
   - Permissions-Policy.

   Después recorre las pantallas con Playwright y verifica que la CSP no bloquea nada (mensajes "Refused to").
8. **XSS / inyección**:
   - buscar `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`;
   - enlaces armados con datos del usuario (usar `encodeURIComponent`);
   - URLs `javascript:`.
9. **Dependencias**:
   - `npm audit --omit=dev` en cada app;
   - scripts de terceros por CDN sin versión fija ni integridad.

## 3. Arreglos

Arregla primero lo crítico. Cada arreglo es pequeño y va con:
- su prueba;
- las pruebas existentes en verde (`supabase/tests/run.sh`, `vitest`, e2e);
- un recorrido de pantallas sin bloqueos de CSP.

Lo que necesita a la persona (cambiar una contraseña, decidir sobre un modo de acceso,
publicar) se pregunta con opciones concretas.

## 4. Informe

Tabla de riesgos ordenada por gravedad (Crítico, Alto, Medio, Bajo). Para cada uno:
- qué es, en palabras simples;
- qué podría pasar;
- estado: arreglado y probado, preparado sin publicar, o pendiente de la persona;
- qué tiene que hacer la persona, si corresponde.

Cerrar con lo que no se pudo revisar y por qué.
