# AGENTS.md — Warframe Autobuild

Guía de trabajo para agentes (y para mí) en este repositorio. Se actualiza conforme evoluciona el proyecto.

## Proyecto
- SPA local para consultar armas de Warframe y optimizar builds de mods contra un enemigo configurable.
- Stack (tomado de `Diamond_Scorer` en lo que aplica): **React 19 + TypeScript + Vite 8 + Tailwind CSS 4 + React Router 7**, con **Vitest** y **Playwright/axe-core**.
- Sin backend: no hay Supabase, Dexie ni TanStack Query. Todo se calcula en el navegador.
- Motores: `src/engines/sim.ts` (modelo analítico + Monte Carlo), `src/engines/fight.ts` (combate/engage), `src/engines/enemy.ts` (escalado). Lógica de build: `src/lib/build/model.ts` y `src/lib/build/state.ts`.
- Datos: `src/data/*.json` (armas, mods, arcanos, enemigos, Incarnon) importados desde `src/data/index.ts`.
- Páginas: `src/pages/` (`HomePage`, `WeaponsPage`, `WeaponDetailPage`, `BuildPage`).
- UI: tema único Warframe inspirado en `warframe.com/en` (ver ADR 0002), sin selector claro/oscuro. Tokens y componentes en `src/index.css`; recursos visuales locales en `public/images/`.
- Repo git en `warframe-autobuild/`. `warframe-autobuild.zip` se deja **sin trackear**.

## Comandos
```bash
npm install
npm run dev          # Vite en http://localhost:5176/
npm run dev:clean    # limpia caché de Vite y arranca
npm run typecheck
npm test             # Vitest
npm run test:e2e     # Playwright (chromium + mobile)
npm run build
npm run preview      # http://localhost:5177/
npm run verify       # typecheck + test + e2e + build
```

## Convenciones de trabajo
- Verificar mods **uno por uno** cuando el usuario lo pida; reportar qué campos están modelados y cuáles no.
- `modeled: false` marca mods/utilidades no puntuados por el autobuild.
- `requiresTrigger` filtra mods por el trigger del arma (coincidencia por inclusión).
- Mantener `todo.md` actualizado con brechas de modelado y features; `tasks/todo.md` es el seguimiento de la migración.
- Documentar decisiones de arquitectura en `docs/adr/` y vocabulario en `GLOSSARY.md`.
- Commits locales en español/inglés descriptivos, uno por cambio lógico; no commitear `warframe-autobuild.zip`.
- Las skills relevantes de `Diamond_Scorer` se leen antes de tocar código: `grill-with-docs`, `planning-and-task-breakdown`, `vercel-react-best-practices`, `web-design-guidelines`, `ui-ux-pro-max`, `codebase-design`, `verification-before-completion`, `humanizer` para prosa y `qa-checklist` adaptada.

## Estilo de trabajo del agente (preferencias del usuario)
- Explicar en español, claro y directo, sin jerga innecesaria.
- Cambios mínimos y enfocados; no refactorizar de más.
- Documentar lo hecho y lo pendiente.
- Cuando el usuario pregunta "verifica", revisar código real antes de responder.
- Si hay cambios manuales del usuario, revisarlos y documentarlos antes de tocar.
- Reportar errores de caché/navegador cuando el código está correcto pero no se ve.
- **Al inicio de cada tarea, leer este AGENTS.md** para recordar convenciones, errores conocidos y soluciones.

