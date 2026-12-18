# Recomp 4·D — Relay para Claude Code

Lee esto completo antes de tocar código. Viene de una sesión larga de chat donde la app se construyó de forma incremental dentro de un solo archivo HTML. El objetivo ahora es llevarla a un proyecto serio sin perder nada de lo decidido.

## 1. Qué es

App personal de entrenamiento para **un solo usuario (Jorge)**, usada en **Safari de iPhone**, pensada para funcionar **offline**. Combina guía de rutina, registro de series, timer (descanso e intervalos), y seguimiento de adherencia y progreso.

Jorge se comunica en español y quiere respuestas directas y concisas. La interfaz de la app está en inglés (en-AU).

## 2. Archivos que recibes

| Archivo | Qué es |
|---|---|
| `workout.html` | La app completa (1.369 líneas, ~128 KB). HTML + CSS + JS en un archivo. Es la fuente de verdad del comportamiento actual. |
| `program.json` | Programa: meta, zonas HR, 26 ejercicios base, grupos, sesiones A–D, fases M1–M3 (el vocabulario C1 se eliminó del HTML). Está embebido en el HTML como `const PROGRAM`. |
| `specs/equivalences-v2.json` | Catálogo de equivalencias: `baseType`, `equivalents`, `newExercises` (28 fichas). Embebido como `const EQUIV`. |
| `specs/swap-and-add-exercises.md` | Spec funcional validada por Jorge (reglas RN1–RN12, Gherkin). La parte de swap ya no aplica. |
| `specs/equivalence-catalog.md` | Razonamiento del catálogo por patrón de movimiento. |
| `specs/use-cases.md` | Los 46 casos de uso en 11 áreas. Úsalo como checklist de regresión. |
| `gym-timer.html` | Primer prototipo del timer. Obsoleto; solo referencia. |

## 3. Estado real de verificación (importante)

**Nada de esto se probó en un navegador real desde la sesión que lo construyó.** Las únicas comprobaciones fueron `node --check` sobre el JS extraído y simulaciones de lógica aislada. Jorge sí lo probó a mano en PC y iPhone y confirmó que funcionan: timer, pestaña Circuit, scroll del panel de circuito. El resto de los 46 casos de uso no tiene confirmación.

El archivo se editó con reemplazos de texto sucesivos, y eso ya rompió cosas una vez: una edición borró la etiqueta de apertura de `#cfgRest` y tumbó todo el timer (`tHideCfg` lanzaba TypeError). Asume que puede haber más daños de ese tipo. **Primer trabajo: cargar la app en un navegador real y recorrer `specs/use-cases.md`.**

## 4. Modelo de datos

IndexedDB: base `recompLog`, versión `1`, store `logs` (keyPath `id`, índice `byKey` sobre `key`). Hay un `Map` en memoria como respaldo cuando IndexedDB no está disponible.

Tipos de registro, todos en el mismo store:

| Tipo | `key` | `id` | Campos |
|---|---|---|---|
| Fuerza | `{ciclo}:{fase}:{sesión}:{exId}` | `key:{fecha}` | `type` (`weight`/`amrap`/`time`), `sets[]` (`{w,r}`, `{r}` o `{sec}`), `unit` (kg/lb, solo weight), `date`, `ts` |
| Fuerza con peso corporal (`BW_LOAD` en `logic.ts`: dominadas, fondos, flexiones, remo invertido, elevaciones colgado…) | igual que fuerza | igual que fuerza | `type: 'bw'`, `sets[]` = `{m, r, w?}` con `m` = `bw` (peso corporal), `band` (banda, asistencia desconocida), `machine` (`w` = kg de asistencia), `add` (`w` = lastre); `unit`, `updatedAt` |
| Ejercicio agregado | `add:` + lo anterior | `key:{fecha}` | igual que fuerza |
| Cardio (pestaña Cardio) | `cardio:log` | `cardio:log:{uuid}` (varios por día) | `modality` (`treadmill`/`bike`/`burpees`, ver `web/src/lib/cardio.ts`), `fields` (según modalidad: `min`, `km`, `speed`, `incline`, `vmax`, `watts`, `intensity`, `reps`, `peakHr`), `bwKg`, `kcal`, `kcalEst`, `kcalSrc` (`est`/`device`), `updatedAt` |
| Cardio de circuito | `cardio:circuit:{ciclo}:{fase}:{sesión}` | `key:{fecha}` | `fields` (`min`, `modality` = nombre del circuito) |
| Cuerpo | `body` | `body:{fecha}` | `m` (`bw`, `waist`, `chest`, `hips`, `arm`, `thigh`), `bwUnit` |
| Ajustes | `__settings__`, `__swaps__`, `__adds__`, `__units__`, `__bwunit__`, `__timers__`, `__circuits__` | igual que key | `map` o valor suelto |

