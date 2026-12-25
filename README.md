# Warframe Autobuild

Herramienta web local para consultar armas de Warframe, ver sus estadísticas por modo de ataque y generar una build de mods recomendada contra un enemigo concreto.

Los datos vienen de la [WARFRAME Wiki](https://wiki.warframe.com/). Proyecto de fans, sin relación con Digital Extremes.

**Sitio público:** <https://enddox.github.io/> · **Código:** <https://github.com/Enddox/warframe-autobuild>

## Stack

La aplicación sigue el stack de `Diamond_Scorer` en lo que aplica a una herramienta estática sin backend:

- **React 19 + TypeScript**
- **Vite 8** y **Tailwind CSS 4**
- **React Router 7**
- **Vitest** para motores y lógica
- **Playwright + axe-core** para E2E y accesibilidad

No usa Supabase, Dexie ni TanStack Query: todo se calcula en el navegador con datos locales.

## Comandos

```bash
npm install
npm run dev          # http://localhost:5176/
npm run dev:clean    # limpia la caché de Vite y arranca
npm run typecheck
npm test             # Vitest: paridad del motor y optimizer
npm run test:e2e     # Playwright: escritorio + móvil
npm run build        # genera dist/
npm run preview      # sirve dist/ en http://localhost:5177/
npm run verify       # typecheck + test + e2e + build
```

La app necesita servirse por HTTP (`npm run dev` o `npm run preview`); ya no se abre con doble clic sobre `file://`. Para un hosting estático, publica `dist/` con fallback de SPA a `index.html`.

## Rutas

| Ruta | Vista |
|---|---|
| `/` | Inicio, contadores del dataset y accesos |
| `/weapons` | Tabla de armas con filtros, orden y búsqueda |
| `/detail?weapon=…&slot=…&attack=…` | Detalle de un arma y sus modos de ataque |
| `/build?weapon=…&slot=…` | Mod autobuild, simulación y panel de evolución Incarnon |
| `/riven-compare?weapon=…&slot=…` | Comparador exclusivo de dos Rivens para un arma: ganador, DPS simulado y aporte de cada Riven |
| `/info` | Notas del modelo: qué está modelado, qué falta y qué es una aproximación |
| `/changelog` | Historial de versiones; el código de versión usa fecha y hora local `DDMMYYHHmm` |

Los parámetros de filtros y de build se guardan en la query string, igual que en la versión vanilla. Los enlaces antiguos (`weapons.html?...`, `detail.html?...`, `build.html?...`) redirigen en el cliente con React Router a la ruta nueva conservando la query y el hash:

- `/weapons.html` → `/weapons`
- `/detail.html` → `/detail`
- `/build.html` → `/build`

No son archivos HTML estáticos: así `/weapons` no choca con `weapons.html` en GitHub Pages ni en otros hostings que resuelven URLs limpias a `.html`.

## Estructura

```text
index.html                 Entrada de Vite
src/
  main.tsx / App.tsx       Arranque y rutas
  index.css                Tailwind + tema único Warframe (referencia warframe.com) y estilos compartidos
  pages/                   HomePage, WeaponsPage, WeaponDetailPage, BuildPage, ModelInfoPage, ChangelogPage
  components/              Layout, búsqueda de armas, controles y paneles del build
  engines/                 sim.ts, fight.ts, enemy.ts (port TS de los motores)
    __fixtures__/          Fixture de paridad con la versión vanilla
  lib/
    catalog.ts             Agrupación de ataques, cálculo y rankings
    changelog.ts           Versión actual (APP_VERSION) e historial de versiones
    format.ts              Formato de números y tiempos
    build/                 Estado, optimizador, Incarnon, simulación y presentación
  data/                    Datos convertidos a JSON + capa de importación tipada
  types/                   Tipos del dominio
public/                    Favicon e imágenes locales del tema (logo, texturas, hero)
scripts/                   make-pages.mjs (404.html y .nojekyll) y add-wiki-links.mjs (enlaces de wiki en los JSON)
e2e/                       Smoke E2E y auditoría de accesibilidad
docs/                      ADR y notas detalladas del modelo
tasks/                     Plan y seguimiento de la migración
```

## Datos

Los datasets se convirtieron de `data/*.js` a JSON en `src/data/` y se importan mediante `src/data/index.ts`:

- `primary_weapons.json`: 202 armas primarias
- `secondary_weapons.json`: 157 secundarias
- `melee_weapons.json`: 264 cuerpo a cuerpo
- `mods.json`: familias rifle/shotgun/pistol/melee, sets y valores maximizados (409 mods: rifle 109, shotgun 91, pistol 103, melee 106). Incluye los 181 mods no-PvP del árbol primario (Primary, Rifle, Shotgun, Sniper, Bow y Assault Rifle Mods; 147 nuevos y 34 revisados; detalle en `docs/primary-mods.md`), los 106 mods melee verificados (104 no-PvP de Melee Mods más Sensate Strike y Caustic Span; 94 nuevos y 10 revisados; detalle en `docs/melee-mods.md`) y los 16 mods de capacidad de cargador (15 activos y Combo Fury `modeled: false`; `docs/magazine-capacity-mods.md`)
- `arcanes.json`: 51 arcanos de arma verificados con la wiki: 20 del slot Secondary (18 activos y Secondary Outburst y Secondary Surge `modeled: false`; ver `docs/secondary-arcanes.md`), 14 nuevos del slot Primary más Primary Darkshot (`modeled: false`), Longbow Sharpshot, Shotgun Vendetta, Shotgun Chipflip y 13 de Melee (Melee Scourge más 12 nuevos). En total 46 activos (incluidos 13 de utilidad sin daño) y 5 desactivados (`modeled: false`: Primary Debilitate, Primary Compression, Primary Darkshot, Secondary Surge y Secondary Outburst; ver `docs/primary-melee-arcanes.md`)
- `enemies.json`: facciones, modificadores de daño y enemigos de referencia (cada facción guarda `wiki` y `wikiDamage`)
- `incarnon.json`: evoluciones de Incarnon Genesis modeladas para las cuatro variantes Strun: Strun, Mk1-Strun, Strun Wraith y Strun Prime (valores propios de la página `Strun Incarnon Genesis`)
- `wiki.json`: páginas compartidas de la wiki (daño, estados, facciones, escalado, Steel Path, Eximus, arcanos, augments, Incarnon, Rivens, set Kinbound y Update 45) y `missingArcanes` vacío porque los 51 arcanos de arma ya están en la app

Cada fila de arma guarda `Wiki`, cada mod/set/arcano guarda `wiki` y cada facción `wiki` + `wikiDamage`. Para rellenarlos tras refrescar datos: `node scripts/add-wiki-links.mjs`. La interfaz muestra esos enlaces en el detalle del arma, las ranuras y biblioteca de mods, el panel de arcanos, el resumen de sets, la facción enemiga y `/info`.

Los datos se tratan como fuente de verdad local. Para actualizarlos, ejecuta los generadores de `WarframeWeapons/generators` (`warframe_guns_to_js.py --slot Primary|Secondary` y `warframe_melee_to_js.py`), normaliza `ForcedProcs`/`ForcedProcsPlainText` si la wiki cambia esa columna y sustituye los JSON de `src/data/`. Última actualización: **2026-12-20** (202 primarias, 157 secundarias, 264 melee).

## Motor

- `src/engines/sim.ts`: configuración de arma + mods, combinación de elementos (HCET y Tau+IPS → Bind/Marrow/Rend), estados, daño por tiempo y motor analítico de Poisson. Incluye estado por encima de 100% (`floor(sc)` procs garantizados + fracción de proc extra), stacks de Tau (10% de Status Chance Vulnerability por stack, máx. 10, 8 s) y `punctureStacks` (+1 al tope de Puncture). Añade `encumberPerShot()` (fórmula exacta con estado >100% y multishot fraccional), `batchStackExpectation()` (llegada en lote de 3 stacks de Cold de Secondary Cryogenic con tope 10), Shiver multiplicativo por arma, Chipflip con uptime estacionario exacto por disparos y los arcanos nuevos: stacks de Frostbite/Blight/Crux con bucle de multishot, Plated Round, Bulwark, Overcharge, Deadhead/Merciless, Fractalized Reset, Longbow Sharpshot, Shotgun Vendetta, Doughty, Careen, Duplicate, Exposure y Retaliation. El cargador se redondea al entero más cercano y se usa igual en analítico y simulación; `noMagBonus` ignora los bonos de cargador en Bows, Epitaph/Epitaph Prime y formas Incarnon.
- `src/engines/fight.ts`: `engage()` analítico contra Overguard, escudo y salud; `engageDiscrete()` con tiempos reales de disparo y recarga para el ranking final (DoTs/estados esperados vía `layerRateParts`); `fightSim()` tiro a tiro con reaparición del enemigo y stacks de Tau en tiempo real.
- `src/engines/enemy.ts`: escalado por nivel, facción (incluye Fornax Drowners y Sump Dazannah), Eximus y Steel Path; reducción de armadura `90% × √(armadura / 2700)` según la wiki.
- `src/lib/build/model.ts`: biblioteca de mods, contexto de build, optimizador con haz global (todos los mods y pares, beam 20, 32 finalistas finos, 10 pulidos con swaps, refills de pareja y ranking discreto), caché de puntuaciones coarse/fine/discrete, búsqueda exhaustiva, Riven, modos forzados, arcanos (incluido `ArcaneState` para condiciones), sets, pasivas de arma (Vesper 77) e Incarnon Genesis. Filtra mods por arma/clase (`requiresWeapon(s)`, `excludeWeapons`, `onlyClasses`, `excludeClasses`) y exclusiones mutuas (`excludes`).
- `src/components/ComboSelect.tsx`: combobox buscable común para todos los desplegables (arcanos, exilus, ataque, facción, weak point hits, presupuesto, Riven, evoluciones Incarnon, clase de arma y mods forzados); las opciones deshabilitadas se muestran en rojo con el motivo en `title`.

El detalle de reglas, fórmulas, decisiones y limitaciones del modelo está en [`docs/model.md`](docs/model.md). La migración tomó decisiones de arquitectura en [`docs/adr/0001-react-spa-migration.md`](docs/adr/0001-react-spa-migration.md) y el vocabulario del dominio en [`GLOSSARY.md`](GLOSSARY.md).

## Build page

`/build` conserva el comportamiento de la versión vanilla:

- 8 slots generales + Exilus + arcano.
- Objetivo Fastest kill (los objetivos Crit focus y Status focus se retiraron).
- Escenario: facción, stats base, nivel, Eximus, Steel Path, duración, recarga, mods condicionales, weak point hits, **shield gate + regeneración enemiga (interruptor opcional, apagado por defecto)**, tope de armadura opcional por unidad y búsqueda exhaustiva con presupuestos. Cada facción solo admite las stats que le corresponden (`enemies.json` guarda `shield`, `armor` y `statNote`): Grineer, Kuva Grineer, Scaldra, Infested, Infested Deimos, Fornax Drowners, The Murmur y Sump Dazannah no pueden tener escudos; la UI deshabilita los campos no válidos y el estado/URL normaliza a 0 con `normalizeEnemyConfig()`. La armadura sigue disponible donde alguna unidad la tiene (con las excepciones anotadas en el hint).
- **Optimizador (Fastest kill, precisión primero)**: haz global sobre todos los mods y pares compatibles, 20 parciales por slot, 32 finalistas finos, **16 pulidos con swaps** (24 en `thorough`), refills de dos slots y **cribado determinista rápido** (10 muertes, 5 de rampa, todas las ordenaciones) sobre pulidas + 8 finas extra. Las 8 mejores entradas (12 en `thorough`) pasan a una **carrera Monte Carlo adaptativa con `fightSim`** (`src/engines/precision.ts`), que es el árbitro final: 24 runs iniciales por candidata con semillas comunes, tandas de 24 a la líder y a las rivales dentro de `z = 2,5` errores estándar, máximo 192 runs, horizonte adaptativo de 60–300 s para ~30 muertes esperadas, 5 muertes de rampa y muestras `steady` por run (`trace:false`). Así la build final se elige con tiradas reales (Enervate con stacks/reseteo reales, sobre-golpe, agrupamiento de procs, shield gate real). El cribado determinista y `fightSim` comparten el modelo de **enemigos infinitos**: al morir un enemigo aparece otro idéntico y **todos los stacks del jugador se conservan** (Galvanized, arcanos de stacks por muerte, Cascadia Flare, Frostbite/Blight, Voltage, Crux, Chipflip, Sharpshot, Duplicate, Plated Round…), mientras los estados/escudo/vida del objetivo se reinician. El **test de sensibilidad** (`src/engines/engineSensitivity.test.ts`) compara el cribado determinista con `fightSim` en cinco escenarios reales (relación ~1,14–1,36×; ~1,76× con escudos) y comprueba ordenación y dirección del escudo; `precisionRanking.test.ts` cubre horizonte, muestras steady, orden de la carrera, empates exactos y límite de runs. Las puntuaciones continuas y el cribado se memoizan por conjunto de mods; los mods forzados o el Riven bloquean conflictos. La reducción de armadura enemiga usa `90% × √(armadura / 2700)` (tope 2700) y el tope opcional por unidad se aplica antes del strip.
- Riven personalizado y hasta 8 mods forzados (7 si llevas Riven). Los mods forzados se eligen con buscador por nombre, no se repiten, se excluyen de la librería del optimizador y se guardan en la URL como `fm=`; `cacheKey` incluye `forcedMods`, `arcState` y `exilus` para no recuperar estados viejos. **Todos los desplegables de la webapp** usan el mismo combobox buscable (`ComboSelect`, estilo de los mods forzados); las opciones desactivadas (arcanos `modeled:false`, mods no modelados o marcados como no poseídos) se muestran en rojo, no se pueden elegir y muestran el motivo al pasar el ratón (`title`).
- Arcanos, sets modulares (Vigilante, Kinbound…), elementos y orden de combinación. Con las 2 piezas Kinbound, las ranuras muestran los valores efectivos del set (+275% daño, +165% cadencia y ×1.70 a Sentients por mod).
- **Arcanos Secondary**: los 20 arcanos del slot están en el desplegable según la wiki (detalle y supuestos en [`docs/secondary-arcanes.md`](docs/secondary-arcanes.md)); 18 están modelados y **Secondary Outburst y Secondary Surge están desactivados** (`modeled: false`, en rojo y sin poder seleccionarse): no se puede simular la frecuencia de habilidades, la energía actual, el combo melee ni los cambios de arma, así que asumir ×8 por disparo o 12× combo siempre era irreal. Los arcanos condicionales tienen controles propios dentro del slot del arcano: **todos activados por defecto** (Overshields active, Roll buff active, Sliding / aim gliding, Overguard available y Combo below 6×) y **Secondary Kinship empieza en 3 buffs** (el ejemplo de la wiki), aunque manualmente se puede subir o bajar hasta **99**. **Auto arcanes evalúa Kinship con 3 buffs**. Los cambios se guardan en la URL (`overcharge=0`, `buffs=N`, etc.). Cascadia Overcharge es aditivo con mods, Cascadia Flare usa temporizador compartido exacto y es aditivo con mods de daño base, Cascadia Empowered aplica su daño plano también en la simulación, Secondary Encumber usa la fórmula exacta por disparo, Secondary Cryogenic aplica lotes de 3 Cold, Secondary Shiver aplica las excepciones multiplicativas de la wiki, Shotgun Chipflip usa temporizadores reales de 5 s en simulación y probabilidades de disparos previos en el ranking discreto, y Secondary Enervate agrupa impactos del mismo disparo con stacks/reseteo reales y tope de 30/s en simulación; Akimbo Slip Shot solo aparece en armas duales.
- **Arcanos Primary, Longbow, Shotgun y Melee**: los 28 arcanos nuevos están en el selector con sus valores de rango 5 verificados contra la wiki (detalle y supuestos en [`docs/primary-melee-arcanes.md`](docs/primary-melee-arcanes.md)). Primary Debilitate y Primary Compression quedan en rojo como `modeled: false`; las utilidades de un solo objetivo no cambian el daño. **Longbow Sharpshot** solo aparece en arcos (no ballestas) y **Shotgun Vendetta** solo en escopetas. Los controles nuevos empiezan activados/en su máximo: Primary Overcharge (`Energy above 90%`, `Warframe max energy` 1000), Primary Bulwark (`Warframe armor` 1500), Fractalized Reset (`Ability cast in last 5 s`), Shotgun Vendetta (`Kill within 5 m (sustained)`), Melee Exposure (`Ability cast stacks` 4) y Melee Retaliation (`Current shields` 2800, `Current overshields` 1600); la URL guarda solo desviaciones (`maxenergy`, `wfarmor`, `fractal`, `vendetta`, `exposure`, `shields`, `overshields`, `primaryovercharge`).
- **Arcanos desactivados en `/info`**: la sección «Disabled weapon arcanes» muestra una tarjeta por cada arcano `modeled: false` con su slot, el efecto a rango 5 de la wiki (`effect`), el motivo por el que queda fuera (`disabledReason`) y el enlace a su página. Son Primary Darkshot, Primary Debilitate, Primary Compression, Secondary Surge y Secondary Outburst; siguen en rojo en el selector y Auto arcanes los salta.
- **Mods primarios**: los 181 mods no-PvP del árbol primario están en las bibliotecas de rifle y escopeta (detalle completo en [`docs/primary-mods.md`](docs/primary-mods.md)); los 26 exclusivos de PvP/Conclave quedan fuera. Los Exilus y utilidades sin daño a un objetivo se listan desactivados con su motivo, y los Exilus aparecen en el selector del slot Exilus. Los condicionales (Galvanized, Argon Scope, Bladed Rounds, Catalyzer Link, Laser Sight, Nano-Applicator, Repeater Clip, Shrapnel Shot, Spectral Serration, Spring-Loaded Chamber, Split Flights, Proton Jet, Motus Setup y Aero Agility) se cuentan activos o a pilas completas con «Count conditional mods». Los Pares normal/Primed y Galvanized son excluyentes; Tainted Mag no se ofrece en arcos, ballestas ni francotiradores; los mods de francotirador/arco/asalto respetan su clase; Charged Chamber, Primed Chamber y Spring-Loaded Broadhead quedan desactivados por depender de la primera bala o de la distancia. Speed Trigger, Shred, Primed Shred, Vile Acceleration y Critical Delay usan el valor de arco (`frBow`); Cannonade bloquea la cadencia y Primary Acuity bloquea el multishot.
- **Mods melee**: los 104 mods no-PvP de la página Melee Mods están en la biblioteca melee (11 exclusivos de PvP/Conclave quedan fuera), más Sensate Strike y Caustic Span de Update 45; detalle completo en [`docs/melee-mods.md`](docs/melee-mods.md). 64 están modelados y 42 quedan `modeled: false` con su motivo (ataques pesados, slam, slide, finishers, lanzamientos/rebotes Glaive, rango, bloqueo, combo, Tennokai, curación y utilidad). Se aplican daño, crítico, estado, cadencia, elementos, físicos actuales de Update 45, facciones Smite/Primed Smite, duración de estado, Status Damage, `punctureStacks` (Auger Strike) y Condition Overload (`dmgPerStatus`). Los condicionales (Blood Rush y Weeping Wounds a 12× combo, Gladiator set, Berserker Fury, Galvanized Steel/Elementalist, Condition Overload, Enduring Affliction, Proton Snap y Strain Infection) se cuentan activos o a pilas completas con «Count conditional mods». El set Sacrificial escala ×1.25 la estadística principal y lleva a +41.3% el daño a Sentients de cada mod con ambos equipados; el set Gladiator suma +110% de crítico por pieza a 12× combo. Restricciones por clase (Dual Daggers, Polearm, Whip, Dagger, Glaive), Exilus melee y exclusiones normal/Primed/Sacrificial/Galvanized se aplican en biblioteca y selectores.
- **Mods de capacidad de cargador**: los 15 mods de `docs/magazine-capacity-mods.md` están verificados y activos: Magazine Warp y Primed Magazine Warp, Wildfire, Tainted Mag, Magnetic Capacity, Ammo Stock y Primed Ammo Stock, Atomic Fallout, Shotgun Elementalist, Burdened Magazine, Slip Magazine y Primed Slip Magazine (ya no están desactivados), Ice Storm, Tainted Clip y Stockpiled Blight (solo Kunai y Mk1-Kunai). Los pares normal/Primed son excluyentes; Tainted Mag no se ofrece en Bows, Crossbows ni Sniper Rifles; Bows, Epitaph/Epitaph Prime y formas Incarnon ignoran los bonos de cargador; el cargador se redondea al entero más cercano y se usa igual en ambos motores. Combo Fury queda en la biblioteca de melee como `modeled: false` solo para Glaives: buffea a la secundaria tras una muerte melee y no al arma melee.
- **Update 45: Tau**: daño Tau, Bind (Tau+Impact), Marrow (Tau+Puncture) y Rend (Tau+Slash); los mods Tau se combinan con el primer tipo IPS moddado que el arma tenga en su daño base. El estado Tau da +10% de Status Chance Vulnerabilidad por stack (máx. 10 = ×2, 8 s por stack). Incluye los mods nuevos (Sensate, Caustic, Kinbound, Focus Fire/Overkill/Crack Shot…), el rework IPS, facciones Fornax Drowners y Sump Dazannah, y arcanos nuevos (Shotgun Chipflip, Melee Scourge, Secondary Dauntless y Secondary Targe modelados; Primary Darkshot listado como no modelado). Aún no modelados: Exploitation/Death Sender/Final Mercy (Mercy Kills) y Point Attraction (Void Bullet Attractor).
- **Vesper 77**: pasiva del punto de mira (+40% daño crítico al apuntar, aditivo con mods de daño crítico) y augment exclusivo *Leaded Gas* (+300% daño Gas y +300% probabilidad de estado tras un weak point hit durante 6 s). Ambos siguen el interruptor «Count conditional mods»; *Leaded Gas* además necesita «Weak point hits» > 0% y se aproxima a uptime completo (el temporizador de 6 s no se simula).
- Incarnon Genesis modelado para Strun, Mk1-Strun, Strun Wraith y Strun Prime (EVO2–EVO4 con los valores propios de cada variante; el crítico base de EVO4 se aplica a Normal e Incarnon Form).
- Simulación visual con `fightSim` (mismo motor de reglas, temporizadores, enemigos infinitos y stacks persistentes que decide la carrera de precisión): **Fight** muestra capas Overguard/Shield/Health y daño efectivo/s, **Statuses** y **Buffs** muestran las pilas en el tiempo, con marcas de muerte y bandas de recarga; tarjetas con daño por fuente, critic rate, recargas y TTK de la run representativa (gráfica) y de todas las runs (tarjetas y panel de stacks). Si el interruptor opcional de escudo está activo, el `shield gate` de 0,1 s (5% de fuga, weak points/Toxin lo saltan, DoTs lo ignoran) y la regeneración con retardo hasta 3 s, aceleración y bloqueo por Magnetic se aplican tiro a tiro.
- **Comparador de Rivens (`/riven-compare`)**: página exclusiva para elegir un arma (y modo de ataque si tiene varios), escribir dos Rivens completos (todos los stats, elemento y daño a facción) y ver cuál es mejor. Cada Riven ocupa un slot y el autobuild de precisión elige los mejores 7 mods alrededor; luego ambos builds se simulan contra el mismo objetivo con semillas comunes, horizonte compartido `horizonForRate` (60–300 s) y 5 muertes de rampa. El veredicto `Riven A/B wins` solo se declara si el IC 95% de la diferencia emparejada excluye el 0 (si no, `No clear winner`); muestra la ventaja en `% DPS ±IC`, el DPS efectivo simulado de cada build (pool del enemigo / TTK medio estable), el `% DPS` propio de cada Riven frente a su build sin Riven, los 8 mods elegidos y los elementos resultantes. El panel plegable «Target enemy & scenario» permite ajustar facción, nivel, stats base, weak point hits, condicionales, recarga, Eximus, Steel Path y shield gate; la URL guarda el escenario y los Rivens con prefijos `a`/`b` (p. ej. `arvsc=145&arvms=191`, `brvcc=120&brvcd=80`, `arvel=Heat&arvelv=60`, `arvfac=Grineer&arvfacv=30`). Para armas con Incarnon Genesis modelado (Strun, Mk1-Strun, Strun Wraith y Strun Prime) muestra el mismo panel **EVO2–EVO4** del autobuild (`IncarnonPanel` compartido): los perks elegidos se aplican a ambas builds comparadas, se guardan en la URL (`inc=1,0,0`) y el selector de modo de ataque permite comparar Normal Attack o Incarnon Form. Incluye un **selector manual de arcano** (`ArcaneSlot`): mismos arcanos modelados, entradas desactivadas con su motivo, descripción, enlace wiki y controles condicionales del autobuild (Overcharge, Accuracy, Akimbo, Dauntless, Scourge, Kinship buffs, Bulwark, Primary Overcharge, Vendetta, Fractalized Reset, Exposure, Retaliation); el arcano y sus condiciones se aplican a ambas builds y se guardan en la URL (`arc=Secondary+Enervate`, `overcharge=0`, `buffs=5`…). No expone bono Progenitor, mods forzados, Auto arcanes ni selector de Exilus: compara los dos Rivens de forma aislada con el escenario, Incarnon y arcano elegidos. Lógica en `src/pages/RivenComparePage.tsx`, `src/components/IncarnonPanel.tsx`, `src/components/ArcaneSlot.tsx` y `src/lib/build/compare.ts`; `runMarginalStudy` añade `onFullSamples`, `steadySummary` calcula DPS/TTK y `MarginalPct` se comparte con el autobuild. Tests `src/lib/build/compare.test.ts` (8), `marginal.test.ts` (8) y E2E/axe de `/riven-compare`.
- **% DPS por slot (simulado, precisión primero)**: los 8 slots de mods, **tu Riven** en su slot, el arcano modelado y el bono Progenitor (Kuva/Coda/Tenet) muestran `(+X% DPS ±Y)` calculado con el mismo `fightSim` que elige la build, no con el modelo analítico. Para cada variante se simula la misma build **sin ese elemento** con las mismas semillas, horizonte y 5 muertes de rampa; por run se calcula `T_sin / T_con - 1` (T = intervalo medio entre muertes) y se promedia ×100: es la ganancia de velocidad de muerte (el DPS efectivo contra el mismo enemigo escala igual) frente a la build sin esa ranura, no una cuota del DPS final ni un valor normalizado al arma sin mods, y **no es aditivo entre ranuras**. `runMarginalStudy` (`src/engines/marginal.ts`) empieza con 48 runs emparejadas, añade tandas de 24 hasta 192 y para cuando el IC 95% (`1,96 × SE` emparejado) es ≤ `max(0,5 pp, 2% del |valor|)`; el horizonte es `horizonForRate` (60–300 s para ~30 muertes), las tandas ceden el hilo y se cancelan si cambia la build. El tooltip de cada porcentaje muestra la definición, el ratio de velocidad, runs totales/válidos, horizonte, si llegó al objetivo de confianza o al tope de 192 y el IC; `data-marginal="running|done"` y la nota bajo las ranuras indican el estado. Para el Riven se evalúa la build con los otros 7 mods (ya no se omite). Tests `src/engines/marginal.test.ts` (7) y E2E de Lex Prime + Riven. La tabla «Stock vs. built» y la columna «Kill speed gained» de estados siguen usando el modelo analítico.
- **Panel “Stacks reached during simulation”**: lista **todos** los buffs dinámicos configurados en la build (Galvanized Chamber/Hell/Diffusion, Crosshairs/Scope, Steel, Elementalist y el nombre real equipado de Shot/Aptitude/Savvy; arcano de stacks por muerte real —Primary/Secondary/Melee Merciless o Deadhead—; Cascadia Flare; Primary Frostbite/Blight; Conjunction Voltage; Primary Crux; Primary Plated Round; Shotgun Chipflip Heads y Tails; Secondary Enervate). Cada fila muestra el rango observado `mín–máx / tope` **entre todas las runs** (no solo la run #1), el rango exacto de la estadística con las fórmulas del motor y el valor en el tope si no se alcanzó; los buffs que no llegaron a activarse aparecen igualmente con 0 stacks y su tope. El tooltip explica activador, temporizador, tope y si el valor incluye solo mods estáticos más ese buff. `FightSimResult.buffStats` guarda los extremos de los 14 buffs rastreados; `changedStats` queda como vista filtrada de los que cambiaron; las runs del optimizador con `trace:false` se saltan este registro. Corregidos el doble conteo de Galvanized Diffusion (ahora multishot base + stacks × 30% del multishot base), el texto de Galvanized Shot/Aptitude/Savvy (+40% de daño directo por tipo de estado único por stack, no un 100%–180% plano), los nombres genéricos de arcanos y el **fix de Shotgun Chipflip**: el motor determinista y la simulación ya no restan el uptime analítico de la base, así que Heads/Tails aplican de verdad su +150% de probabilidad/crítico de daño (aditivo con mods, según la wiki). Tests `src/engines/buffStats.test.ts` (8).
- **Armas continuas (beam)**: los ataques `Held` + `Hit-Scan` usan las reglas de la wiki *Continuous Weapon*: un tick cada `1 / cadencia`; el multishot en el mismo objetivo se fusiona en un tick (daño y probabilidad de estado sumados, crítico de un solo haz, procs forzados una vez por tick; los DoTs usan el daño fusionado y reciben el multishot dos veces); rampa de daño por objetivo (tabla por arma: 0,6 s hasta 100%, Basmu 0,5 s) y decaimiento tras 0,8 s sin impactar durante 2 s; munición 0,5 por tick (Basmu 1; Kuva Nukor 0,5 según su página aunque la tabla liste 1) y tiempos de recarga de batería indicados; Nukor/Kuva Nukor aplican el estado infinito **Microwave** que cuenta para Condition Overload / Galvanized. El perfil compartido vive en `src/engines/beam.ts`; tests `beamWeapons.test.ts` (6).
- **Escudo enemigo opcional**: apagado por defecto; la URL guarda `sg=1`. Constantes de la wiki (0,1 s, 5%, 3 s máximo) y aproximaciones explícitas para el retardo mínimo y las curvas de recarga en `src/engines/shield.ts` (ver `docs/model.md` y `/info`).
- “Mods you don't own” persistido en `localStorage`.
- El botón flotante **Simular** mantiene el flujo manual: los cambios (incluido cambiar el modo de ataque) marcan la build como pendiente y no calculan nada hasta que pulsas el botón. Mientras calcula muestra `Cargando...` (con un mínimo visible de 800 ms y 350 ms extra tras cálculos lentos) y al terminar vuelve a su color normal y a `Simular`.

- **Textos de mods y condiciones**: cada mod condicional o restringido muestra su condición/activador en la ranura y en la biblioteca (campo `condition` en `mods.json`, 88 mods: los 35 condicionales y restricciones de gatillo/arma/clase/weak point). `fxText()` usa etiquetas claras (`base damage`, `critical chance`, `critical damage`, `magazine capacity`, `weak point critical chance`, `fire rate/multishot cannot be modified`) y añade `Condition: ...`; la ranura lleva la nota completa en `title`. Ejemplo: Galvanized Diffusion = `+230% multishot · Condition: On Kill: +30% multishot for 20 s, stacks up to 4x (counted at full stacks); +110% multishot is always active.` Tests `src/lib/build/modText.test.ts`.

- **Bono de Progenitor (Kuva / Coda / Tenet)**: el panel «Progenitor Elemental Bonus (Kuva / Coda / Tenet)» solo aparece en armas Kuva/Coda/Tenet; según wiki *Kuva Weapons*, *Tenet Weapons* y *Coda Weapons*, añade 25%-60% del daño base como elemento elegido (Impact, Heat, Cold, Electricity, Toxin, Magnetic o Radiation). El calculador usa el máximo 60% y lo suma como daño base del elemento; `autoElem` elige el mejor elemento solo en esas armas.

## Enlaces a la WARFRAME Wiki

- Cada arma (fila `Wiki`), mod (`wiki`), set (`wiki`), arcano (`wiki`) y facción (`wiki` y `wikiDamage`) guarda su URL de la wiki en `src/data/`.
- `src/data/wiki.json` guarda las páginas compartidas (mecánicas, sistemas y notas de actualización) que se listan en `/info`.
- Los enlaces se muestran en el detalle del arma, las ranuras y biblioteca de mods, el panel de arcanos, el resumen de sets, la facción del enemigo y la página de notas del modelo.
- Al añadir o refrescar datos, ejecuta `node scripts/add-wiki-links.mjs` (las páginas especiales como `Vinquibus`, `Dark Split-Sword` y `Hell’s Chamber` ya están contempladas).

## Versionado

- La versión actual vive en `APP_VERSION` (`src/lib/changelog.ts`) y el historial en `CHANGELOG`. La página `/changelog` se abre desde el icono de historial junto al de información en el header, desde el footer o desde el badge `v...` del footer.
- Formato del código: **`DDMMYYHHmm`** con fecha y hora local en formato militar de 24 horas. Ejemplo: `2112261259` = 21 de diciembre de 2026 a las 12:59.

## Verificación

`npm run verify` ejecuta, en orden:

1. `tsc -b` (typecheck de app, tests y configuración)
2. `vitest run` (paridad del motor, catálogo, enemigos, Incarnon, optimizer y estado >100%)
3. `playwright test` (smoke de las cuatro vistas en Chromium de escritorio y móvil; auditoría axe sin violaciones graves en las vistas principales)
4. `vite build`

La paridad numérica con la versión vanilla se comprobó antes de retirar los archivos antiguos; el fixture `src/engines/__fixtures__/engine-parity.json` guarda esos resultados como regresión.

## Interfaz

La UI sigue el sistema visual de [warframe.com/en](https://www.warframe.com/en) con un **tema único** (sin selector claro/oscuro ni `data-theme`):

- Fondo `#121214`, paneles negros, footer `#18181c`, rojo `#ff5151`, dorado Prime `#ddc57d` y cian `#65c4ed`.
- Tipografías Roboto (texto y botones) e Imbue (títulos de sección en mayúsculas), cargadas desde Google Fonts.
- Cabecera fija oscura con logo, navegación y botones rectangulares con textura grunge; hero de inicio con imagen, logo, tagline y dos botones; tarjetas de herramientas con el mismo lenguaje; footer centrado con logo y enlaces.
- Los recursos visuales (`logo-nav.png`, `hero.webp`, `bg-grunge*.jpg`, `bg-pattern-lotus.png`) se sirven en local desde `public/images/`; el resto es CSS. La decisión está en [`docs/adr/0002-warframe-visual-system.md`](docs/adr/0002-warframe-visual-system.md).

## Limitaciones conocidas

- **Escudo enemigo:** el gate y la regeneración son opcionales (apagados por defecto). Con el interruptor activo, el modelo analítico aproxima el gate con la fuga media de weak points y pausa la regeneración según el uptime esperado de Magnetic; el ranking discreto y `fightSim` lo aplican golpe a golpe. Las constantes no publicadas por la wiki son aproximaciones explícitas y están aisladas en `src/engines/shield.ts`.
- **En el cribado discreto (determinista)** los procs son expectativas fraccionales; Enervate usa su crítico medio de ciclo y los arcanos condicionales externos (Overcharge, Bulwark, Vendetta, Fractalized Reset, Exposure, Retaliation) usan el valor del slot. La decisión final ya **no** la toma ese cribado: la toma la carrera Monte Carlo con `fightSim` (Enervate real, sobre-golpe, agrupamiento de procs y escudo real). La búsqueda continua sigue usando valores esperados estacionarios para arcanos/mods dinámicos; el cribado determinista y `fightSim` modelan enemigos infinitos con **todos los stacks del jugador persistentes entre muertes**. La diferencia entre ambos es ~1,14–1,36× (hasta ~1,76× con escudos) y está vigilada por el test de sensibilidad; los tiempos medidos de la optimización con Monte Carlo van de ~1,5 s a ~6,9 s en escenarios normales y ~16,6 s en el estrés de Corpus con escudos casi empatados.
- **% DPS por slot:** es un marginal emparejado de `fightSim` con semillas comunes, no un valor exacto libre de error: el IC 95% se muestra en cada porcentaje (≈ ±0,5–2,8 puntos porcentuales en las builds medidas, con tope de 192 runs por variante y tolerancia `max(0,5 pp, 2% del |valor|)`). No es aditivo entre ranuras ni una cuota del DPS final; la tabla «Stock vs. built» y la columna de estados («Kill speed gained») siguen siendo estimaciones analíticas. Los porcentajes de slots se calculan en segundo plano y se refinan por tandas; no bloquean las tarjetas ni el botón Simular.
- **Límites documentados que no se tocarán por ahora:** daño de área a otros enemigos, encadenamiento de haces (Kuva Nukor/Tenet Cycron/etc. a objetivos extra), habilidades enemigas, punch-through, munición máxima/recogidas, base automática de topes de armadura por unidad (el campo opcional `Armor cap` sí existe), origen externo de stacks (Blight solo cuenta procs de esta primaria), herencia de Heat entre fuentes externas y recargas parciales de Plated Round; en armas continuas quedan fuera el encadenamiento, la mecánica especial de carga de Onos Incarnon y el efecto visual de extensión de Gammacor. Tampoco se abordan todavía Archguns/Archmelee, el resto de Incarnon Genesis, melee pesado/slam ni un optimizador probabilístico con programación dinámica.
- En melee no se modelan el contador de combo en el tiempo, los multiplicadores de ataque pesado, slam, slide, finishers, lanzamientos/rebotes de Glaive, rango, bloqueo, Tennokai ni las estancias; los mods afectados quedan listados como `modeled: false` con su motivo. Blood Rush, Weeping Wounds y el set Gladiator se cuentan a 12× combo cuando las condicionales están activas.
- Incarnon Genesis está modelado para las cuatro variantes Strun (Strun, Mk1-Strun, Strun Wraith y Strun Prime); las demás armas quedan pendientes. No se modelan carga por weakpoints, transformación, cargador separado de la Incarnon Form, el daño/multishot de EVO2 sobre la fila AoE ni las opciones de utilidad (Galvanic Reload, Swift Deliverance, +4 punch through de Tenno Targeting). Blazing Barrel se cuenta a 5 pilas.
- **Hunter Munitions (precisión):** el Slash forzado por crítico usa el multiplicador crítico **condicional al crítico** del golpe (`M_cond = 1 + (critE − 1) / pCrit`) en el analítico y en el determinista, mientras `fightSim` usa el tier crítico real. Si coincide con Hemorrhage/Internal Bleeding se combina en un solo Slash forzado por tipo y golpe (`a + b − a·b`, 54,5% con 35% y 79% con 70%), no se suma; la conversión sola y los procs normales usan `critE`. Límite: `configure()` muestra la tasa estática con Puncture a tope y `ratesAt()` la evalúa con los stacks esperados en `t`; no se simula la correlación exacta entre Puncture y crítico dentro de un mismo golpe en el analítico. Tests `src/engines/hunterMunitions.test.ts` (6).
- La gráfica y los cálculos son una estimación, no un simulador exacto del juego.