## Errores conocidos y soluciones (recordar siempre)
- **PowerShell no soporta `&&`** como separador de comandos. Usar comandos separados o `;`.
- **PowerShell no tiene `grep`, `head`, `sed`, `wc`**. Usar `Select-String`, `Select-Object`, `Get-Content`.
- **Edit falla por indentación/espacios**: el `oldString` debe coincidir exactamente, incluyendo espacios. Si falla, acortar el match a una línea única o usar menos contexto.
- **Edit falla por caracteres especiales** (×, acentos): reemplazar por ASCII equivalente o buscar el substring exacto.
- **Caché del navegador**: Vite sirve el código nuevo en desarrollo; si no aparece, usar `npm run dev:clean` o recargar forzado. Los datos ya no llevan `?v=N`. Los redirects de `.html` son rutas de React Router en `src/App.tsx` (no archivos en `public/`), para que no choquen con `/weapons`, `/detail` y `/build` en GitHub Pages.
- **Despliegue**: el build (`scripts/make-pages.mjs`) genera `dist/404.html` (fallback SPA) y `dist/.nojekyll`. El sitio público está en https://enddox.github.io/ (repo de despliegue `Enddox/Enddox.github.io`); el código fuente está en `Enddox/warframe-autobuild` (`origin`). No hay archivos `.html` legacy en `public/`.
- **`file://` ya no sirve**: la app usa módulos ES de Vite; ejecutar con `npm run dev` o `npm run preview` (o servir `dist/` con fallback de SPA).
- **`evaluateBuild` argumentos**: firma es `(base, mods, enemy, env, goal, opts)` — 6 args. No cambiar el orden.
- **Wiki links (obligatorio):** todo lo que se añada a la webapp debe guardar su enlace a la WARFRAME Wiki en los datos: armas (`Wiki` en cada fila de `*_weapons.json`), mods/sets (`wiki` en `mods.json`), arcanos (`wiki` en `arcanes.json`), facciones (`wiki` y `wikiDamage` en `enemies.json`). Las páginas compartidas van en `src/data/wiki.json` (`WIKI_DATA`). Ejecuta `node scripts/add-wiki-links.mjs` tras refrescar datos y muestra el enlace en la UI correspondiente. Páginas especiales: `Vinquibus (Primary|Melee)` → `Vinquibus`; `Dark Split-Sword (...)` → `Dark_Split-Sword`; `Hell’s Chamber` → `Hell's_Chamber`. `Neutralyst` no tiene página propia (enlace a `Factions`).
- **Forced mods**: los mods forzados se excluyen de `ctx.lib` y se deduplican (no pueden aparecer dos veces ni el optimizador volver a elegirlos); `optimize` limita los elementos libres y subconjuntos por `slotsFree = SLOT_COUNT - fixed.length` (`maxFreeEl = Math.min(maxEl, slotsFree)`), así que nunca añade mods de más cuando los 8 slots están forzados. El máximo es 8, o 7 con Riven activo (el Riven ocupa un slot). `cacheKey` incluye `forcedMods` y `exilus`; el toggle Force mods se mantiene apagado tras Simular. UI: `ModSelect` (combobox con búsqueda por nombre, teclado y botón ×) en `src/components/ModSelect.tsx`, opciones filtradas para no repetir mods.
- **Manual Simular button**: `BuildPage` mantiene `pending`; los controles solo actualizan estado/URL y el botón flotante `#simBtn` ejecuta la build. El resultado mostrado usa el último snapshot calculado; no recalcular en cada cambio de control. Durante `loading`, `#simBtn` se deshabilita, muestra `Cargando...` y `aria-busy="true"`; `MIN_LOADING_MS` (400 ms) garantiza que el mensaje se vea aunque el cálculo sea instantáneo (`finishTimer` + `runToken`), y al terminar vuelve a `Simular` con su color normal (clase `sim-float`; `pending` solo si hay cambios sin simular).
- **`TotalDamage` / `AvgShotDmg`**: `TotalDamage` es el daño **total por disparo** (incluye multishot); `BaseDamage` es por perdigón. Al modificar un ataque (p. ej. evoluciones Incarnon), recalcular `AvgShotDmg = TotalDamage × critEff` y limpiar derivados; si el daño plano se reparte proporcionalmente, escalar los tipos (`Impact`, `Puncture`, `Slash`, elementos…) para que sumen el nuevo `BaseDamage`.
- **Recarga de evoluciones Incarnon**: *Rapid Reinforcement* se suma de forma aditiva a los mods (`opts.evoRl`; `sim.configure` hace `b.rl += opts.evoRl`).
- **Estado >100%**: `configure()` usa `p = Math.max(0, sc)` y `lam = h * p`; `sim.ts`/`fight.ts` tiran `floor(p) + Bernoulli(frac(p))` procs por golpe.
- **E2E y switches**: el `<input>` de los switches está oculto; en Playwright hacer clic en el texto de la etiqueta (p. ej. `getByText('Advanced stats').click()`) en vez de `check()` directo. No hay selector de tema (`data-theme` no existe): la UI usa siempre el tema oscuro Warframe.
- **A11y**: `npm run test:e2e` incluye axe en `/`, `/weapons`, `/detail` y `/build`; no introducir contraste bajo en botones/pills ni quitar labels. Los enlaces dentro de párrafos (footer) deben ir en cian, subrayados y en negrita.
- **Chunk grande**: los JSON de armas van en el chunk principal (~200 KB gzip); es aceptable para herramienta local, no añadir warnings de build sin medición.