- `ciclo` es una etiqueta de trimestre editable (por defecto `AAAA-Qn`), para que M1–M3 de un trimestre no se mezclen con los del siguiente.
- La fecha es **local** (`localDS`), no UTC: Jorge vive en Queensland y UTC corría los entrenamientos de madrugada al día anterior.
- Swaps y agregados se guardan con clave `{fecha}:{fase}:{sesión}`, así que se reinician solos al día siguiente.

Formato de respaldo exportado: `{app:'recomp4d', schema:1, exportedAt, cycle, logs:[...]}`.

**Jorge puede tener datos reales en su iPhone.** Cualquier cambio de esquema necesita migración en `onupgradeneeded`, y el import debe seguir aceptando respaldos `schema:1`.

## 5. Decisiones tomadas por Jorge (no reabrir sin preguntarle)

- Un archivo, offline, sin dependencias externas en runtime.
- No usar los GIF del repo `hasaneyldrm/exercises-dataset`: son © Gym visual y exigen licencia propia.
- Íconos SVG **por equipamiento** (barra, mancuerna, kettlebell, máquina, peso corporal, cardio), no ilustraciones del movimiento.
- Videos de técnica = enlaces `<a target="_blank">` a búsquedas de YouTube. No usar `window.open` (iOS lo bloquea).
- **Guardar:** nunca se guarda una serie vacía ni una sesión en blanco.
- **Unidades:** toggle kg/lb por ejercicio, guardado con cada registro. No se convierte entre unidades.
- **Swap:** eliminado (dic 2026, pedido de Jorge). Desde la fase 5 la app ya no lee `__swaps__`.
- **Agregar ejercicio:** va al final, híbrido (sugerencias equivalentes + "ver todos los grupos"), prescripción por defecto según fase × compuesto/aislamiento, se puede eliminar, **no cuenta en la adherencia**. Al volver otro día siempre se ven los 6 base.
- **Adherencia de fuerza:** % del plan ejecutado por día (ejercicios registrados ÷ prescritos), sesión inferida automáticamente de las claves. Solo lectura.
- **Navegación inferior:** Strength (sesiones), Cardio, Habits (adherencia), Progress (gráficas + peso/medidas). Ajustes en el engranaje.
- **Cardio:** registro aparte (pestaña propia). Se elige la modalidad primero y el formulario se adapta. Calorías estimadas: cinta = ecuación ACSM caminar/correr (velocidad + inclinación); bici = ACSM con vatios, o MET 4.8/6.8/8.8 según esfuerzo; burpees = MET 8.0. Usa el último peso corporal registrado (o el que se escriba). Si se escribe el kcal de la máquina, ese manda. No infla la adherencia de fuerza.
- **Circuitos:** eliminados (ver §15).
- **Respaldo:** export por hoja de compartir de iOS (Web Share API con archivo) con descarga como alternativa. No existe forma de subir directo a Google Drive desde una web.

## 6. Defectos y huecos conocidos

1. **El respaldo no incluye ajustes.** `exportBackup` filtra todo `id` que empiece por `__`, así que timers guardados, circuitos propios, unidades por ejercicio y swaps no viajan en el respaldo. Solo se restaura el ciclo.
2. **El cardio del día toma el máximo, no la suma.** `computeCardioDay` se queda con el registro de más minutos; cardio manual + circuito el mismo día no se suman.
3. **Un segundo circuito el mismo día sobrescribe el primero** (mismo `id` por sesión y fecha). Igual pasa con guardar dos veces un ejercicio el mismo día.
4. **"Finalizar" cuenta el tiempo en pausa** como minutos de cardio (usa reloj de pared desde el inicio).
5. **El selector del dashboard solo lista ejercicios base de peso.** Las alternativas hechas por swap o agregadas tienen datos pero no aparecen en el selector.
6. **Las gráficas mezclan unidades** si Jorge cambia kg↔lb a mitad del historial de un ejercicio.
7. **El modo Intervals conserva sets / set rest / cooldown**; el de circuito no. Inconsistencia a confirmar con Jorge.
8. **No hay service worker ni manifest.** "Agregar a inicio" depende de dónde se sirva el archivo; ver punto 7.
9. Código muerto probable: `logKey` (reemplazado por `recKey`), CSS `.ex-num`, claves de swap del esquema anterior.
10. El e1RM (Epley) infla por encima de ~12 reps; sirve como tendencia, no como 1RM real.

