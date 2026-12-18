# Conectar Claude (Duet, claude.ai, Claude Code) a Recomp 4·D

El servidor expone un conector MCP remoto en `/mcp`. Claude puede ver tus series,
peso/cintura, proteína, cardio y comidas. Lo único que puede escribir es el **registro
de comidas**: le dices qué comiste, calcula kcal, proteína, carbohidratos y grasas, y lo
anota (`log_meal`). Las comidas aparecen en Habits → Nutrition al sincronizar, y la
proteína del día pasa a ser la suma de esas comidas.

URL del conector: `https://workout-app-production-d778dca0.up.railway.app/mcp`

## Claude Duet / claude.ai (una sola vez)

Duet usa los conectores de tu cuenta de Claude, así que se agrega en claude.ai:

1. claude.ai → **Customize → Connectors → Add custom connector**.
2. Nombre: `Recomp 4·D`. URL: la de arriba.
3. Autenticación: deja lo que detecte (OAuth, *Register automatically*). No hace falta Client ID.
4. **Add** → **Connect**. Se abre una página "Conectar Recomp 4·D": pega tu `SYNC_TOKEN` y pulsa **Permitir**.
5. En Duet, revisa que el conector esté activado.

La sesión dura 90 días y se renueva sola mientras se use. Para cortar el acceso: quita el
conector en claude.ai. Para cortar todo: cambia `SYNC_TOKEN` en Railway (también tendrás
que actualizarlo en la app).

## Claude Code

```sh
claude mcp add --transport http recomp https://workout-app-production-d778dca0.up.railway.app/mcp \
  --header "Authorization: Bearer $SYNC_TOKEN"
```

## Herramientas

| Herramienta | Qué devuelve |
| --- | --- |
| `get_overview` | Ciclo, último entreno, último peso y cintura, proteína de hoy vs meta |
| `get_workouts` | Sesiones por fecha con ejercicios y series (por defecto 14 días) |
| `list_exercises` | Ejercicios registrados, nº de sesiones y última fecha |
| `get_exercise_history` | Historial de un ejercicio con e1RM (Epley) |
| `get_body_metrics` | Peso y cintura, más promedios semanales |
| `get_protein` | Gramos por día, meta y días cumplidos |
| `get_cardio` | Sesiones de cardio con minutos, kcal y totales |
| `get_nutrition` | Comidas por día con kcal, proteína, carbohidratos, grasas y totales |
| `log_meal` ✍️ | Anota una comida (fecha local, nombre, macros y desglose opcional) |
| `delete_meal` ✍️ | Quita una comida por id (para corregir) |

Los datos salen de la base del servidor: solo aparece lo que la app ya sincronizó.

## Notas técnicas

- Transporte Streamable HTTP sin estado (solo `POST /mcp`, respuestas JSON).
- OAuth 2.1: `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`,
  registro dinámico (`/oauth/register`), código + PKCE S256, refresh tokens rotativos.
  Tokens guardados con hash en SQLite. Máx. 10 intentos de token fallidos cada 15 min.
- `PUBLIC_URL` (opcional) fija la URL pública si el proxy no envía `X-Forwarded-Proto/Host`.
