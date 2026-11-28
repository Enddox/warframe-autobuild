# AGENTS.md — Warframe Autobuild

Guía de trabajo para agentes (y para mí) en este repositorio. Se actualiza conforme evoluciona el proyecto.

## Proyecto
- App estática (HTML/CSS/JS) para optimizar builds de mods de armas de Warframe.
- Motor: `sim.js` (modelo analítico + Monte Carlo), `build.js` (optimizador), `fight.js` (combate contra enemigo), `enemy.js` (escalado de enemigos).
- Datos: `data/mods.js`, `data/primary_weapons.js`, `data/secondary_weapons.js`, `data/melee_weapons.js`, `data/enemies.js`, `data/arcanes.js`.
- Repo git en `warframe-autobuild/`. `warframe-autobuild.zip` se deja **sin trackear**.

## Convenciones de trabajo
- Verificar mods **uno por uno** cuando el usuario lo pida; reportar qué campos están modelados y cuáles no.
- `modeled: false` marca mods/utilidades no puntuados por el autobuild.
- `requiresTrigger` filtra mods por el trigger del arma (coincidencia por inclusión).
- Commits locales para cambios de datos/código; `warframe-autobuild.zip` sin trackear.
- Mantener `todo.md` actualizado con brechas de modelado y features.
- Commits en español/inglés descriptivos, uno por cambio lógico.

## Estilo de trabajo del agente (preferencias del usuario)
- Explicar en español, claro y directo, sin jerga innecesaria.
- Cambios mínimos y enfocados; no refactorizar de más.
- Documentar lo hecho y lo pendiente.
- Cuando el usuario pregunta "verifica", revisar código real antes de responder.
- Si hay cambios manuales del usuario, revisarlos y documentarlos antes de tocar.
- Preferir editar archivos existentes sobre crear nuevos.
- Reportar errores de caché/navegador cuando el código está correcto pero no se ve.
- **Al inicio de cada tarea, leer este AGENTS.md** para recordar convenciones, errores conocidos y soluciones.

## Errores conocidos y soluciones (recordar siempre)
- **PowerShell no soporta `&&`** como separador de comandos. Usar comandos separados o `;`.
- **PowerShell no tiene `grep`, `head`, `sed`, `wc`**. Usar `Select-String`, `Select-Object`, `Get-Content`.
- **Edit falla por indentación/espacios**: el `oldString` debe coincidir exactamente, incluyendo espacios. Si falla, acortar el match a una línea única o usar menos contexto.
- **Edit falla por caracteres especiales** (×, acentos): reemplazar por ASCII equivalente (x) o buscar el substring exacto.
- **Caché del navegador**: si el código está correcto pero no se ve, subir la versión del query string (`build.js?v=N`) en `build.html`.
- **`git add -A` incluye `warframe-autobuild.zip`**: siempre hacer `git rm --cached warframe-autobuild.zip` antes de commitear, para dejarlo sin trackear.
- **`evaluateBuild` argumentos**: firma es `(base, mods, enemy, env, goal, opts)` — 6 args. No cambiar el orden.
- **Conditional arcanes (Cascadia Overcharge)**: counted as always active (external condition assumed present). **MULTIPLICATIVE**, not additive: base crit chance × `bonus` (3.00 = ×300%). `arcCondCrit` multiplies cc and ccWp in `sim.js` (was added before). Handle kind `conditionalCrit` in `currentArcane` and `arcaneInfo`.
- **Arcanes max rank only, no rank dropdown**: `data/arcanes.js` stores only rank 5 per arcane. `currentArcane` uses `a.ranks[Math.min(state.arcRank, a.ranks.length - 1)]` so it always picks the single max-rank entry. The rank selector dropdown was removed from `arcaneCard` (redundant). **Bug**: `a` is scoped inside `opts.map` callback; to reference the selected arcane outside that scope, look it up with `opts.filter(x => x.name === cur.name)[0]`.
- **Manual Simular button**: `state.simPending` gates `render()`. UI changes call `changed()` (paint + sync + set `simPending=true`) only. The floating "Simular" button calls `renderIfPending()` which renders if pending. The button shows a `pending` pulse class while changes are unsimulated.
- **`TotalDamage` / `AvgShotDmg`**: en el dataset, `TotalDamage` es el daño **total por disparo** (ya incluye multishot); `BaseDamage` es por perdigón. Si se modifica un ataque (p. ej. evoluciones Incarnon), **no** dejar `AvgShotDmg` vacío: el fallback de `W.calc` es `TotalDamage × Multishot × critEff` y multiplica el multishot dos veces. Recalcular `AvgShotDmg = TotalDamage × critEff` y limpiar `BaseDps`/`BurstDps`/`SustainedDps`/`LifetimeDmg`. Si el daño plano se reparte proporcionalmente, escalar también los campos de tipo (`Impact`, `Puncture`, `Slash`, elementos…) para que sumen el nuevo `BaseDamage`; así el entry queda consistente aunque `S.prepare` ya normalice por shares.
- **Recarga de evoluciones Incarnon**: *Rapid Reinforcement* debe sumarse de forma aditiva a los mods (`+60%` + `+60%` = `+120%`), no multiplicarse. Se pasa como `opts.evoRl` y `sim.js` hace `b.rl += opts.evoRl`.
- **Estado >100%**: `configure()` usa `p = Math.max(0, sc)` (sin clamp) y `lam = h * p`. Las simulaciones de `sim.js` y `fight.js` deben tirar `floor(p) + Bernoulli(frac(p))` procs por golpe; no usar `rand() < cfg.p` como un único proc cuando `p > 1`.

## Estado actual (resumen)
- Motor soporta: daño de estado (`sdmg`), duración de estado (`dur`), bono de facción (`fdmg`), punto débil (`wpd`/`wpcc`), locks (`locks`), procs forzados (`forceProc`), conversión de procs (`procConvert`), arcanes, bonus de set Vigilante, evoluciones Incarnon Genesis (Strun Wraith), estado por encima de 100%, enemigos con escalado, TTK.
- Mods verificados/modelados: Pistol Elementalist, Galvanized Shot, Semi-Pistol Cannonade, Quickdraw/Primed Quickdraw, Accelerated Isotope, Magnetic Might, Merciless Gunfight, Air Recon, Ice Storm, Hemorrhage, Primed Steady Hands, Primed Convulsion, etc.
- Pendiente: ~23 mods con `verified: false`, munición máxima (no modelada), más arcanes, sets con bonus de daño (Gladiator), PvP mods, topes de armadura por unidad.

## Historial de cambios recientes
- feat: model status damage (sdmg) + Pistol Elementalist.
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