## 7. El problema de fondo: distribución y persistencia

Esto no quedó resuelto y es lo que más pesa para "hacerlo en serio":

- IndexedDB está atada al origen. Si la app se abre desde otra ruta o URL, no ve los datos anteriores.
- Abierta como archivo local en iOS no hay un origen estable ni garantía de persistencia; Safari puede purgar almacenamiento de sitios sin uso.
- Sin service worker, offline solo funciona mientras el archivo esté a mano.

Lo que hay que verificar en el iPhone de Jorge antes de diseñar nada: comportamiento real de IndexedDB, Wake Lock y Web Share con archivos, tanto en Safari como en modo standalone.

## 8. Propuesta de primera fase (recomendación, no decisión de Jorge)

Qué significa "más en serio" no está definido. Pregúntale antes de elegir stack. Preguntas abiertas:

- ¿Sigue siendo solo para él, o para más gente?
- ¿Hosting en una URL fija (GitHub Pages / Netlify) o sigue siendo un archivo?
- ¿Quiere sincronización entre dispositivos, o basta con respaldo manual?
- ¿Mantener sets/cooldown en Intervals?

Sugerencia de orden si confirma que sigue siendo personal y offline:

1. Repo git con `workout.html` tal cual como línea base.
2. Tests de navegador (Playwright, WebKit) que cubran los 46 casos de uso **antes** de refactorizar.
3. Separar en módulos con build a un solo archivo: datos (`program.json`, equivalencias, circuitos) fuera del código; storage, timer, render, dashboard por separado.
4. PWA: manifest + service worker, origen estable.
5. Arreglar la sección 6 empezando por 1, 2 y 3 (pérdida o distorsión de datos).
6. Tracking por semana (W1–W4) del mesociclo: Jorge lo vio como siguiente paso y quedó pendiente.

## 9. Mapa rápido del código actual

- Render: `renderPhases`, `renderTabs`, `renderContent`, `cardHtml`
- Registro: `toggleLog`, `buildLog`, `saveSets`, `loadLast`, `recKey`, `exType`
- Agregar: `effEx` (solo lectura de swaps antiguos), `effectiveIdsExcept`, `addExercise`, `makeAdded`, `defaultRx`, `removeAdd`
- Timer: `TC`, `buildQueue`, `startPhase`, `loop`, `finish`, `tStart`, `tPause`, `tReset`, `tHideCfg`, `openTimerRest`
- Circuitos: `CIRCUIT_MOVES`, `CIRCUITS`, `CIRCUIT_CATS`, `selectCircuit`, `saveCircuit`, `restartRest`, `endCircuitNow`, `logCircuitCardio`
- Adherencia: `computeDayPct`, `computeCardioDay`, `renderGrid`, `showHabit`
- Dashboard: `strengthByExercise`, `e1rm`, `svgLine`, `drawLift`, `drawBody`, `saveBody`
- Datos: `openDB`, `saveLog`, `getLogs`, `allRecords`, `exportBackup`, `importBackup`
- Catálogo: `mergeExtras` (calistenia), `mergeEquiv` (28 fichas), `mergeCircuitMoves`, `EQUIP_MAP`, `ICON_SVG`

## 10. Tests (fase 1)

Playwright en `tests/`: carga sin errores, registrar series (y que el 2.º guardado del día reemplaza), guardado vacío, cardio, cuerpo, adherencia, timer, export → import en instalación limpia, import de respaldo `schema:1` (`tests/fixtures/`), y recarga offline con service worker.

- `npm ci && npx playwright test` (proyectos `iphone-webkit` y `chromium`). Sin WebKit instalado: `npx playwright test --project=chromium`.
- GitHub Actions (`.github/workflows/tests.yml`) corre ambos en cada PR y push a `main`.
- La prueba offline se salta en WebKit (Playwright en Linux no da service workers fiables); confirmarla en el iPhone.

## 11. Servidor (fase 2)

`server/server.js` (Node ≥ 22.13, sin dependencias: `node:http` + `node:sqlite`) reemplaza a Caddy. Sirve solo una lista fija de archivos de la app y una API:

| Ruta | Qué hace |
|---|---|
| `GET /api/health` | Sin token. `{ok, sync}` |
| `POST /api/import` | Respaldo `schema:1` completo → upsert |
| `GET /api/changes?since=N` / `POST /api/changes {records}` | Feed por cursor `seq` y subida por lotes (para la fase 3) |
| `GET /api/export` | Todo en formato respaldo `schema:1` |
| `GET /api/stats` | Conteo y último cambio |

