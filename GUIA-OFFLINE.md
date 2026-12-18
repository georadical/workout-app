# Recomp 4·D: que Safari no borre los datos

## Por qué se pueden perder hoy

- Safari borra el almacenamiento (IndexedDB) de un sitio que no abres en 7 días, **salvo que la app esté instalada en la pantalla de inicio**.
- Abierta como archivo, la app no tiene dirección fija ni puede funcionar offline con service worker.
- Los datos van atados a la dirección exacta. La pestaña de Safari y el ícono de inicio guardan **por separado**.

## Qué se añadió

| Archivo | Para qué |
|---|---|
| `manifest.webmanifest` | Nombre, ícono y modo pantalla completa al instalar |
| `sw.js` | Guarda la app en el teléfono para abrirla sin conexión |
| `icon-192.png`, `icon-512.png`, `apple-touch-icon.png` | Ícono de inicio |
| `index.html` | Redirige la dirección raíz a `workout.html` |
| `Dockerfile`, `server/` | Servidor para Railway (Node, sin dependencias): sirve la app, HTML y `sw.js` sin caché, y guarda una copia de tus datos en SQLite |
| `upload.html` | Copia de emergencia: ver cuántos registros tiene el servidor y descargarlos (o subir un respaldo antiguo) |
| `workout.html` | Registra el service worker, pide almacenamiento persistente (`navigator.storage.persist`) y muestra el estado en ⚙ → *Data & backup* |

Probado en Chromium: la app se instala en caché y recarga sin conexión, sin errores. No se pudo probar en WebKit/Safari aquí; la prueba real es tu iPhone.

## Pasos (una vez)

2. **Publica en Railway.** El `Dockerfile` ya está listo. Antes del primer despliegue, en el servicio: **Volumes → Add volume** montado en `/data` (sin volumen, la base de datos se borra en cada despliegue) y **Variables → `SYNC_TOKEN`** con una clave larga y secreta (guárdala en tu gestor de contraseñas). En Railway: New Project → Deploy from GitHub repo (o `railway up` desde la carpeta). Luego en el servicio: Settings → Networking → **Generate Domain**. Esa URL `…up.railway.app` es la definitiva: no borres el servicio ni cambies el dominio.
3. En el iPhone, abre la URL en **Safari** → Compartir → **Agregar a inicio**.
4. Abre la app **desde el ícono** (no desde Safari).
5. Dentro de esa app: ⚙ → *Sync with server* → pega tu `SYNC_TOKEN`: baja todo lo que ya está en el servidor.
6. En ⚙ revisa la línea de estado. Debe decir `Storage: persistent ✓ · Home Screen app ✓`.
7. Pon el iPhone en modo avión y abre la app: debe cargar igual.

## Al actualizar la app

- Vuelve a desplegar en el mismo servicio de Railway. **Nunca cambies la URL**: otra dirección = datos vacíos.
- Sube el número de `VERSION` en `sw.js` (`v1` → `v2`) si cambias íconos o el manifest.
- La app instalada toma el `workout.html` nuevo la próxima vez que la abras con conexión.

## Sincronización con el servidor

1. En la app: ⚙ → *Sync with server* → pega tu `SYNC_TOKEN` → **Save**. Solo una vez por dispositivo.
2. Desde ahí la app guarda en el teléfono y sube los cambios sola cuando hay conexión; sin conexión los guarda y los sube al volver. En ⚙ ves *Synced ✓ hh:mm* o cuántos cambios quedan pendientes.
3. En otro dispositivo, pega el mismo token y baja todo.
4. En Railway, pestaña *Backups* del volumen: activa copias diaria y semanal.

## Lo que esto no resuelve

- Si borras el ícono de inicio, iOS borra los datos del teléfono, pero el servidor los conserva: vuelve a instalar y pega el token.
- El respaldo manual (Export/Import) ya no existe en la app; la copia de seguridad es el servidor más los backups del volumen en Railway. `/upload.html` → *Descargar copia del servidor* da un archivo si alguna vez lo necesitas.
- La sincronización corre con la app abierta (iOS no permite sincronizar en segundo plano).