## Estado actual (resumen)
- Migración completa a React 19 + TypeScript + Vite + Tailwind 4 + React Router 7; archivos vanilla retirados. Los redirects legacy (`/build.html`, `/weapons.html`, `/detail.html`) son rutas de React Router en `src/App.tsx` y conservan la query.
- Rediseño visual completo al estilo `warframe.com/en` con tema único: header oscuro con logo y botones grunge, hero con imagen y logo, secciones con títulos Imbue, tarjetas rojas/doradas, paneles y tabla oscuros, footer `#18181c`. Eliminados el toggle de tema, `src/lib/theme.ts`, `data-theme` y el script de `index.html`. `e2e/smoke.e2e.ts` comprueba el tema único sin toggle.
- Páginas: Home, Weapon table, Weapon detail, Build, Model notes (`/info`) y Changelog (`/changelog`). Build conserva optimizador, búsqueda exhaustiva, Riven, mods forzados, arcanos, sets, Incarnon (Strun Wraith), gráfica y stats de simulación. Cambiar el modo de ataque no simula: espera al botón Simular.
- **Vesper 77**: pasiva de puntería (+40% daño crítico al apuntar, aditivo con mods de crítico vía `WEAPON_PASSIVES`/`opts.passive`) y augment exclusivo *Leaded Gas* (+300% Gas y +300% estado tras weak point hit) modelados. Ambos respetan «Count conditional mods»; *Leaded Gas* requiere `weak > 0`, vive en `pistol` con `requiresWeapon:'Vesper 77'` y `requiresWeakPoint:true`, y se aproxima a uptime completo (el DoT de Gas recibe el bonus). Otras pasivas de arma siguen sin modelar.
- Motor portado a `src/engines/` con fixture de paridad con la versión vanilla (`src/engines/__fixtures__/engine-parity.json`) y pruebas Vitest.
- Datos convertidos a `src/data/*.json`: 202 primarias, 157 secundarias, 264 melee (623 armas, 87 Incarnon); 11 arcanos (6 previos + 5 de Update 45; 8 modelados y 3 listados como no modelados); mods y sets (incluye Kinbound).
- **Update 45: Tau integrado** (ver `docs/update-45-tau.md`): daño y estado Tau, Bind/Marrow/Rend, combinación Tau+IPS con mods, rework IPS, Bore/+1 stack de Puncture, facciones nuevas, Haalvu corregido a Tau puro, mods y arcanos nuevos en la misma biblioteca/slots (sin modos separados por sistema).
- Estado >100% y daño plano de EVO2 modelados; detectado y corregido bug de `AvgShotDmg`/multishot doble.
- Pendiente de modelado: resto de Incarnon Genesis fuera de Strun Wraith (incluye carga/transformación/AoE), ~23 mods `verified: false`, munición máxima, más arcanos, Gladiator y topes de armadura por unidad. De U45 quedan sin modelar Secondary Dauntless, Primary Darkshot, Secondary Targe, Exploitation, Death Sender, Final Mercy y Point Attraction; Chipflip usa uptime medio y Melee Scourge asume combo <6x; curvas de escalado de Fornax Drowners/Sump Dazannah y apilado de los dos bonus Sentient de Kinbound pendientes de confirmar.
- Verificación actual: 43 tests Vitest; 54 E2E Chromium y móvil (smoke + axe, incluye `/info`, `/changelog`, modo de ataque manual, U45, Vesper 77/Leaded Gas, feedback `Cargando...` de Simular, forced mods con búsqueda/8 slots/sin duplicados, valores efectivos del set Kinbound y enlaces wiki); `npm run build` genera `dist/`.