- Auth: `Authorization: Bearer $SYNC_TOKEN`. Sin `SYNC_TOKEN` la API responde 503 y la app se sirve igual.
- Datos: `DATA_DIR` o el volumen de Railway (`RAILWAY_VOLUME_MOUNT_PATH`), archivo `recomp.db`. Tabla `records(id, key, updated_at, seq, data JSON)`: el mismo registro que en IndexedDB.
- Conflictos: gana la última escritura por `id`, según `updatedAt` del registro (o `ts`). Una copia más vieja no pisa una más nueva.
- `upload.html`: subir respaldo / ver estado / descargar copia del servidor, sin tocar `workout.html`.
- Tests: `npm run test:server` (node:test) y los de Playwright ya corren contra este servidor. CI construye la imagen Docker y prueba que los datos sobreviven a un reinicio con volumen.

## 12. Frontend: Svelte 5 + componentes tipo shadcn (2026-12)

Jorge eligió Svelte 5 + shadcn-svelte. La interfaz se portó completa del HTML único a componentes, **con el mismo modelo de datos** (IndexedDB `recompLog` v1, mismas claves y registros `__*`), así que los datos del iPhone se leen tal cual.

- Stack: Vite 8, Svelte 5 (runes), TypeScript, Tailwind CSS v4, bits-ui (primitivas de shadcn-svelte), iconos `@lucide/svelte`.
- Código en `web/`: `src/lib/` (datos y lógica: `db.ts`, `catalog.ts`, `logic.ts`, `state.svelte.ts`, `timer.svelte.ts`, `backup.ts`), `src/lib/components/ui/` (Button, Card, Input, Label, Badge, Tabs, Sheet, ToggleGroup, NativeSelect), `src/components/` (pantallas). Datos del programa en `src/lib/data/` (extraídos del HTML original).
- `npm run dev` (Vite), `npm run build` → `dist/`, que es lo que sirve `server/server.js`. `npm run check` = svelte-check.
- Componentes `ui/`: escritos a mano siguiendo los patrones de shadcn-svelte, porque el registro shadcn-svelte.com estaba bloqueado en el entorno. `components.json` ya está, así que `npx shadcn-svelte@latest add <componente>` funciona donde haya red.
- La versión anterior (`/classic.html`) se eliminó en la fase 5 (ver §16).
- Los tests de Playwright son los mismos de la fase 1 (más 3 nuevos: circuito, agregar ejercicio, classic). Los selectores (`#gearBtn`, `.ex`, `.logbtn`, `.setrow .w`…) se mantuvieron a propósito para probar paridad.
- Tamaño: ~100 KB gzip de JS (antes ~35 KB en el HTML); queda en caché offline por el service worker (`sw.js` v2 ahora cachea los assets con hash al primer uso).

## 13. Ajustes de recomposición al programa (2026-12-11)

Cambios en `web/src/lib/data/program.json` , a partir de una revisión del programa:

- **Piernas 2×/semana:** la sesión D (7 ejercicios) añade sentadilla búlgara 3 series y hip thrust 3 series; baja el press inclinado de 4 a 3 series y quita remo con mancuerna y press sentado con mancuernas.
- **Isquios y glúteos:** en C, el peso muerto rumano (3 series) sustituye a las zancadas; hip thrust en D. Nuevos ejercicios base: `rdl`, `bulgarian-split-squat`, `hip-thrust` (los dos primeros pasan de `equiv.json` al programa).
- **M3 menos pesada:** press banca, peso muerto, dominadas y sentadilla a 4–6 reps con RIR 1 (antes 2–5 a RIR 0–1).
- **Más zona 2:** LISS de A y B pasa a 25–30 min (después de entrenar o en día de descanso) y se añade la meta de 8.000–10.000 pasos diarios a los principios.
- **Deltoide lateral:** elevaciones laterales 3 series en A + 3 en D = 6 por semana.

Volumen semanal aproximado: pecho 16, espalda 14 (+ peso muerto), cuádriceps 10 en 2 días, isquios/glúteos 9 directas (+ peso muerto). Jorge empieza de cero, así que no hay registros que migrar.

## 14. Calistenia primero (2026-12-11)

Jorge quiere priorizar la calistenia; es principiante pero hace fondos 4×7–10 y dominadas 4×4–6 sin asistencia.

