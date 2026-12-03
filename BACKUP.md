# Backup diario de la base de datos

Todos los días a las 03:17 (hora de Ceará) GitHub Actions copia la base de datos de producción (alumnos, clases,
pagos, accesos), la **cifra** con una contraseña y la guarda 30 días. Si algo falla, GitHub avisa por email.

- Workflow: `.github/workflows/backup.yml` · Script: `scripts/backup-db.sh`
- Para correrlo a mano: GitHub → Actions → *Backup diario* → *Run workflow*.
- El archivo se baja desde esa ejecución (sección *Artifacts*): `truevento-AAAA-MM-DD.dump.gpg`.

## Puesta en marcha (una sola vez)

1. **Usuario de solo lectura en Supabase.** Pegar en el [SQL Editor](https://supabase.com/dashboard/project/nofveybdsalkwjtuqsmx/sql/new),
   cambiando `ELEGIR_CLAVE_LARGA` por una clave larga y aleatoria:
   ```sql
   create role backup with login bypassrls password 'ELEGIR_CLAVE_LARGA';
   grant pg_read_all_data to backup;
   ```
   Así, si la clave se filtra, solo se puede leer, nunca modificar ni borrar.
2. **Cadena de conexión.** [Database settings](https://supabase.com/dashboard/project/nofveybdsalkwjtuqsmx/settings/database) →
   *Connection string* → **Session pooler** (la conexión directa es solo IPv6 y GitHub no la alcanza). Reemplazar el usuario
   `postgres` por `backup` (queda `backup.nofveybdsalkwjtuqsmx`) y la clave por la del paso 1.
3. **Secretos en GitHub** (Settings → Secrets and variables → Actions → *New repository secret*):
   - `SUPABASE_DB_URL`: la cadena del paso 2.
   - `BACKUP_PASSPHRASE`: una frase de **20 caracteres o más**.
4. **Guardar `BACKUP_PASSPHRASE` también en un gestor de contraseñas.** Sin ella los backups no se pueden abrir y GitHub no
   puede recuperarla.
5. Correr el workflow a mano una vez y confirmar que termina en verde.

> Los workflows programados solo corren desde la rama principal (`main`): hay que fusionar este cambio para que empiece.

## Recuperar los datos

```bash
# 1. descifrar (pide la frase)
gpg --output truevento.dump --decrypt truevento-AAAA-MM-DD.dump.gpg
# 2. ver qué contiene
pg_restore -l truevento.dump | head
# 3. restaurar en una base NUEVA (nunca encima de la de producción sin revisar)
createdb restaurada && pg_restore -d restaurada --no-owner truevento.dump
```

Si solo se perdió una tabla, restaurar en una base aparte y copiar de ahí las filas necesarias.

## Qué cubre y qué no

- Incluye los esquemas `public` (datos de la app), `private` (configuración de notificaciones) y `auth` (usuarios y
  contraseñas cifradas por Supabase).
- Guarda 30 días hacia atrás. Una copia por día: lo que se borre y se note después de 30 días no se recupera.
- Está probado: se hizo la copia, se descifró y se restauró en una base nueva con los mismos datos.
- **No es un reemplazo del plan Pro de Supabase**, que además hace sus propias copias y no pausa el proyecto.
- Contiene datos personales de alumnos. No se sube a git, y el archivo viaja siempre cifrado.