## Historial de cambios recientes
- feat(ui): todos los ítems de `/info` enlazan a la wiki: arcanos modelados/sin modelar/fuera de la app, mods `modeled:false`, armas y facciones mencionadas, con `wiki.json.missingArcanes` para los 40 arcanos aún no añadidos; etiquetas `.info-tag-link` con ↗. `APP_VERSION` `2112260328`, tests actualizados.
- feat(data/ui): enlaces a la WARFRAME Wiki guardados en los datos: `Wiki` en las 1619 filas de armas (623 armas), `wiki` en 149 mods/7 sets/11 arcanos, `wiki` + `wikiDamage` en las 14 facciones y `src/data/wiki.json` con las 16 páginas compartidas (`WIKI_DATA`). Script reutilizable `scripts/add-wiki-links.mjs`; enlaces visibles en detalle de arma, ranuras/biblioteca de mods, arcanos, sets, facción y `/info`. `APP_VERSION` `2112260318`, tests `src/data/wiki.test.ts` y E2E nuevos.
- fix(ui): `fxText` muestra los valores efectivos del set Kinbound en las ranuras y la librería cuando ambos mods están equipados (+275% daño / +165% cadencia y x1.70 a Sentients por mod; con una sola pieza sigue mostrando +220%/+132% y x1.33). El cálculo ya aplicaba el set. `APP_VERSION` `2112260259`, test unitario y E2E nuevos.
- fix(build): corregidos los mods forzados. `cacheKey` ahora incluye `forcedMods` y `exilus` (el toggle Force mods ya no se reactivaba al simular ni volvían listas viejas); `optimize` limita subconjuntos/elementales libres a `slotsFree` (ya no añade mods extra ni oculta los forzados 7/8); `context` excluye los forzados de `lib` y deduplica (sin duplicados como Pistol Acuity); máximo 8 (7 con Riven) y `forcedParam` conserva huecos; nuevo `ModSelect` con búsqueda por nombre para cada slot forzado. `APP_VERSION` `2112260250`, tests unitarios/E2E y docs actualizados.
- feat(ui): el botón flotante `Simular` muestra `Cargando...` y se deshabilita mientras calcula (`MIN_LOADING_MS = 400` para que el mensaje no sea un parpadeo), con `aria-busy`; al terminar vuelve a `Simular` y a su color normal. `APP_VERSION` `2112260214`, changelog y E2E nuevos.
- feat(model): Vesper 77 suma su pasiva de puntería (+40% daño crítico al apuntar, aditivo con mods de crítico; sigue «Count conditional mods») y el augment exclusivo Leaded Gas (+300% daño Gas, +300% probabilidad de estado y +300% daño de estado Gas tras weak point hit; activo con `weak > 0` y condicionales, temporizador de 6 s aproximado a uptime completo). Nuevos flags `requiresWeapon`/`requiresWeakPoint`, `WEAPON_PASSIVES`/`opts.passive`, filtros en `context`/`forcedModOptions`/`applicable`; `/info`, Build, README/todo y changelog (`APP_VERSION` `2112260159`) actualizados; 4 tests Vitest y 1 E2E nuevos.
- docs(info): revisada la página completa `Arcane_Enhancement` de la wiki; `/info` añade «Arcanes not in the app yet» con los 40 arcanos de arma que faltan (16 primarios/longbow/shotgun, 12 secundarios, 12 melee). Confirmado que los 5 arcanos de arma de Update 45 ya están (2 modelados + 3 `modeled:false`). `APP_VERSION` pasa a `2112260129` con entrada en el changelog.
- feat(ui): arreglado el cambio de modo de ataque en Build (ya no lanza la simulación automáticamente; queda pendiente hasta pulsar Simular); añadida página `/changelog` con historial versionado (`DDMMYYHHmm`, `APP_VERSION` en `src/lib/changelog.ts`) accesible desde un icono de historial junto al de info en el header, enlace en el footer y badge de versión `v2112260105`; tests nuevos de regresión y axe para `/changelog`.
- feat(ui): símbolo de info en el header (y enlace «Model notes» en el footer) que abre `/info` (`ModelInfoPage`): explica qué está modelado, qué arcanos/mods/rasgos de armas/sistemas faltan y qué aproximaciones usa el motor; la lista de arcanos y mods sin modelar se genera desde los datos.
- chore(deploy): publicado en GitHub Pages en https://enddox.github.io/ (código en `Enddox/warframe-autobuild`, build desplegado en `Enddox/Enddox.github.io`). `npm run build` genera `dist/404.html` y `dist/.nojekyll`; los redirects legacy pasaron de archivos `public/*.html` a rutas de React Router en `src/App.tsx` para evitar el choque `/weapons` vs `weapons.html` en Pages.
- feat(data): Update 45: Tau — tipos Tau/Bind/Marrow/Rend; estado Tau (+10% status chance por stack, 10 stacks, 8 s); combinación Tau+IPS con mods; rework IPS en 9 mods existentes; Bore/+1 max Puncture stacks; mods nuevos (Sensate ×4, Focus Fire, Overkill, Crack Shot, Caustic ×4, Kinbound ×2 y 4 mods `modeled:false`); set Kinbound; 5 arcanos nuevos (Chipflip y Melee Scourge modelados; Dauntless/Darkshot/Targe `modeled:false`); facciones Fornax Drowners y Sump Dazannah; Haalvu corregido a Tau puro; UI/tests/docs actualizados (`docs/update-45-tau.md`, `update45.test.ts`).
- feat(ui): quita la sección «Field notes / Laws of UX» del inicio y el enlace a lawsofux del footer; la sección de herramientas pasa a «Arsenal tools» y se limpian sus estilos y datos.
- feat(ui): rediseño completo con el sistema visual de warframe.com/en y tema único Warframe (sin temas claro/oscuro). Assets locales en `public/images/`, fuentes Roboto + Imbue, header/hero/tarjetas/guías/footer nuevos, `Header`/`Footer`/`HomePage` reescritos, estilos de tabla/detalle/build adaptados, favicon propio, fix de enlaces del footer para axe y tests E2E actualizados (`tests single Warframe theme`). ADR 0002.
- data: actualización de armas desde los generadores de la wiki (`WarframeWeapons/generators`): 202 primarias, 157 secundarias y 264 melee (623 armas, 87 Incarnon); 453/285/881 filas. Nuevas armas: Rauta Prime, Vondar (primarias); Corecracker (secundaria); Dabormu, Rain & Shine, Vitrica Prime (melee). Nuevas filas de ataque de Artemis Bow/Prime y cambios reales en Artemis Bow/Prime (crítico de Concentrated Arrow Uncharged Headshot Explosion), Lanka (FireRate de `inf` a 1), Opticor/Opticor Vandal (ChargeTime de Quick Shot) e InternalName de Quassus Prime/Kuva Ghoulsaw. La wiki cambió la columna `ForcedProcs` HTML por `ForcedProcsPlainText` con «No forced procs» en todas las filas: se conservó el valor anterior como fallback cuando existía. Tests/fixtures/E2E actualizados a los nuevos conteos.
- feat: migración completa a React 19 + TypeScript + Vite + Tailwind 4 + React Router 7; datos a JSON, motores a `src/engines/`, lógica de build a `src/lib/build/`, páginas React y E2E Playwright/axe. Redirects legacy y documentación (`README`, `docs/model.md`, `GLOSSARY`, ADR).
- fix: Semi-Pistol Cannonade locks fire rate.
- fix: Galvanized Shot per-unique-type bonus.
- fix: include Puncture crit bonus in forced-proc crit chance.
- fix: evaluateBuild argument order (enemy/env/goal/opts) + T in env.
- feat: per-slot DPS contribution % in build UI.
- feat: Critical hits / s in weapons, detail, build comparison.
- fix: cache bust build.js?v=2.
- fix: Cascadia Overcharge multiplicativo (base crit × 3.0, no aditivo) en sim.js, data/arcanes.js y build.js.
- fix: Steel Path confirmado según la wiki (+100 niveles, salud ×2.5, escudo ×2.5, sin bonus de armadura) en todo.md.
- fix: Maim verificado según wiki (+120% Slash en rango 5, +20% por rango); `verified: false` → `true` en data/mods.js.
- fix: Razor Shot verificado según wiki (+90% Slash en rango 5, +15% por rango); `verified: false` → `true` en data/mods.js.
- fix: Bore verificado según wiki (+120% Puncture en rango 5, +20% por rango); `verified: false` → `true` en data/mods.js.
- fix: Errores conocidos de arcanos ya resueltos y removidos de AGENTS.md (arcFlatDps en fight.js, maxStacks de Cascadia Flare en build.js).
- feat: Akimbo Slip Shot arcano secundario agregado a data/arcanes.js (kind ammoEfficiency, +65% en rango 5, NOT MODELED - ammo no simulado). Exalted Weapons pendientes en todo.md.
- feat: Sistema de munición parcial - Ammo Efficiency modelado en sim.js (costo variable por disparo, cargador efectivo, menos recargas). build.js currentArcane y arcaneInfo actualizados. Akimbo Slip Shot marcado como modeled: true.
- feat: Forced mods (sección 6 en build.html) - hasta 8 mods forzados de la lista del arma, mínimo 1. El autobuild los incluye y llena los slots restantes, eligiendo el orden. Guardado en URL como `fm=`. Implementado en build.js y build.html.
- feat: Real-time stack tracking for Galvanized Shot/Crosshairs/Diffusion and Cascadia Flare in fight.js - all start at 0 stacks at fight start and accumulate during simulation. Heat procs refresh flareStacks (single shared 10s timer, all-or-nothing decay). Kills increment gsN/gdN; headshot-kills (via weakRate) increment gcN. Stack multipliers applied to direct damage, crit damage, and multishot in the hit path.
- feat: fightSim changedStats - tracks flareStacks, gsN, gcN, gdN, arcN, enS during simulation; returns only changed ones (max > min) with min and max in `changedStats` field of the result. The frontend 'Stats during simulation:' section shows "Arcano: maxStacks = Stat valorBuilt - maxSim" for each stat that varied (e.g. Secondary Enervate: 7 = Crit chance 10% - 17%), using friendly names.
- fix: Cascadia Flare 0.0% DPS - `engageOnce()` wasn't passing `flarePct` to `layerRates()` so the analytic engine never applied `cfg.arcFlarePct` (arcane showed 0% DPS). Now passes `cfg.arcFlarePct || 0` as 5th arg. Also `fightSim.hit()` used analytic `arcFlarePct` instead of real-time `flareNow(t) * cfg.arcFlare.per` for direct hits; now uses `flareNow()` like procs. Removed all `[Cascadia Flare debug]` console.log statements from sim.js and fight.js.
- fix: build.js stackstats shows friendly arcane/mod names (Cascadia Flare, Galvanized Shot/Crosshairs/Diffusion, Secondary Merciless/Enervate) instead of internal keys (flareStacks, gsN, gcN, gdN, arcN, enS).
- data: escopeta verificada contra la wiki: Hell's Chamber `ms` 0.9 → 1.2 (+120%), añadidos Primed Point Blank (`dmg` 1.65, `excludes` mutuo con Point Blank) y Vigilante Armaments (`ms` 0.6, set Vigilante en rifle y escopeta), Frigid Blast y Scattering Inferno marcados `verified: true`. Set Vigilante registrado (6 piezas).
- feat: bonus del set Vigilante modelado (5%–30% de subir un tier de crítico con 1–6 piezas, solo piezas del arma). Añadido Vigilante Fervor (`fr` 0.45, `frBow` 0.9) a rifle/escopeta; `prepare()` marca `primary`/`isBow`, `configure()` calcula `vigP` y usa `frBow` en arcos. Aplicado en `stateAt`/`baseCritEff` de `sim.js` y en `stateAt`/`hit` de `fight.js`. Cache v=27.
- feat: Incarnon Genesis modelado para Strun Wraith: `data/incarnon.js` (EVO2–EVO4), panel en `build.js`/`build.html`, `applyIncarnon()` aplica daño/multishot de EVO2 al Normal Attack y a Incarnon Form, recarga/crítico/estado base de EVO3–EVO4 al Normal Attack y estado Incarnon a Incarnon Form; `opts.evoRl` suma Rapid Reinforcement de forma aditiva con los mods de recarga. Blazing Barrel a 5 stacks. URL `inc=...`, cache v=28. Pendiente: resto de armas, carga/transformación/cargador separado.
- feat: estado por encima de 100% modelado: `p = Math.max(0, sc)` y `lam = h * p` en `sim.js`; `sim.js`/`fight.js` tiran `floor(p) + Bernoulli(frac)` procs por golpe. Verificado contra Monte Carlo: 110% → ~11 procs/s con 10 impactos/s; 210% → ~21/s. Cache v=29.
- fix: daño plano de EVO2 aplicado por perdigón y repartido proporcionalmente entre los tipos: los campos `Impact`/`Puncture`/`Slash`/elementos se escalan para sumar el nuevo `BaseDamage` (p. ej. 40 → 64) y `TotalDamage = BaseDamage × Multishot`; así elementales, daño de estado y DoTs parten del nuevo daño base. Validado en Strun Wraith (Tenno Targeting: 64/pellet, 41.6/9.6/12.8; Blazing Barrel: 64/pellet y 10.25 ms). Cache v=30.