- **A:** fondos 4 series como principal (M1 7–10, M2 6–8, M3 5–7); banca baja a 3 series; flexiones 3×10–15 reemplazan al press inclinado.
- **B:** dominadas 4 series como principal (M1/M2 4–6, M3 3–5), antes del peso muerto; remo invertido 3×8–12 reemplaza al remo Pendlay.
- **C:** piernas sin cambios; elevación de rodillas colgado reemplaza a la rueda abdominal.
- **D:** abre con bloque de técnica (pino contra la pared y hollow hold, holds cortos), luego superserie dominadas + fondos AMRAP @ RIR 1; sale el jalón al pecho. 8 ejercicios.
- Progresión: completar el rango con peso corporal → lastre de 2,5 kg; si no llega, terminar las series con banda o máquina.
- **Registro:** cada serie de un ejercicio `bw` lleva su modo (ver §4). El progreso calcula e1RM con peso corporal ± carga (peso corporal del registro `body` más cercano anterior a la fecha) y muestra repeticiones totales por sesión; las series con banda solo cuentan repeticiones.

## 15. Timer simplificado (2026-12-11)

Jorge pidió dejar el timer solo con **Rest** e **Intervals**: Circuit se parece demasiado a Intervals y EMOM no lo usa.

- Fuera los modos EMOM y Circuit, con todo lo suyo: biblioteca de circuitos (`CIRCUITS`, `CIRCUIT_MOVES`, `CIRCUIT_CATS`), circuitos propios (`__circuits__`), "Reiniciar descanso", "Finalizar" y el registro automático `cardio:circuit:…`.
- Fuera el botón "Rest Ns" de cada tarjeta de ejercicio. El descanso se usa desde el botón Timer (chips 30 s a 3 min). La prescripción sigue mostrando el descanso recomendado en la línea de series.
- **HIIT:** en Intervals hay un preset "HIIT · 30s / 30s × 10" (sesión D). Si se corre sin tocar los valores y termina, guarda solo un registro de Cardio con modalidad `hiit` (minutos de trabajo + descanso, kcal estimadas con MET 8.0). Si se cambia cualquier valor, o se hace Reset antes del final, no guarda nada. La modalidad HIIT también aparece en la pestaña Cardio para anotarla a mano.


## 13. Sincronización automática (fase 3)

`web/src/lib/sync.svelte.ts`. IndexedDB sigue siendo lo que lee la UI (offline primero); el servidor es la copia compartida.

- Cada `app.save()` sella el registro con `updatedAt` y mete su `id` en una cola (`localStorage`). La cola se sube a `POST /api/changes` ~1 s después de guardar.
- Bajada: `GET /api/changes?since=<cursor>`; se aplica un registro remoto solo si es más nuevo que el local (gana la última escritura por `id`, igual que en el servidor) y no hay una edición local pendiente de ese `id`. Si llegan cambios, se recargan los ajustes y la vista (`app.load(false)`, sin cambiar la sesión abierta).
- Cuándo: al abrir la app, tras cada guardado, al volver la conexión (`online`), al volver a primer plano y cada 60 s con la app visible. iOS no tiene Background Sync: con la app cerrada no sincroniza.
- Token: se pega una vez en ⚙ → *Sync with server* (queda en `localStorage`). La primera vez sube todos los registros locales. Estado visible en ⚙: *Synced ✓ hh:mm*, *Offline… N pending*, *Wrong token*.
- Import de respaldo también encola lo importado.
- No hay borrados de registros en la app (quitar una serie reescribe el registro), así que no hacen falta "tombstones". Si se agregan borrados, habrá que añadirlos.
- Tests: `tests/sync.spec.js` (dos dispositivos, la edición más nueva gana, offline → se pone al día, token incorrecto).

## 14. Sin respaldo manual (fase 4)

Jorge confirmó la sync en su iPhone (2026-12-11) y se quitó *Export/Import backup* de ⚙ (`backup.ts` y `tests/backup.spec.js` eliminados).

- Copia de seguridad = servidor (SQLite en el volumen) + backups del volumen en Railway.
- Emergencia: `/upload.html` (descargar copia del servidor en formato `schema:1`, o subir un respaldo antiguo) y `GET /api/export`.

## 16. Limpieza (fase 5, 2026-12-11)

- Se eliminó `web/public/classic.html` (la app de un solo archivo, con sus copias embebidas de PROGRAM y EQUIV). La única fuente del programa es `web/src/lib/data/` (`program.json`, `equiv.json`, `catalog-raw.ts`).
- `/classic.html` responde 301 → `/workout.html` para enlaces viejos.
- Código muerto quitado: lectura de `__swaps__` (`app.swaps`, `effEx`) y la insignia *swap* de `ExerciseCard`. El selector de Progress ahora dice *Extras*.
- El modelo de datos no cambió (IndexedDB `recompLog` v1, mismas claves), así que la sync y el servidor siguen igual.
