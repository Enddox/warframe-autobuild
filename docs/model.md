> **Nota de migración (2026-12-20):** este documento conserva las reglas y decisiones del modelo de la versión vanilla. En la aplicación actual los motores viven en `src/engines/*.ts`, la lógica del autobuild en `src/lib/build/*.ts` y los datos en `src/data/*.json`. Las rutas y nombres de archivo que aparecen más abajo son históricos; el README principal describe la estructura nueva.

# Warframe Autobuild

Sitio web estático para comparar armas de Warframe, ver sus estadísticas en detalle y generar una build de mods recomendada. No usa frameworks ni servidor: se abre `index.html` directamente en el navegador.

Los datos vienen de la [WARFRAME Wiki](https://wiki.warframe.com/). Proyecto de fans, sin relación con Digital Extremes.

## Estructura

```
index.html        Inicio: estadísticas generales y accesos
weapons.html      Tabla de armas (orden, búsqueda, filtros)
detail.html       Detalle de un arma, con rankings
build.html        Autobuild de mods

style.css         Estilos compartidos (tema oscuro/claro)
app.js            Capa de datos, fórmulas y utilidades compartidas (objeto global WF)
weapons.js        Lógica de weapons.html
detail.js         Lógica de detail.html
sim.js            Motor de armas y estados: mods, combinación de elementos, stacks de estado
enemy.js          Escalado de enemigos por nivel (fórmulas de la wiki)
fight.js          Combate contra un enemigo: capas, debilidades, TTK y simulación con reaparición
build.js          Lógica de build.html (optimizador, interfaz y gráficas)

data/
  primary_weapons.js     window.WARFRAME_PRIMARY_WEAPONS
  secondary_weapons.js   window.WARFRAME_SECONDARY_WEAPONS
  melee_weapons.js       window.WARFRAME_MELEE_WEAPONS
  mods.js                window.WARFRAME_MODS (biblioteca de mods del autobuild)
  enemies.js             window.WARFRAME_ENEMIES (facciones, debilidades y estadísticas base de enemigos)
  arcanes.js             window.WARFRAME_ARCANES (arcanos de arma para el slot de arcano)
  incarnon.js            window.WARFRAME_INCARNON (evoluciones de Incarnon Genesis modeladas)
```

Los datos se cargan con etiquetas `<script>` y no con `fetch()`, para que todo funcione al abrir los archivos con doble clic (`file://`). Cada página carga primero los `data/*.js`, luego `app.js` y al final su propio script (`build.html` carga además `sim.js` antes de `build.js`).

## Cómo funciona

### Datos de armas

Cada archivo de `data/` contiene un objeto con `weapons: [...]`. Cada elemento es **un ataque**, no un arma: una misma arma puede tener varias filas (`AttackName`: "Normal Attack", "Slam Attack", "Incarnon Form"…).

`app.js` agrupa las filas por `Name` y crea un objeto por arma:

| Campo | Significado |
|---|---|
| `key` | `"Slot\|Nombre"`, identificador único |
| `entries` | todas las filas (ataques) del arma |
| `main` / `mainIdx` | el ataque principal (`Normal Attack` o el primero) |
| `incarnon` | `true` si tiene forma Incarnon |
| `m` | métricas calculadas del ataque principal |

Resultado actual: 200 primarias, 156 secundarias y 261 cuerpo a cuerpo.

### Detección de Incarnon

- Armas a distancia: se marcan si alguna fila tiene "Incarnon" en `AttackName`.
- Cuerpo a cuerpo: el dataset no incluye filas Incarnon, así que se usa una lista de nombres exactos (`MELEE_INCARNON` en `app.js`). Si salen armas Incarnon nuevas, añádelas ahí.
- La forma Incarnon se puede elegir en `build.html` como **Attack mode** y usa las estadísticas de esa fila (`Incarnon Form` / `Incarnon Form AoE`). Las **evoluciones de Incarnon Genesis** (EVO1–EVO4) están modeladas para las cuatro variantes **Strun, Mk1-Strun, Strun Wraith y Strun Prime** en `data/incarnon.json`, con los valores propios de cada columna de la página `Strun Incarnon Genesis`; el resto de armas siguen pendientes.
- Cada variante Strun muestra un panel **Incarnon Genesis** con un selector por cada tier (EVO2, EVO3, EVO4). El daño y el multishot de EVO2 se aplican a `Normal Attack` y a `Incarnon Form` (no al AoE); la recarga de EVO3 se aplica a la forma Normal; el crítico base de EVO4 (`Commodore's Fortune` / `Brutal Edge`) se aplica a **ambas formas** (Normal e Incarnon/AoE); el estado base de EVO4 se aplica al `Normal Attack` y el estado específico de Incarnon (`Y`/`Z`) a `Incarnon Form`/AoE. La recarga de *Rapid Reinforcement* se suma de forma aditiva a los mods de recarga; *Blazing Barrel* se modela a 5 stacks (+0.25 multishot). El daño plano de EVO2 es **por perdigón**, se reparte proporcionalmente entre los tipos de daño existentes y **sube el daño base del arma antes de los mods**: Strun Wraith pasa de 40 a 64 por perdigón con +24; Strun pasa de 25 a 79 con +54; Mk1-Strun de 18 a 86 con +68; Strun Prime de 54 a 56 con +2.
- No se modelan la carga por weakpoints, la animación de transformación, el cargador separado de 40 cargas de la forma Incarnon, el daño/multishot de EVO2 sobre la fila AoE ni las utilidades Galvanic Reload/Swift Deliverance/+4 punch through de Tenno Targeting. La selección se guarda en la URL como `inc=EVO2,EVO3,EVO4` (índice de la opción; `-1` = ninguna).

### Fórmulas (`WF.calc` en `app.js`)

- `critEff = 1 + CritChance × (CritMultiplier − 1)`
- Daño esperado por disparo: se usa `AvgShotDmg` de la wiki (ya incluye multishot y críticos). Si falta, se calcula `TotalDamage × Multishot × critEff`.
- Cadencia: `EffectiveFireRate` en armas a distancia, `FireRate` en melee (velocidad de ataque).
- `expDps = expDmg × cadencia`; `baseDps` quita el bonus de críticos.
- `procs/s = AvgProcCount × cadencia`.
- `Burst DPS`, `Sustained DPS` y `Lifetime damage` usan los campos de la wiki y, si faltan, se calculan.

### Rankings

`WF.rank(slot, metrica, valor)` compara el ataque contra el ataque principal de cada arma del mismo slot. Los empates comparten posición.

### Estado en la URL

Las páginas guardan su estado en la URL con `history.replaceState`, así que los enlaces se pueden compartir:

- `weapons.html?slot=Melee&q=skana&class=Sword&incarnon=1&advanced=1&sort=expDps&dir=desc`
- `detail.html?weapon=Soma%20Prime&slot=Primary&attack=1`
- `build.html?weapon=Lex%20Prime&slot=Secondary&goal=dps`

## Autobuild de mods

El autobuild busca las 8 mods de `data/mods.js` que **matan antes a un enemigo concreto**, contando los efectos de estado. Está repartido en cuatro archivos:

- `sim.js`: arma y estados (mods, combinación de elementos, stacks). Objeto global `WFSim`.
- `enemy.js`: estadísticas del enemigo según su nivel. Objeto global `WFEnemy`.
- `fight.js`: el combate contra el enemigo (modelo analítico y simulación). Objeto global `WFFight`.
- `build.js`: interfaz, optimizador (búsqueda de mods) y gráficas.

### Qué simula

Cada pellet tira crítico y estado. Cuando la probabilidad de estado supera el 100%, cada golpe garantiza `floor(sc)` procs y la fracción es la probabilidad de un proc extra (110% = 1 proc seguro + 10% de 2 procs; 210% = 2 seguros + 10% de 3). El modelo analítico usa la tasa esperada (`sc` procs por golpe) dentro del modelo de Poisson; la simulación tiro a tiro hace la tirada exacta. Cuando hay un proc, el tipo de estado se elige según el peso de cada tipo de daño en el daño modificado del arma (un arma casi toda de Heat casi siempre aplica Heat). Reglas de cada estado (WARFRAME Wiki, *Status Effect*):

| Estado | Efecto modelado |
|---|---|
| Slash | Sangrado: 35% del daño base por tick × 6. Ignora armadura. Sin límite de stacks |
| Heat | 50% por tick × 6 en un único DoT combinado que se refresca con cada proc nuevo; el strip de armadura sube de 0% a 50% en 4 pasos de 0.5 s (escalado por duración de estado) y se recupera al expirar |
| Toxin / Electricity | 50% por tick × 6; Toxin salta escudos |
| Gas | 50% por tick × 6, máximo 10 nubes; la nube más antigua se sustituye |
| Blast | 30% del daño base tras 1.5 s (escalado por duración); al llegar a 10 stacks detonan todos a la vez sobre el objetivo |
| Viral | Daño a la salud +100%, +25% por stack extra, máximo +325% (10 stacks) |
| Corrosive | Armadura -26%, -6% por stack extra, máximo -80% |
| Cold | Multiplicador crítico +0.1, +0.05 por stack, máximo +0.5; a 10 stacks congela 3 s (escalado) y al descongelar quedan 3 stacks. Tope 4 con Overguard activo |
| Puncture | +5% de probabilidad de crítico por stack, máximo +25% |
| Magnetic | +100% daño a escudos/Overguard, +25% por stack extra hasta +325% (10 stacks); al romper escudo/Overguard aplica un proc forzado de Electricity del 3% del máximo por stack (máx. 30% en 10 stacks) |
| Impact, Radiation, Void | Sin efecto de daño modelado |

Los ticks de daño heredan el crítico del impacto que los provocó y los bonus de facción se aplican dos veces (wiki *Damage/Heat*, *Gas*, *Blast*). Slash, Heat y Toxin tienen 1 s de retardo (ticks en 1..N s); Electricity y Gas empiezan en 0 s (ticks en 0..N-1 s); Blast detona tras su mecha (1.5 s base). N = `floor(6 × multiplicador de duración de estado)` según la fórmula de la wiki (*Damage over Time*), y la duración de estado también alarga Puncture, Cold, Magnetic, Corrosive, Viral, Radiation y la mecha de Blast. Los bonus elemental/de tipo al daño de estado siguen la regla de cada proc (Slash y Blast ignoran los bonus de elemento/tipo; Heat, Toxin, Electricity y Gas usan el bonus directo de su elemento). Galvanized Shot cuenta cuántos tipos de estado distintos hay activos en cada momento.

### Combinación de elementos

Sigue las reglas de la wiki:

- Los mods se leen **de izquierda a derecha y de arriba abajo** (slots 1-4 arriba, 5-8 abajo). Los mods elementales forman una lista ordenada.
- Los elementos **innatos** del arma (Heat, Cold, Electricity o Toxin) cuentan como un **9º slot**: van después de todos los mods. Solo participan si algún mod añade un elemento; sin mods elementales, los innatos se quedan como tipos de daño separados.
- Solo cuenta la **primera aparición** de cada elemento para fijar su posición; las siguientes instancias del mismo elemento suman su daño a esa primera.
- La lista de elementos distintos se combina por pares: 1º + 2º, 3º + 4º. Si sobra uno, queda tal cual. Cold + Toxin → Viral, Heat + Toxin → Gas, Heat + Cold → Blast, Heat + Electricity → Radiation, Cold + Electricity → Magnetic, Toxin + Electricity → Corrosive.

Ejemplos que cubre `WFSim.elementOutcome`: Toxin, Electricity, Heat → Corrosive + Heat; Toxin, Heat, Electricity → Gas + Electricity; Toxin, Electricity, Heat con Cold innato → Corrosive + Blast; Electricity, Toxin, Heat con Toxin innato → Corrosive + Heat (el Toxin innato no cuenta como instancia nueva).

Los elementos combinados se usan para repartir los procs, para el daño y para el bonus de los daños por tiempo. La página indica en qué orden colocar los mods elementales y qué elementos resultan.

### Enemigos

**El enemigo siempre lo defines tú:** eliges su **facción** (fija las curvas de escalado, las debilidades y a qué grupo afectan los mods de facción), sus **estadísticas base** (vida, escudo, armadura y nivel base, que se copian de la página del enemigo en la wiki), su **nivel** (1-9999) y si es **Eximus**. No hay enemigos predefinidos en la interfaz; la lista de `data/enemies.js` (`enemies`) queda solo como referencia de estadísticas base ya comprobadas en la wiki.

**Estadísticas por nivel** (`enemy.js`, fórmulas de la página *Enemy Level Scaling* de la wiki). Valor = base × multiplicador(nivel − nivel base), con una curva f1 para niveles bajos, una curva f2 para niveles altos y una transición suave (smoothstep) entre 70 y 80 niveles por encima del base. Cada facción tiene sus propios coeficientes para vida y escudo (Grineer y Scaldra, Corpus, Infested, Corrupted, Murmur/Sentient, Techrot). La armadura usa una curva común, con mínimo 200 al empezar (si el enemigo tiene armadura) y máximo 2700. **La reducción de daño de los enemigos es 90% × √(armadura / 2700)** hasta el tope de 2700 de armadura (90%; 1000 de armadura = 54,8%; 360 = 32,9%), según la página *Armor* de la wiki. Por encima de 2700 la wiki usa armadura / (armadura + 300), pero el escalado de enemigos ya limita la armadura inicial a 2700.

**Estadísticas base, no escaladas:** los campos del enemigo piden los valores **base** de su página en la wiki (por ejemplo el Butcher: vida 50, armadura 5, nivel base 1), no los valores que muestra la wiki a un nivel alto. Con esas estadísticas el Butcher tiene 360 de armadura a nivel 1000, igual que el control de nivel de la wiki. Si escribes 360 como armadura base, escala hasta el tope de 2700.

**Tope de armadura por unidad (opcional):** algunas unidades no pasan de cierta armadura sin importar el nivel (el Butcher se queda en 360). El campo «Armor cap» lo aplica sobre el valor escalado: la armadura final es la menor entre la escalada, el tope de la unidad y el tope general de 2700. El tope de la unidad gana incluso sobre el mínimo de 200 del arranque (un tope de 150 da 150), y un tope mayor que 2700 no sube el límite general. Vacío o 0 significa sin tope. La URL guarda `cc`, y la lista de `data/enemies.js` admite `armorCap` por enemigo (el Butcher figura con 360, marcado como no verificado: es el valor que indica el responsable del proyecto y no lo encontré en el texto de la wiki). El panel del enemigo indica cuándo la armadura está limitada y cuál sería sin tope.

**Steel Path** (interruptor en la página; página *The Steel Path* de la wiki): el enemigo tiene **+100 niveles** (se muestra, por ejemplo, «level 20 + 100 Steel Path = 120») y **vida y escudo ×2.5**. La wiki actual no lista un bonus de armadura. La URL guarda `sp=1`.

**Eximus:** aumenta la vida y el escudo base según el nivel y añade **Overguard** (base 12 × su propia curva, que escala con nivel − 1).

**Debilidades y resistencias** (desde la Actualización 36 dependen de la facción): ±50% por tipo de daño. Por ejemplo, Grineer +50% a Impact y Corrosive; Corpus +50% a Puncture y Magnetic; Infested +50% a Slash y Heat. Están en `data/enemies.js` (`factions[...].mods`).

**Capas de defensa** (`fight.js`): el daño entra por Overguard, luego escudo, luego vida.

| Capa | Reglas |
|---|---|
| Overguard | Sin armadura ni debilidades. Toxin **no** lo salta |
| Escudo | Sin armadura. Toxin lo salta. Magnetic amplifica el daño al escudo y al Overguard (+100%, +25% por stack, máx. +325%) |
| Vida | Armadura (con Corrosive y Heat quitándola) y Viral aplican. El daño de Slash ignora armadura y debilidades |

**Resultado:** tiempo hasta matar (TTK) y DPS efectivo contra ese enemigo. La puntuación del optimizador es la velocidad de muerte sostenida: el modelo continuo se usa para buscar, el determinista de eventos con enemigos infinitos y stacks persistentes hace el cribado rápido y **la decisión final se toma con una carrera Monte Carlo adaptativa usando `fightSim`** (tiradas reales, Enervate real, sobre-golpe, agrupamiento de procs y shield gate real). La simulación tiro a tiro promedia las muertes de la ventana elegida y muestra la primera muerte por separado. **Capas de defensa:** el escudo tiene un interruptor opcional de *shield gate* y regeneración (ver más abajo); el resto de capas sigue las reglas de la tabla.

### Tres motores, una configuración

1. **Modelo analítico** (`WFFight.engage`). Los procs llegan como un proceso de Poisson y los stacks activos siguen una distribución de Poisson, con los topes promediados de forma exacta. Los stacks empiezan a acumularse **desde que el enemigo reaparece**, así que el efecto de cada estado depende del tiempo transcurrido. Es muy rápido, y sirve para puntuar miles de builds.
2. **Modelo discreto determinista de eventos** (`WFFight.engageDiscrete`). Se usa como **cribado rápido** (10 muertes, 5 de rampa, todas las ordenaciones elementales) de las 16 candidatas pulidas (24 en `thorough`) más 8 candidatas finas extra, y como referencia rápida; ya no es el árbitro final. Modela la situación real del juego: **cuando un enemigo muere, otro idéntico aparece de inmediato y la secuencia no termina**, de modo que **todos los stacks del jugador se conservan entre muertes** (mods Galvanized, arcanos de stacks por muerte, Cascadia Flare, Primary Frostbite/Blight, Conjunction Voltage, Primary Crux, Chipflip, Longbow Sharpshot, Melee Duplicate, Primary Plated Round…), mientras que los estados, el escudo y la vida del objetivo se reinician con cada enemigo. En uso general (`engageDiscrete()` sin `maxKills`) simula hasta 40 muertes (o 600 s); con muertes suficientes se descartan las 5 primeras como rampa y la puntuación es el intervalo medio entre muertes. Primer disparo en t = 0, siguientes cada 1 / cadencia y recarga tras el cargador redondeado. Cada disparo aplica el daño directo esperado por perdigón (multishot fraccional incluido) y los procs esperados por perdigón en ese instante, con el reparto de daño, estado >100%, crítico esperado, procs forzados, conversión, Encumber, Cryogenic y Scourge. Los estados viven con sus propios stacks, topes y temporizadores reales (Viral, Corrosive, Cold, Puncture, Magnetic, Tau, Gas, Blast, etc.). Heat combina todos sus procs en un único DoT que se refresca, Cold congela 3 s a 10 stacks y deja 3 al descongelar, Blast detona a los 10 stacks, Magnetic dispara Electricity al romper escudo/Overguard y el strip de armadura de Heat sube en 2 s. Los DoTs aplican ticks en los instantes de la wiki (Slash/Heat/Toxin en +1..+N s, Electricity/Gas en 0..+N-1 s, con N redondeado hacia abajo según duración) y la muerte se registra en el instante exacto del disparo o tick. Los arcanos y mods con stacks dinámicos llevan sus pilas y temporizadores por disparo. Los procs son expectativas fraccionales, no tiradas aleatorias: la distribución se comprueba con la simulación.
3. **Simulación tiro a tiro** (`WFFight.fightSim`). Comparte las reglas y temporizadores del motor de eventos, pero con tiradas reales pellet por pellet: crítico, daño a cada capa, tiradas de estado, duración de cada stack, Enervate con stacks/reseteo reales y ticks. **Cuando el enemigo muere reaparece enseguida con stacks nuevos de objetivo** (los buffs del jugador se conservan) y la pelea sigue hasta el final de la duración elegida; cuenta las muertes y el TTK. Además expone `steadyTtk`, `steadyRate`, `steadySamples` y `steadyPerRun`: el intervalo medio por run tras descartar `warmupKills` muertes (`steadyPerRun` está alineado por índice de run, con `null` si esa run no mató a nadie; `trace:false` evita construir la traza y desactiva el registro de buffs en esas evaluaciones, salvo `trackStats:true`). También devuelve `buffStats`: mínimo y máximo observados **en todas las runs** de cada uno de los 14 buffs dinámicos rastreados (`enS, gsN, gcN, gdN, gsDurN, galvCdN, arcN, flareStacks, frostSet, voltage, crux, plated, chipHeads, chipTails`), muestreados al inicio, tras cada disparo/tick, tras cada limpieza de expiraciones y en las muestras de traza; `changedStats` sigue existiendo como vista filtrada de los que cambiaron (`max > min`). La gráfica de la UI usa la traza de la run representativa #1; las tarjetas y el panel de stacks resumen todas las runs.

**Carrera Monte Carlo de precisión (`src/engines/precision.ts`):** el optimizador elige la build final con `raceMonteCarlo()`: parte de las 8 mejores entradas deterministas (12 en `thorough`, contando ordenaciones), calcula un horizonte adaptativo por candidata (`horizonForRate`: pasos de 60 s hasta observar ~30 muertes esperadas, máximo 300 s) y lanza 24 runs iniciales por candidata con las mismas semillas. Si la diferencia entre la líder y alguna rival no supera `z = 2,5` errores estándar combinados, añade tandas de 24 runs solo a la líder y a esas rivales hasta separarlas o llegar a 192 runs; si dos candidatas producen muestras idénticas con las mismas semillas, se tratan como empate exacto y no se gastan más runs. La métrica es el intervalo medio entre muertes tras descartar las 5 primeras muertes de cada run.**

**% DPS por ranura — marginal emparejado simulado (`src/engines/marginal.ts`):** el porcentaje que muestra cada slot (los 8 mods, **tu Riven**, el arcano modelado y el bono Progenitor en armas Kuva/Coda/Tenet) ya no usa el modelo analítico ni se normaliza contra el arma sin mods. Para cada variante se construye la misma build **sin ese elemento** (para el Riven, los otros 7 mods) y se simula con `runFightSim`/`fightSim` usando **las mismas semillas por run**, el mismo horizonte (`horizonForRate(ev.rate, 30, 300)`) y las mismas 5 muertes de rampa. Por cada run emparejada válida (ambos lados mataron) se calcula `gain_r = T_sin[r] / T_con[r] - 1`, donde `T` es el intervalo medio entre muertes; el `% DPS` es la media de `gain_r × 100` y su IC 95% es `1,96 × EE` emparejado en puntos porcentuales. Es la ganancia de velocidad de muerte (el DPS efectivo contra el mismo enemigo escala igual) frente a la build sin ese elemento: **no es una cuota del DPS final, no está normalizado al arma sin mods y no es aditivo entre ranuras**; el tooltip muestra definición, ratio de velocidad, runs emparejadas/válidas, horizonte, si se alcanzó el objetivo de confianza o el tope y el IC. `runMarginalStudy()` empieza con 48 runs, añade tandas de 24 hasta 192 y para antes si el IC 95% ≤ `max(0,5 pp, 2% del |valor|)`; cede el hilo entre tandas, informa progreso y se cancela si cambia la build. La UI lo ejecuta en segundo plano tras Simular (`data-marginal="running|done"`), muestra `(+X% DPS ±Y)` o `(n/a % DPS)` si un lado nunca mató, y la nota bajo las ranuras recuerda la definición. En mediciones de ejemplo (25-dic-2026): Braton con Riven +145% estado / +191% multishot `+81,5% ±1,5` con 120 runs; Lex Prime + Secondary Enervate: Galvanized Diffusion `+101,4% ±2,2` y Enervate `+34,9% ±1,0` con 192 runs. La tabla «Stock vs. built» y la columna «Kill speed gained» de estados siguen usando el modelo analítico. Tests `src/engines/marginal.test.ts` (7).

**Límites del cribado determinista:** al ser determinista usa expectativas fraccionales en vez de la distribución completa de tiradas; el orden dentro de un disparo se procesa perdigón a perdigón con esas expectativas. Enervate usa su crítico medio de ciclo solo en el cribado determinista (la simulación y la decisión final llevan stacks reales); los arcanos condicionales cuyo disparador no es un evento de combate (Overcharge, Bulwark, Vendetta, Fractalized Reset, Exposure, Retaliation) usan el valor fijado en el slot; la búsqueda continua sigue usando valores esperados estacionarios para arcanos/mods dinámicos; y las tiradas reales pueden perder daño por sobre-golpe o agrupar procs, por lo que su TTK suele ser algo mayor que la expectativa determinista. El **test de sensibilidad** (`src/engines/engineSensitivity.test.ts`) compara el ranking determinista con la simulación en varias builds reales (Strun Wraith, Lex Prime con Enervate, Soma Prime, Skana y un caso con escudo activado), exige coherencia de orden y dirección del escudo, y mide relaciones de ~1,14–1,36× (~1,76× con escudos): el determinista es optimista, por eso ya no decide la build final. Quedan fuera del todo: efectos de área a otros enemigos, habilidades enemigas, herencia de Heat entre fuentes externas y origen externo de stacks (Blight solo cuenta procs de esta primaria). El **interruptor opcional de escudo enemigo** (apagado por defecto) añade el *shield gate* de la wiki (0,1 s, 5% de fuga de daño directo, los weak points y Toxin lo saltan, los DoTs lo ignoran) y la regeneración de escudos; sus constantes no publicadas por la wiki son aproximaciones explícitas en `src/engines/shield.ts` y se detallan abajo.

**Precisión medida (22-dic-2026):** con la carrera Monte Carlo como árbitro, Lex Prime + Secondary Enervate pasa de una build con 21.023 DPS analíticos a otra con 18.783 DPS analíticos que gana en la simulación real (Enervate con stacks reales y sobre-golpe cambian el orden); Soma Prime y Strun Wraith contra Corpus también cambian de build. Tiempos de optimización medidos con la carrera (incluye búsqueda continua, pulido de 16 candidatas, cribado determinista con 10 muertes y Monte Carlo adaptativo; `trace:false`): Strun Wraith 4,5 s, Lex Prime 1,5 s, Soma Prime 6,2 s, Skana 1,5 s, Soma Prime con Primary Overcharge 6,9 s y Strun Wraith contra Corpus con escudo 16,6 s (la carrera gasta más runs cuando varias candidatas están muy igualadas). La UI mantiene el botón manual `Simular` con `Cargando...`; la contabilidad por defecto de `engageDiscrete()` sigue en 40 muertes/600 s con descarte de 5 para usos externos/tests.

### Optimizador

No prueba todas las combinaciones (con ~70 mods activos por familia serían cientos de millones), pero usa una búsqueda en haz bastante más amplia que un voraz:

1. **Haz global sobre la biblioteca elegible.** Empieza con todos los mods individuales y todos los pares compatibles (hasta 4 elementales, sin conflictos con forzados/Riven ni exclusiones mutuas). A partir del segundo slot mantiene las 20 mejores builds parciales por slot (48 en modo `thorough`) y evalúa las 32 mejores candidatas finales (80 en `thorough`) con el modelo continuo fino. Los subconjuntos elementales no se prefiltran con una única build base: se exploran dentro del mismo haz.
2. **Relleno completo:** el haz sigue añadiendo mods hasta llenar los slots aunque un mod no mejore por sí solo la puntuación actual; las mejoras que necesitan dos o más mods no se cortan antes de tiempo.
3. **Pulido de un mod:** las 16 mejores candidatas (24 en `thorough`) se reevalúan con el modelo fino y se pulen hasta 4 rondas cambiando un mod por cualquier otro compatible de la biblioteca.
4. **Movimientos de pareja:** la mejor build pulida prueba a quitar dos slots y rellenarlos con un haz de ancho 2 sobre toda la biblioteca (hasta 2 rondas) y se vuelve a pulir; así se escapan sinergias de dos mods que un solo swap no encuentra.
5. **Cribado determinista + carrera Monte Carlo:** las candidatas pulidas más 8 finalistas finas extra se criban con `engageDiscrete()` en modo rápido (10 muertes, 5 de rampa, todas las ordenaciones; enemigos infinitos y stacks persistentes). Las 8 mejores entradas (12 en `thorough`) pasan a `raceMonteCarlo()`: 24 runs iniciales por candidata, tandas de 24 a la líder y a las rivales dentro de `z = 2,5` errores estándar, máximo 192 runs, horizonte adaptativo de 60 a 300 s para unas ~30 muertes esperadas, 5 muertes de rampa y semillas comunes; la ganadora es la de menor intervalo medio entre muertes simulado. En empates exactos de muestras no se gastan runs extra.
6. **Caché:** las puntuaciones continuas gruesas, finas y el cribado determinista se memoizan por conjunto de mods durante la optimización; la carrera Monte Carlo solo se ejecuta sobre las entradas finales.

La búsqueda exhaustiva sigue disponible como modo separado: enumera combinaciones una por una con presupuesto y reevalúa los 80 mejores candidatos con el modelo fino.

**Validación:** la versión anterior (solo voraz + cambios de un mod) se perdía sinergias de tres elementales en Soma Prime (5.009 DPS frente a 17.272 óptimos). La versión actual sustituye el voraz por el haz global con todos los pares, añade movimientos de pareja, reevalúa 32 candidatas finas y usa el modelo discreto como cribado y la carrera Monte Carlo como árbitro final; las pruebas de optimización cubren resultados de 8 slots, exclusiones con mods forzados, determinismo y las nuevas métricas discretas. El fixture de paridad se regeneró tras corregir con la wiki los ticks de estado, el doble dip de facción en DoTs, los bonus de proc (Slash/Blast ignoran mods elementales/físicos), Flare aditivo con mods de daño base, Plated Round dinámico y el nuevo `fightSim` unificado; los valores de ejemplo de E2E siguen siendo coherentes con las fórmulas actualizadas (Strun Wraith 79.005 DPS en Normal y 34.198 DPS / 489,6% de estado en Incarnon; Lex Prime con Secondary Enervate 18.783). **Medición de finalistas (22-dic-2026):** pasar de 4 a 12 finalistas por el discreto no cambió el coste total apreciablemente en cinco escenarios medidos (13,08 s → 13,22 s en conjunto; el discreto es pequeño frente a la búsqueda continua) y cambió la build elegida en Strun Wraith contra Corpus (nivel 60, escudo 500): la variante con Primed Chilling Grasp + Primed Tactical Pump gana a la de Primed Cleanse Corpus + Chilling Reload (158,7 vs 128,8 muertes simuladas en 60 s; tasa determinista 6,45 vs 2,79 por s). **Con la carrera Monte Carlo como árbitro final (misma fecha, más tarde):** Lex Prime + Secondary Enervate pasa a una build distinta (18.783 DPS analíticos frente a los 21.023 anteriores; gana en simulación real), Soma Prime y Strun Wraith contra Corpus también cambian de build, y el coste medido queda en 1,5–6,9 s para los escenarios normales y ~16,6 s en el estrés de Corpus con escudos donde varias candidatas quedan casi empatadas y la carrera llega a 192 runs. El test de sensibilidad y los tests de `precision.ts` (`src/engines/precisionRanking.test.ts`) cubren horizonte adaptativo, muestras steady, orden de la carrera, empate exacto y límite de runs.

### Escudo enemigo opcional (shield gate) y regeneración

El interruptor **Enemy shield gate & recharge (approx.)** de la sección Enemigo (URL `sg=1`, apagado por defecto) añade lo siguiente a los tres motores:

- **Shield gate (wiki *Shield#Shield Gating*):** al romperse el escudo el enemigo obtiene 0,1 s de gate. Durante él solo el **5%** del daño directo no-Toxin llega a la vida; los golpes en **weak point** lo ignoran por completo y **Toxin** también lo salta. Los ticks de estado y el daño adicional de estados (Blast, Magnetic break, Empowered) no son daño directo y siguen dañando la vida. El golpe que rompe el escudo también aplica la fuga del 5% a su exceso (el modo esperado reparte la fuga según la fracción de daño débil).
- **Regeneración (wiki *Shield* y *Enemy Level Scaling*):** el retardo depende del daño acumulado a los escudos desde la última recarga; romper el escudo equivale a 200% de daño y da el retardo máximo de **3 s**. La tasa escala con el nivel (salto base por encima del nivel 80) y se acelera mientras recarga; **Magnetic** bloquea la regeneración mientras dure. La wiki solo publica el máximo de 3 s y estas reglas cualitativas; las constantes numéricas son aproximaciones explícitas en `src/engines/shield.ts`: retardo mínimo 1 s, tasa inicial `(4% + 0,05%/nivel hasta 80 + 0,15%/nivel extra encima de 80) × escudo máximo/s`, aceleración `+25%/s` de recarga con tope `3×` a los 8 s. El modelo analítico integra estas reglas con la probabilidad esperada de Magnetic y la fuga media de weak points; el discreto y `fightSim` aplican el gate golpe a golpe.
- **Topes de armadura:** el tope global de 2700 (90% de reducción) y el suelo inicial de 200 siguen activos; el campo opcional **Armor cap** permite el tope inferior por unidad (p. ej. Butcher 360) antes de aplicar Corrosive/Heat, en los tres motores. No se añadió una base automática de topes por unidad: se documenta y se introduce a mano.

Está apagado por defecto para que las builds y fixtures históricas no cambien; con el interruptor activo el caso de prueba de Corpus con escudos muestra una relación determinista/simulación de ~1,76× (el motor esperado no reproduce el agrupamiento aleatorio de procs ni el sobre-golpe), por eso la prueba de sensibilidad admite hasta 2× solo en ese estrés.

### Límites que no tocaremos por ahora (documentados)

- **Fuera de alcance estable:** daño de área a otros enemigos, habilidades enemigas, punch-through, munición máxima/recogidas, escudos/armadura modificados por habilidades, base completa de topes de armadura por unidad, herencia de Heat entre fuentes externas y origen externo de stacks (Blight solo cuenta procs de esta primaria).
- **Simplificaciones aceptadas:** Plated Round solo con recarga completa; arcanos condicionales con disparador externo (Overcharge, Bulwark, Vendetta, Fractalized Reset, Exposure, Retaliation) usan el valor fijado en el slot; el modelo continuo usa valores estacionarios para mods/arcanos dinámicos (el cribado determinista, la carrera Monte Carlo final y `fightSim` no); Enervate usa el crítico medio de ciclo solo en el cribado determinista (la decisión final Monte Carlo lleva stacks reales); las expectativas fraccionales del cribado no reproducen el sobre-golpe aleatorio (diferencia medida ~1,14–1,36× en builds normales), por lo que el determinista ya no elige la build final. El `% DPS` de cada ranura es un marginal emparejado de `fightSim` con IC 95% mostrado (tope de 192 runs por variante): no es un valor exacto libre de error de Monte Carlo, no es aditivo y no sustituye a la tabla «Stock vs. built» ni a la columna de estados, que siguen siendo analíticas.
- **Roadmap de contenido, no de precisión:** resto de Incarnon Genesis fuera de las cuatro variantes Strun (carga/transformación/AoE), melee pesado/slam/slide/finishers, Archguns/Archmelee y optimizador con programación dinámica probabilística.

### Riven (mod personalizado)

El Riven se crea **fuera de los slots**, en la sección «5 · Riven» de la página, y un interruptor («Apply my Riven») decide si se aplica. No se simula cómo funcionan los rivens: es un **mod personalizado** con los números que escribes, tal cual los muestra el juego (en porcentaje; admite negativos; en blanco cuenta 0). Campos: daño, probabilidad crítica, daño crítico, probabilidad de estado, multishot, cadencia o velocidad de ataque, velocidad de recarga, cargador, duración de estado, Impact, Puncture, Slash, un elemento (Heat, Cold, Electricity o Toxin con su %) y daño contra una facción (Grineer, Corpus o Infested con su %).

Cuando está aplicado ocupa **siempre uno de los 8 slots** y no se puede quitar de la build: el autobuild busca las **mejores 7 mods alrededor de él**, tanto en la búsqueda rápida como en la exhaustiva (que prueba combinaciones de 7 mods). El slot concreto solo importa si el Riven tiene un elemento, porque decide su posición en el orden de emparejado de elementos; el autobuild prueba todos los órdenes posibles y coloca el Riven donde mejor conviene, y la tarjeta de la build muestra en qué slot queda y en qué orden poner los elementales. Para quitarlo se apaga el interruptor. La URL guarda `rv=1` y los valores (`rvdmg`, `rvcc`, `rvcd`, `rvsc`, `rvms`, `rvfr`, `rvrl`, `rvmag`, `rvdur`, `rvimp`, `rvpun`, `rvsla`, `rvel`, `rvelv`, `rvfac`, `rvfacv`).

**Disposición:** desde el Hotfix 44.1.3 (22 de octubre de 2026) la disposición de los rivens ya no existe: todos usan el mismo rango de valores, equivalente a la antigua disposición de 1.2. Por eso el Riven de esta página no depende del arma (y los datos de armas ya traen 1.2 en todas, salvo las Exalted, que no admiten rivens). Se quitó la columna «Disposition» de la tabla de armas, y la página de detalle muestra «Fixed range» o «Not available» (Exalted).

Límites: un solo Riven y un solo elemento en él; no hay modo de comparar rivens ni de estimar sus tiradas máximas. La implementación está en `build.js` (`rivenMod`, `ctx.fixed`): el optimizador trabaja con los slots libres y evalúa cada candidato junto al Riven. Desde la actualización del 25-dic-2026 el slot del Riven muestra su `% DPS` con el mismo marginal emparejado simulado que los demás mods (véase arriba): se evalúa la build con los otros 7 mods y las mismas semillas de `fightSim`, en lugar de omitirlo como antes.

### Procs forzados (Hunter Munitions)

**Hunter Munitions** (mod de set, armas primarias: rifles, escopetas, arcos y lanzadores) fuerza un estado de **Slash en cada golpe crítico** con un 30% de probabilidad en rango 5. Esa probabilidad es independiente de la probabilidad de estado del arma y de su reparto de tipos de daño; solo depende de cuántos golpes son críticos. La implementación está en `sim.js` (campo `forceProc`) y en la simulación de `fight.js`:

- **Frecuencia:** procs de Slash forzados por segundo = golpes por segundo × P(golpe crítico) × 30%. P(crítico) es 100% con 100% de probabilidad crítica o más (con Enervate se calcula sobre el ciclo de stacks, por lo que sube). La probabilidad crítica de Puncture (+5% por stack, máximo +25%) **sí se incluye** cuando el arma puede aplicar estado Puncture, contado a stacks máximos (convención de mods condicionales).
- **Un Slash forzado por golpe:** según la wiki, varias fuentes forzadas no dan varios procs en el mismo golpe. Por eso se combinan como sorteos independientes, 1 − (1 − a)(1 − b), y no sumando. Con Hemorrhage o Internal Bleeding (35%) en un golpe crítico que aplica Impact se obtiene 54,5%, o 79% con la cadencia baja (70%), como indica la wiki; hay una prueba automática de esa cifra.
- **Se suma al Slash normal:** el Slash que sale de la probabilidad de estado del arma se cuenta aparte.
- **Daño:** el Slash forzado hace daño como cualquier otro Slash (35% por tick × 6, ignora armadura), por lo que destaca contra enemigos muy blindados y con armas de crítico alto y poco estado.
- **Set Hunter:** el bonus (daño del compañero contra enemigos con Slash) no afecta al arma y no se cuenta; la página muestra cuántas piezas lleva la build.

### Set Vigilante

El set **Vigilante** tiene 6 piezas: 4 mods de arma primaria y 2 de Warframe. Con 1 a 6 piezas, los críticos de las armas primarias tienen un **5%–30% de probabilidad** (5% por pieza) de **subir un tier**: un crítico amarillo (tier 1) pasa a naranja (tier 2), y uno naranja a rojo. Solo mejora críticos que ya han salido; no convierte un golpe normal en crítico.

- **Modelo:** el multiplicador esperado por golpe pasa de `1 + cc × (cm − 1)` a `1 + (cc + vigP × P(crítico)) × (cm − 1)`, donde `vigP = 0.05 × piezas`. En la simulación tiro a tiro (`fight.js`) se tira el dado después de calcular el tier y antes de comprobar el reinicio de Enervate, así que un crítico mejorado cuenta como crítico grande.
- **Solo piezas del arma:** se cuentan los mods Vigilante equipados en el arma. Las piezas de Warframe (Vigilante Vigor, Vigilante Pursuit) no se modelan; la página ya avisa de que suman al contador. Hoy la librería solo tiene *Vigilante Armaments* y *Vigilante Fervor*, así que el máximo modelado es 2 piezas = 10%.
- **Vigilante Fervor** da +45% de cadencia, duplicado a +90% en arcos (`frBow`); el motor elige el valor según la clase del arma.

### Slot de arcano

Debajo de los 8 slots y del Exilus hay un **slot de arcano** (requiere un Arcane Adapter). Se elige el arcano y su rango (por defecto el máximo). La URL guarda `arc` y `arcr`.

**Arcanos secundarios modelados:**

- **Secondary Merciless** (`kind: "killStacks"`): cada muerte añade un stack de daño (hasta 12) por 4 s. Daño por stack según rango. En rango máximo da además +30% de velocidad de recarga pasiva. El bonus es **aditivo con los mods de daño** y afecta a todos los tipos de daño.
- **Secondary Enervate** (`kind: "critStacks"`): cada golpe suma +10% de probabilidad crítica absoluta (se añade después de los mods). Los stacks se reinician tras 1 a 6 críticos «grandes» según el rango. El crítico medio se calcula por ciclos y se sustituye en el modelo.
- **Cascadia Flare** (`kind: "flareStacks"`): cada proc de Heat añade 1 stack de daño secundario durante 10 s, hasta 40 stacks (+480% daño base). **Todos los stacks comparten un único temporizador de 10 s:** cualquier proc de Heat lo refresca para todos los stacks; si pasan 10 s sin un proc de Heat, se pierden todos los stacks de golpe. Empieza en 0 stacks al inicio de la pelea y se acumula en tiempo real. El modelo analítico usa una estimación en estado estable a partir de la tasa de procs de Heat; la simulación tiro a tiro lleva los stacks de verdad.
- **Galvanized Shot** (pistola, máx. 3 stacks, +40% daño directo por tipo de estado único por stack, 14 s): empieza en 0, cada muerte añade un stack. **Galvanized Aptitude** (rifle) y **Galvanized Savvy** (escopeta) usan la misma regla con máximo 2 stacks y 20 s; la parte incondicional de +80% de estado queda siempre activa.
- **Galvanized Crosshairs** (pistola) y **Galvanized Scope** (rifle) (máx. 5 stacks de muerte en punto débil, +40% de probabilidad crítica por stack, 12 s): empiezan en 0, cada muerte en punto débil añade un stack con su propio temporizador; el +120% de probabilidad crítica incondicional ya está en la base. El motor de eventos aplica los stacks reales a la probabilidad crítica de cuerpo y punto débil.
- **Galvanized Diffusion** (pistola, máx. 4 stacks, 20 s), **Galvanized Chamber** (rifle, máx. 5) y **Galvanized Hell** (escopeta, máx. 4): cada muerte añade +30% de multishot aditivo por stack (sobre el multishot base del arma: `P = ms0 × (1 + mods estáticos + stacks × 30%)`), además de la parte incondicional del mod.
- **Galvanized Steel** (melee, máx. 4 stacks, +30% daño crítico por stack, 20 s; el +110% de probabilidad crítica es incondicional) y **Galvanized Elementalist** (melee, máx. 4 stacks, +30% probabilidad de estado por stack, 20 s; el +80% de daño de estado es incondicional).

Todos los arcanos y mods basados en stacks empiezan en 0 al inicio de la pelea y se acumulan durante la simulación; los stacks del jugador se conservan entre enemigos. La página muestra bajo **«Stacks reached during simulation (all N runs)»** una fila por **cada** buff dinámico configurado en la build, aunque no haya llegado a activarse: `Nombre: mín–máx / tope stacks = stat inicial – stat en el máximo observado`, calculado con las mismas fórmulas que `playerStats()` en el motor de eventos. Si el máximo observado no alcanzó el tope, se añade el valor teórico en el tope (`cap N: ...`); para buffs sin tope fijo (Secondary Enervate) se muestra el rango observado y el tooltip indica que no tiene tope y que se reinicia tras 6 críticos grandes. Los buffs binarios (Shotgun Chipflip Heads/Tails, Primary Plated Round) se muestran como `inactive – active`; Plated Round enseña el bonus de daño base y su tope. El tooltip de cada fila explica activador, duración, tope y si el rango incluye solo los mods estáticos más ese buff (los demás buffs dinámicos se suman aparte). El panel usa los valores reales del arma equipada (por ejemplo Galvanized Aptitude, no «Galvanized Shot»; Primary/Secondary/Melee Merciless o Deadhead según el arcano real).

**Cómo decae** (suposición, tomada de la wiki para Secondary Dexterity y los mods Galvanized): cuando el temporizador expira sin refrescarse, se pierden los stacks. Para Cascadia Flare se pierden todos a la vez; para Galvanized y Secondary Merciless se pierde uno por cada intervalo de temporizador transcurrido. Los stacks del jugador se conservan cuando el enemigo reaparece.

**Cómo se calcula** (`fight.js`): para los arcanes de muerte (Merciless, Galvanized) el daño depende de las muertes recientes y las muertes dependen del daño. El modelo analítico pelea contra el enemigo una y otra vez hasta que el número de stacks se estabiliza (últimas 20 muertes). La simulación tiro a tiro lleva los stacks y el temporizador de verdad. La página muestra cuántos stacks se conservan al empezar cada pelea y cuánto acelera el arcano la muerte. «Stock vs. built» incluye el arcano en ambos lados.

**Secondary Enervate** (`kind: "critStacks"`): cada golpe suma **+10% de probabilidad crítica absoluta** (se añade después de los mods: un Lato con 7 stacks tiene 10% + 70% = 80%). Los stacks se reinician tras 1 a 6 críticos «grandes» según el rango (crítico de tier 2 o más, los números naranja o rojos, que solo aparecen con más de 100% de probabilidad crítica). Como lo que cuenta es el crítico medio por golpe, se calcula una vez y se sustituye en el modelo: los golpes forman ciclos que empiezan en 0 stacks y terminan al llegar al número de críticos grandes del rango, y el promedio es (suma esperada del crítico por ciclo) / (golpes esperados por ciclo). La implementación está en `sim.js` (`critStackAvg`) y la simulación lleva los stacks golpe a golpe. **Validación:** coincide exactamente con la fórmula AFCC de la wiki a partir de 190% de crítico base, y queda por encima de ella como máximo 0,76 puntos porcentuales en el resto (ese rango difiere de la wiki en algún detalle que no pude identificar; el efecto es de ~0,3% en daño). Su efecto es mayor con crítico bajo y se reduce al subir el crítico propio, por lo que el optimizador puede dejar de usar mods de crítico al equiparlo. Simplificaciones: cada proyectil cuenta como un golpe (la wiki dice que los perdigones de escopeta no cuentan por separado y que varios golpes del mismo tick cuentan como uno), el límite de 30 activaciones por segundo y los golpes a varios enemigos a la vez no se modelan.

### Búsqueda exhaustiva (toggle)

El interruptor **Exhaustive search** de la página prueba las combinaciones una por una, con barra de progreso, tiempo estimado y botón para detenerla en cualquier momento. Solo se evalúan combinaciones que llenan todos los slots (hasta 8), sin mods incompatibles y con un máximo de 4 elementales.

- **Rifle, escopeta y melee**: con bibliotecas grandes (por ejemplo los 109 mods de rifle o los 106 de melee) la búsqueda exhaustiva usa el mismo sistema de presupuesto y mejores candidatos que las secundarias; con bibliotecas pequeñas prueba todas las combinaciones al instante.
- **Secundarias** (41 mods, unos 95 millones de combinaciones): no caben en una pasada rápida, así que un selector de **presupuesto** limita cuántas se prueban: Fast (~300 mil, segundos), Deep (~3 millones, un par de minutos), Maximum (~30 millones, ~15 minutos) y Complete (todas, ~1 hora; los tiempos dependen del equipo). Con un presupuesto menor que el total, se buscan las mejores K mods: las de la búsqueda rápida más las que más aportan al sustituirlas en esa build.
- La búsqueda gruesa usa un modelo más barato (6 pasos de tiempo) y los 80 mejores finalistas se re-evalúan con precisión. El resultado nunca es peor que la búsqueda rápida: si la exhaustiva no la mejora, la página lo dice; si la mejora, indica en cuánto.

La implementación está en `build.js` (`Enumerator` y `startExhaustive`): un enumerador iterativo de combinaciones que cede el control cada ~30 ms para no congelar la página.

Objetivo: solo `dps` («Fastest kill», menor TTK). Los antiguos `crit` (Crit focus) y `status` (Status focus) se retiraron; una URL con `goal=crit` o `goal=status` cae a `dps`.

Escenario ajustable en la página: facción, estadísticas base, nivel y Eximus del enemigo; duración de la pelea simulada (30 s, 1 min, 2 min, 5 min); incluir o no el tiempo de recarga; contar o no los mods condicionales; y el porcentaje de golpes a punto débil (0/25/50/100%). La URL guarda estos valores (`cf` facción, `ch` vida, `cs` escudo, `ca` armadura, `cc` tope de armadura, `cb` nivel base, `level`, `eximus`, `time`, `sp`, `reload`, `cond`, `weak`, `arc`, `arcr`, `goal`). Los enlaces antiguos con `enemy=<nombre>` siguen funcionando: sus estadísticas se usan como valores iniciales.

Familia de mods según el arma: melee → `melee`; secundaria → `pistol`; primaria con clase Shotgun → `shotgun`; el resto → `rifle`. Las armas de clase "Exalted Weapon" no se pueden modear.

- **Mods forzados:** hasta 8 (7 con Riven activo) en `state.forcedMods`; el autobuild los coloca como `fixed` y nunca los vuelve a elegir de `lib`. `optimize` no puede superar `SLOT_COUNT` (subconjuntos limitados por `slotsFree`). `cacheKey` incluye Riven, `forcedMods`, `exilus`, arcanos, escenario, armas y mods desactivados. La UI usa `ModSelect` (búsqueda por nombre, navegación con flechas/Enter, Escape y botón ×).

### Mods de capacidad de cargador

Verificación y detalle completo en [`docs/magazine-capacity-mods.md`](magazine-capacity-mods.md). Los 15 mods de cargador (`Magazine Warp`, `Primed Magazine Warp`, `Wildfire`, `Tainted Mag`, `Magnetic Capacity`, `Ammo Stock`, `Primed Ammo Stock`, `Atomic Fallout`, `Shotgun Elementalist`, `Burdened Magazine`, `Slip Magazine`, `Primed Slip Magazine`, `Ice Storm`, `Tainted Clip` y `Stockpiled Blight`) están en `mods.json` con sus valores de rango máximo, `verified: true` y `wiki`. `Combo Fury` está en melee como `modeled: false`, `onlyClasses: ['Glaive']`.

- **Cargador:** `mag` se suma en `configure()` (`b.mag`); el tamaño final es `round(base.mag0 × (1 + b.mag))` y ese entero se usa tanto en el ciclo analítico (`computeCycle`, `eff = m / (m / rate + rel)`) como en `fightSim` (`cfg.mag`). Ejemplos de la wiki: Strun 6 × 1.60 = 9.6 → 10; Exergis 1 × 1.60 = 1.6 → 2; Braton 45 × 1.30 = 58.5 → 59; Kunai con Stockpiled Blight + Ice Storm + Slip Magazine = 10 × (1 + 2.00 + 0.40 + 0.30) = 37.
- **Excepciones:** `prepare()` marca `noMagBonus` para Bows, Epitaph/Epitaph Prime y ataques Incarnon; `configure()` pone `b.mag = 0` en esos casos. `Shotgun Elementalist` usa `sdmg: 0.9` (mismo pool que `Pistol Elementalist`) además de `mag: 0.6`; `Wildfire`, `Magnetic Capacity` y `Atomic Fallout` llevan `elem`/`element` (Heat, Magnetic y Radiation; los combinados se añaden directos). `Tainted Mag` (`rl: -0.33`), `Tainted Clip` (`rl: -0.30`) y `Burdened Magazine` (`rl: -0.18`) alargan la recarga con la fórmula existente `reload0 / max(0.05, 1 + rl + extra)`.
- **Restricciones:** `excludeClasses` (Tainted Mag: Bow/Crossbow/Sniper Rifle), `onlyClasses` (Combo Fury: Glaive), `requiresWeapons` (Stockpiled Blight: Kunai/Mk1-Kunai) y `excludes` (Magazine Warp/Primed Magazine Warp, Ammo Stock/Primed Ammo Stock, Slip Magazine/Primed Slip Magazine) se aplican en `applicable()`, `forcedModOptions()` y `forcedModChoices()`. `Stockpiled Blight` modela el +200% de cargador; su efecto radial Blight no se modela y queda en la nota. `Combo Fury` queda desactivado porque solo buffea a la secundaria tras una muerte melee.

### Mods primarios

Verificación y tabla completa de los 181 mods no-PvP en [`docs/primary-mods.md`](primary-mods.md). Se revisaron las listas Primary Mods (10), Rifle Mods (81), Shotgun Mods (86), Sniper Mods (11), Bow Mods (8) y Assault Rifle Mods (13): 207 únicos, 26 exclusivos de PvP/Conclave quedan fuera y 181 están en `mods.json` con `verified: true` y su URL wiki (34 ya existían y 147 son nuevos). La biblioteca queda con 109 mods de rifle y 91 de escopeta.

- **Familias y restricciones:** los mods de Primary Mods se añadieron a rifle y escopeta; Rifle, Sniper y Bow van a la familia rifle y Shotgun a la familia escopeta. `requiresWeapon(s)`, `excludeWeapons`, `onlyClasses` y `excludeClasses` se aplican en `applicable()`, `forcedModOptions()` y `forcedModChoices()`. Tainted Mag excluye Bow/Crossbow/Sniper Rifle; los mods de Sniper y Bow usan sus clases; Split Flights excluye las armas que lista la wiki; Amalgam Daikyu Target Acquired y Spring-Loaded Broadhead son solo para Daikyu/Daikyu Prime.
- **Campos modelados:** `dmg`, `fdmg`/`faction` (Bane/Cleanse ×1.30 y ×1.55), `cc`, `cd`, `sc`, `ms`, `fr`/`frBow` (Speed Trigger, Shred, Primed Shred, Vile Acceleration, Critical Delay), `mag`, `rl`, `elem`/`element` (Wildfire, High Voltage, Malignant Force, Rime Rounds, Thermite Rounds, Blaze, Charged Shell, Chilling Grasp, Chilling Reload, Contagious Spread, Incendiary Coat, Magnetic Strafe, Primed Charged Shell, Primed Chilling Grasp, Primed Cryo Rounds, Radiated Reload), `sdmg` (Rifle Elementalist), `dur` (Hunter Track, Continuous Misery, Fanged Fusillade, Lingering Torment, Sweeping Serration), `impact`/`puncture`/`slash` y `punctureStacks` (Crash Course, Full Contact, Fanged Fusillade, Piercing Caliber, Breach Loader, Rupture, Sawtooth Clip, Piercing Hit, Disruptor, Flechette, Shredder, Sweeping Serration), `dmgPerStatus` (Galvanized Aptitude/Savvy), `procConvert` (Internal Bleeding, Magnetic Welt), `forceProc` (Hunter Munitions), `wpd`/`wpcc` (Primary Acuity, Target Acquired, Amalgam Daikyu Target Acquired), `locks` (Cannonade, Primary Acuity), `excludes` (pares normal/Primed, Galvanized, Critical Delay/Point Strike, Firestorm, Shred, Split Flights/Split Chamber) y `conditional` (Argon Scope, Bladed Rounds, Catalyzer Link, Galvanized Aptitude/Chamber/Scope, Laser Sight, Motus Setup, Nano-Applicator, Proton Jet, Repeater Clip, Shrapnel Shot, Spectral Serration, Spring-Loaded Chamber, Split Flights, Aero Agility).
- **Pilas y aproximaciones:** Galvanized Aptitude y Savvy usan 2 pilas de +40% (+80% por tipo de estado); Galvanized Chamber y Hell dan +230% de multishot total (5 y 4 pilas de +30% respectivamente); Galvanized Scope da +320% total (5 pilas de +40%). Los condicionales se cuentan activos o a pilas completas cuando «Count conditional mods» está activo. Target Acquired y Amalgam Daikyu Target Acquired se modelan como `wpd`; los bonuses de mira por francotirador y el lifesteal/recuperación de flechas de Amalgam Daikyu no se modelan. Split Flights usa sus 4 pilas completas y no modela la precisión.
- **Desactivados (`modeled: false`):** Exilus y utilidades sin daño a un objetivo (Aero Periphery, Combustion Beam, Shivering Contagion, Vigilante Offense, Vigilante Supplies, Adhesive Blast, Aerial Ace, Agile Aim, Ammo Drum, Cautious Shot, Eagle Eye, Firestorm, Hush, Metal Auger, Primed Firestorm, Primed Stabilizer, Stabilizer, Terminal Velocity, Twitch, Broad Eye, Counterbalance, Double-Barrel Drift, Fatal Acceleration, Galvanized Acceleration, Lock and Load, Narrow Barrel, Primed Counterbalance, Primed Shotgun Ammo Mutation, Seeking Force, Shell Compression, Shotgun Ammo Mutation, Silent Battery, Snap Shot, Soft Hands, Harkonar Scope, Primed Sniper Ammo Mutation, Sharpshooter, Sniper Ammo Mutation, Guided Ordnance, Gun Glide, Overview, Primed Rifle Ammo Mutation, Rifle Ammo Mutation, Tactical Reload, Arrow Mutation, Thunderbolt) y los que dependen de la primera bala o de la distancia (Charged Chamber, Primed Chamber, Spring-Loaded Broadhead). Los Exilus aparecen en el selector del slot Exilus; el resto queda en la biblioteca con su motivo.
- **Pruebas:** `src/engines/primaryMods.test.ts` (8 tests) cubre cobertura de los 147 nuevos con wiki, exclusión de PvP, restricciones de clase/arma, Exilus, campos desactivados y mecánicas; E2E cubre biblioteca, Exilus, `/info` y los nuevos valores de Strun Wraith.

### Mods melee

Verificación y tabla completa en [`docs/melee-mods.md`](melee-mods.md). La página **Melee Mods** tiene 115 mods únicos: 11 son exclusivos de PvP/Conclave y quedan fuera; los 104 restantes están en `src/data/mods.json` con `verified: true` y su URL wiki (10 ya existían y 94 son nuevos), más Sensate Strike y Caustic Span de Update 45. La biblioteca queda con **106 mods melee**: 64 modelados y 42 `modeled:false` con su motivo.

- **Campos y reglas:** `dmg`, `elem`/`element`, `impact`/`puncture`/`slash`, `punctureStacks`, `cc`, `cd`, `sc`, `sdmg`, `dur`, `fr`, `faction`/`fdmg`, `dmgPerStatus` (Condition Overload) e `excludes`/`onlyClasses`/`exilus`. Los valores físicos usan las tablas actuales de la wiki tras Update 45 (Auger Strike +180% Puncture y +1 stack máximo, Buzz Kill +180% Slash y +45% duración de estado, Collision Force +180% Impact y +60% daño base, Heavy Trauma +150%, Primed Heavy Trauma +275%, Jagged Edge +150%, Rending Strike +90% Slash / +110% Puncture, Sundering Strike +150%, Amar’s Contempt +60% Slash).
- **Condicionales:** Berserker Fury (2 pilas de muerte, +70%), Blood Rush (+440% crítico a 12× combo), Weeping Wounds (+440% estado a 12× combo), Galvanized Steel (4 pilas: +110% crítico y +120% daño crítico), Galvanized Elementalist (4 pilas: +80% daño de estado y +120% estado), Condition Overload (+80% de daño por tipo de estado único activo, con el modelo de estados del objetivo), Enduring Affliction (+100% estado contra Lifted), Proton Snap (+100% Toxina y +50% estado tras 2 s de Wall Latch) y Strain Infection (+160% daño crítico con 8 Cysts y set Strain completo) se cuentan activos/a pilas completas cuando «Count conditional mods» está activo (`conditional: true` en datos; `opts.cond` decide la bonificación del set Gladiator).
- **Sets:** se añaden Amar, Boreal, Nira, Gladiator, Sacrificial, Motus, Proton, Strain y Tek a `MODS_DATA.sets`. Sacrificial Pressure/Steel se escalan ×1.25 en su estadística principal y pasan a +41.3% de daño a Sentients cada uno cuando ambos están equipados (`configure` y `fxText` reciben `sacrificialActive`); el set Gladiator suma `0.10 × 11` de crítico aditivo por pieza melee equipada a 12× combo mientras `opts.cond` no sea `false`.
- **Restricciones y Exilus:** `onlyClasses` para Amar’s Contempt (Dual Daggers), Boreal’s Contempt (Polearm), Nira’s Contempt (Whip), Covert Lethality (Dagger) y los mods de Glaive (Power Throw, Combo Killer, Quick Return, Rebound, Volatile Quick Return, Volatile Rebound, Whirlwind, Combo Fury); `excludes` para variantes normal/Primed/Sacrificial/Galvanized/Amalgam, Sacrificial/True Steel/Galvanized Steel, Fever/Heavy Trauma, Reach/Primed Reach, Smite/Primed Smite, Melee/Galvanized Elementalist, Reflex Coil/Galvanized Reflex y pares de rebote Glaive. Los 11 Exilus melee (más Whirlwind en Glaives) aparecen en `exilusOptions()` como `modeled:false` con su motivo.
- **Desactivados (`modeled:false`):** ataques pesados, slam, slide, finishers, lanzamientos/rebotes de Glaive, rango, bloqueo, duración/inicio de combo, Tennokai, energía, curación, afinidad de arma secundaria y utilidad quedan listados con su motivo. No se modelan el contador de combo en el tiempo, multiplicadores de ataque pesado ni estancias.
- **Pruebas:** `src/engines/meleeMods.test.ts` (9 tests) cubre los 106 mods, PvP fuera, valores, restricciones, Exilus, conflictos, oferta al optimizador, mecánicas directas, set Sacrificial, set Gladiator y Condition Overload; E2E cubre biblioteca melee, Exilus y mods desactivados.

### Update 45: Tau (implementado)

- **Tipos nuevos:** `Tau`, `Bind`, `Marrow`, `Rend` están en `TYPES` y `DamageType` (al final, para no alterar el reparto de estados de builds antiguas). `Tau` es daño físico especial: los mods Tau (`elem` con `element:'Tau'`) suman al daño base como un elemental.
- **Combinación Tau + IPS:** hace falta un mod Tau y al menos un mod que modifique Impact/Puncture/Slash, y que el arma tenga ese tipo físico en su daño base (`base.share`). `pickTauPhys()` elige el primer tipo físico moddado en orden de mods (Impact → Puncture → Slash dentro de cada mod); con un Riven que modifica IPS también cuenta, aunque sea negativo mientras el daño físico resultante sea > 0. El tipo combinado (Bind/Marrow/Rend) recibe la suma del daño físico moddado de ese tipo y el daño Tau; el resto de tipos quedan igual. Si no hay IPS válido, Tau queda como daño Tau independiente. `orderings()` explora las variantes de orden necesarias para que el optimizador pruebe los emparejamientos posibles.
- **Estado Tau:** cada stack da +10% de Status Chance Vulnerabilidad (multiplicativo sobre la status chance de la fuente), máximo 10 stacks (+100%, ×2), con 8 s por stack. En `configure()` se guardan `lamNat` (procs naturales) y `lamExtra` (procs forzados/conversión/arcanos); `ratesAt(cfg,t)` multiplica solo los naturales por `tauMultAt(cfg,t)` (curva esperada de stacks) para el motor analítico. En `fightSim()` los stacks de Tau se llevan en tiempo real y la status chance de cada golpe se multiplica por `1 + 0.10 × stacks`; los procs forzados no se multiplican. En `without(cfg,'Tau')` se desactiva `tauActive` para el cálculo de contribución.
- **Puncture:** `punctureCC(n,max)` acepta tope variable; `punctureStacks` en un mod suma a `cfg.pMax` (Bore: 6). `stateAt`/`fightSim`/`simulate` usan `cfg.pMax`.
- **Bind/Marrow/Rend:** sus efectos (agrupación, redirección de daño, orbes) no afectan al TTK de un objetivo único en esta herramienta; cuentan como tipos de daño/estado independientes (reparto y Galvanized Shot). No hay DOT para ellos.
- **Mods:** `elem` con `element:'Corrosive'`/`'Magnetic'`/`'Radiation'` se añaden como daño directo sin emparejamiento (Caustic, Accelerated Isotope, Magnetic Might). `Focus Fire`/`Overkill`/`Crack Shot` usan `wpd` + elemento. `Exploitation`/`Death Sender`/`Final Mercy` (Mercy) y `Point Attraction` (Void) son `modeled:false`.
- **Set Kinbound:** con 1 pieza cada mod da su valor normal; con 2 piezas cada mod multiplica su stat primario ×1.25 (+275% dmg / +165% cadencia) y cambia su `fdmg` de Sentient a 0.70. El motor suma los bonus de facción (`1 + 0.70 + 0.70 = 2.40` contra Sentients); pendiente confirmar si el juego los suma o multiplica. La UI (`fxText`) muestra los valores base con 1 pieza (+220%/+132%, ×1.33) y los efectivos con las 2 piezas (+275%/+165%, ×1.70).
- **Arcanos:** los 20 del slot Secondary están en el desplegable según la wiki (detalle y límites en [`docs/secondary-arcanes.md`](secondary-arcanes.md)); 18 están modelados y **Secondary Outburst y Secondary Surge están desactivados** (`modeled:false`, en rojo con el motivo en hover). Los arcanos condicionales (Overcharge, Accuracy, Akimbo, Kinship, Dauntless, Melee Scourge) se controlan desde el slot del arcano: todos los interruptores empiezan activados y **Secondary Kinship empieza en 3 buffs** (ejemplo de la wiki); Auto arcanes evalúa Kinship con 3 buffs, pero seleccionándolo manualmente se puede usar el campo Active Warframe buffs (0–99). `Shotgun Chipflip` (`chipflip`) simula temporizadores reales de 5 s y usa uptime estacionario exacto en analítico; en el motor de eventos (determinista y `fightSim`) los buffs Heads/Tails activos suman su +150% de probabilidad crítica / +150% de daño crítico (aditivo con mods, siguiendo la wiki; el código ya no resta el uptime analítico de la base estática); `Melee Scourge` (`randomStatus`) añade procs extra con su interruptor; `Primary Darkshot` sigue `modeled:false`. `Secondary Encumber` usa fórmula exacta por disparo (estado >100% y multishot fraccional), `Secondary Cryogenic` modela lotes de 3 Cold con `batchStackExpectation`, `Secondary Shiver` aplica excepciones multiplicativas por arma y `Secondary Enervate` agrupa impactos por disparo con tope de 30/s en simulación. `Secondary Dauntless` (`baseDamage`) y `Secondary Targe` (`utility`, defensiva) ya no están como no modelados. En total hay **51 arcanos de arma** en `arcanes.json`: 46 activos (incluidos 13 de utilidad sin daño a un objetivo único) y 5 desactivados (`modeled:false`: Primary Darkshot, Primary Debilitate, Primary Compression, Secondary Surge y Secondary Outburst). Los 28 nuevos de Primary, Longbow, Shotgun y Melee están verificados en [`docs/primary-melee-arcanes.md`](primary-melee-arcanes.md): `Primary Frostbite` y `Primary Blight` (`procStacks` con `sharedStacks()` y bucle de multishot), `Primary Crux` (`crux`: stacks esperados por puntos débiles que alimentan probabilidad de estado aditiva y Ammo Efficiency con tope 75% resolviendo el ritmo sostenido), `Primary Plated Round` (`platedRound`: `15 × √(5 × cargador) × fracción recargada`, promedio sostenido sobre el tiempo de disparo del cargador; excluye arcos, cargadores de batería con `AmmoType: None` y melee), `Primary Bulwark` (`warframeArmorDamage` aditivo), `Primary Overcharge` (`conditionalMultishotEnergy` aditivo), `Primary Deadhead`/`Primary Merciless` (`killStacks`; Deadhead solo Weak Point kills y +30% multiplicador de headshot), `Fractalized Reset` (`conditionalReload`), `Longbow Sharpshot` (`nextShotWeak`: factor esperado `1 + 300% × P(punto débil en el disparo anterior)`, solo `cls: Bow`), `Shotgun Vendetta` (`conditionalMultishotReload` aditivo, solo `cls: Shotgun`), `Melee Doughty` (`doughty`: `round(share Puncture × status chance moddada en % × 0.1 × 1.0, 1 decimal)` al multiplicador crítico, tope +50x), `Melee Careen` (`frozenDamageMult`: ×2.5 al llegar a 10 stacks de Cold por procs melee), `Melee Duplicate` (`duplicateCrit`: multiplicador directo `1 + P(tier 1)`), `Melee Exposure` (`conditionalElement`: +60% Corrosive directo por stack, máx. 4) y `Melee Retaliation` (`shieldDamage`: `30% × floor(escudos/200) + 15% × floor(overshields/200)` aditivo). Las utilidades (Primary Exhilarate, Primary Obstruct, Primary Dexterity, Melee Afflictions, Melee Assimilation, Melee Animosity, Melee Crescendo, Melee Fortification, Melee Influence y Melee Vortex) no cambian el daño a un objetivo único y muestran su nota; Primary Debilitate y Primary Compression quedan `modeled:false`.

- **Vesper 77 (pasiva y Leaded Gas):** la pasiva de puntería suma +40% de daño crítico (`opts.passive.cd = 0.4` → `b.cd += 0.4` en `configure`), aditivo con mods como Target Cracker y activo solo con «Count conditional mods». *Leaded Gas* es exclusivo de Vesper 77 (`requiresWeapon`), requiere weak point hits (`requiresWeakPoint`) y condicionales: `elem: 3` de Gas directo, `sc: 3` y `bonus.Gas = 3` (también multiplica el DoT de Gas). Se aproxima a uptime completo; no se simula el temporizador de 6 s ni la retroactividad de nubes.

### Desplegables, arcanos y mods desactivados

Todos los desplegables de la webapp (clase de arma, modo de ataque, facción, weak point hits, presupuesto exhaustivo, Riven, evoluciones Incarnon, Exilus, elemental bonus, arcanos y mods forzados) usan `ComboSelect`: un combobox buscable con `role="combobox"`/`listbox` y navegación por teclado. Las opciones desactivadas (arcanos `modeled:false`, mods `modeled:false` o mods marcados como no poseídos) aparecen en rojo con `aria-disabled="true"`, no se pueden seleccionar y muestran el motivo en `title` al pasar el ratón; también se muestran en rojo en la biblioteca de mods y en `/info`.

El estado de los arcanos condicionales vive en `BuildState.arcState`: booleanos `overcharge`, `accuracy`, `akimbo`, `dauntless`, `scourge`, `primaryOverchargeActive`, `vendettaClose` y `fractalResetActive` (`true` por defecto) y numéricos `primaryOverchargeEnergy` (1000), `warframeArmor` (1500), `meleeExposureStacks` (4), `retaliationShields` (2800), `retaliationOvershields` (1600) y `kinshipBuffs` (3 por defecto, manual 0–99). Se serializa en la URL solo si cambia (`overcharge=0`, `accuracy=0`, `akimbo=0`, `dauntless=0`, `scourge=0`, `buffs=N`, `primaryovercharge=0`, `maxenergy=N`, `wfarmor=N`, `vendetta=0`, `fractal=0`, `exposure=N`, `shields=N`, `overshields=N`). `autoArcConditionState()` solo fuerza `kinshipBuffs: 3` al buscar con Auto arcanes. `cacheKey` incluye `JSON.stringify(state.arcState)`.

### Enlaces a la WARFRAME Wiki

- **Datos:** cada fila de `primary_weapons.json`, `secondary_weapons.json` y `melee_weapons.json` guarda `Wiki`; cada mod y set de `mods.json`, cada arcano de `arcanes.json` y cada facción de `enemies.json` guardan `wiki` (las facciones también `wikiDamage`, `shield`, `armor` y `statNote`). `src/data/wiki.json` (`WIKI_DATA`) guarda `home` y las páginas compartidas de mecánicas/actualizaciones.
- **Script:** `node scripts/add-wiki-links.mjs` rellena o actualiza esos campos; contempla `Vinquibus (Primary|Melee)` → `Vinquibus`, `Dark Split-Sword (...)` → `Dark_Split-Sword` y `Hell’s Chamber` → `Hell's_Chamber`. `Neutralyst` enlaza a `Factions` porque no tiene página propia.
- **UI:** botón/fila Wiki en el detalle del arma; enlaces en nombres de ranuras y biblioteca de mods, panel de arcanos, resumen de sets, facción enemiga en Build y `/info`, donde todos los arcanos (los 51 de `arcanes.json`; `WIKI_DATA.missingArcanes` queda vacío), mods, armas, sets y facciones mencionados enlazan a la wiki; las etiquetas de mods/arcanos llevan ↗ y clase `.info-tag-link`. La sección «Disabled weapon arcanes» de `/info` muestra una tarjeta por arcano con `modeled:false` (slot, efecto a rango 5 desde `effect`, motivo desde `disabledReason`, nota en `title` y enlace wiki).

### Suposiciones y límites

Un solo objetivo a la vez, efectos de área ignorados, la probabilidad de estado puede superar el 100% (procs garantizados + fracción) pero las conversiones forzadas tipo Hemorrhage siguen limitadas a un proc forzado por tipo y golpe. En el ranking discreto (determinista) los procs son expectativas fraccionales y no tiradas; Enervate usa el crítico medio de ciclo en el ranking (la simulación lleva pilas reales); los arcanos condicionales externos (Overcharge, Bulwark, Vendetta, Fractalized Reset, Exposure, Retaliation) usan el valor fijado en el slot; la búsqueda continua usa valores esperados estacionarios para los arcanos/mods con stacks dinámicos. El ranking discreto (`engageDiscrete`) y `fightSim` sí modelan **enemigos infinitos con todos los stacks del jugador persistentes entre muertes** (Galvanized y arcanos de muerte incluidos), con el test de sensibilidad como guarda. **Opcionalmente** (`sg=1`) se modelan shield gate (0,1 s / 5% / weak points y Toxin lo saltan / DoTs lo ignoran) y regeneración de escudo con retardo hasta 3 s, tasa escalada por nivel, aceleración y bloqueo por Magnetic; las constantes no publicadas por la wiki son aproximaciones explícitas en `src/engines/shield.ts` y el modelo continuo aproxima el gate con la fuga media. El tope global de armadura es 2700 y el campo opcional `Armor cap` aplica topes inferiores por unidad antes del strip. **No se modelan:** headshots geométricos, habilidades de los enemigos, atenuación de daño de enemigos, herencia de Heat entre fuentes externas, recargas parciales de Plated Round, daño de área a otros objetivos, punch-through, munición máxima/recogidas ni el origen externo de stacks de arcanos (por ejemplo Blight solo cuenta procs de esta primaria); Archguns/Archmelee, el resto de Incarnon Genesis y el melee pesado quedan como roadmap de contenido. Las mods condicionales se calculan activas o a pilas completas cuando su condición no es un evento rastreado; los arcanos condicionales tienen controles propios en el slot del arcano (interruptores activados por defecto; Secondary Kinship empieza en 3 buffs y Auto arcanes lo evalúa con 3, aunque manualmente admite hasta 99). No considera capacidad de mods, polaridades ni Rivens; los arcanos modelados se detallan arriba y en [`secondary-arcanes.md`](secondary-arcanes.md) y [`primary-melee-arcanes.md`](primary-melee-arcanes.md), los mods de cargador en [`magazine-capacity-mods.md`](magazine-capacity-mods.md), el árbol primario en [`primary-mods.md`](primary-mods.md), el árbol melee en [`melee-mods.md`](melee-mods.md) y los 27 mods de pistola verificados (Embedded Catalyzer modelado; Synth Charge, Tomes y Exilus desactivados con su efecto real) en `pistolMods.test.ts`. **Es una estimación, no un simulador exacto del juego.**

**Sobre los datos de enemigos:**

- `data/enemies.js` (`enemies`) solo incluye, como referencia, los enemigos cuyas estadísticas pude leer en la wiki (Corpus, Scaldra, Amalgam y unos pocos Grineer e Infested). Las facciones Orokin, Sentient, Murmur, Techrot, Kuva Grineer e Infested Deimos ya tienen escalado y debilidades; basta elegir la facción y escribir sus estadísticas base. La vida base del Lancer no se pudo comprobar (`verified: false`).
- **Restricciones de facción:** cada facción de `enemies.json` guarda `shield`, `armor` y `statNote`. Sin escudos (`shield:false`): Grineer, Kuva Grineer, Scaldra, Infested, Infested Deimos, Fornax Drowners, The Murmur y Sump Dazannah; con escudos: Corpus, Corpus Amalgam, Orokin (Corrupted), Sentient, Techrot y Neutralyst. `armor` queda activo donde alguna unidad tiene armadura, con las excepciones anotadas en `statNote` (Bursas/Hyenas/Jackal/dropships/robots de Orb Vallis en Corpus; Juggernauts/Hemocytes/unidades especiales en Infested; Rogue Necramechs/Elementa en The Murmur; Scaart/Ramsled/H-09 en Techrot). `normalizeEnemyConfig()` en `src/lib/build/model.ts` pone a 0 los campos no permitidos al cambiar de facción o al leer la URL, `parseBuildState()` lo aplica y `currentEnemy()` vuelve a normalizar antes de llamar a `EN.build()`; la UI deshabilita los campos no válidos (`#cShield`, `#cArmor`, `#cCap`) y muestra `statNote` en el hint. La revisión sale de `Module:Enemies/data` y sus subpáginas por facción de la wiki.
- En la página de escalado de la wiki, al extraer el texto se perdieron los símbolos de raíz cuadrada. El coeficiente de vida de Grineer y Scaldra (10.7332) está **confirmado** contra la wiki; el de Corrupted y Murmur usa el mismo valor según la página. Los de Corpus (30√5/5 ≈ 13.4164) e Infested (36√5/5 ≈ 16.0997) y el factor 2/15 de Eximus están reconstruidos a partir del patrón y conviene compararlos con la wiki.
- **Punto débil:** se asume un multiplicador de 3× (ejemplo de la wiki con el Butcher) salvo que el enemigo indique `weakMult`. La probabilidad crítica de punto débil de Pistol Acuity se suma a los demás bonos de crítico, como indica la wiki; algunas guías la suman después de los mods, lo que daría resultados distintos.
- **Bonos de facción:** Scaldra, Sentient y Techrot no tienen grupo de bono conocido, así que los Expel no les afectan. *Expel The Murmur* no está verificado.
- Las debilidades de Scaldra, Techrot y Corpus Amalgam salen de varias fuentes que no siempre coinciden; revisa `factions[...].mods` si algún valor no cuadra con tu experiencia.

### Mods que el usuario no tiene

Cada mod recomendada tiene un botón **"I don't have this"**, y también hay uno en cada fila de la tabla "Mod library". Al pulsarlo, el autobuild deja de usar esa mod y elige la siguiente mejor. Las mods descartadas aparecen en el panel **"Mods you don't own"**, donde se reactivan una a una ("I have it now") o todas a la vez ("I have all of them").

La lista se guarda en `localStorage` con la clave `wf-disabled-mods` (array de nombres de mod), así que se conserva entre visitas y se comparte entre armas. Si cambias el `name` de una mod en `data/mods.js`, esa mod se considerará de nuevo disponible.

### Añadir o editar una mod

Edita `data/mods.js`: añade un bloque a la lista `mods` de la familia correspondiente. No hay que tocar ningún otro archivo.

```js
{
  "name": "Creeping Bullseye",
  "cc": 2,
  "fr": -0.2,
  "excludes": ["Pistol Gambit"],
  "verified": true
}
```

| Campo | Efecto |
|---|---|
| `dmg` | Daño |
| `elem` | Daño elemental |
| `cc` | Probabilidad de crítico |
| `cd` | Daño crítico |
| `sc` | Probabilidad de estado |
| `ms` | Multidisparo |
| `fr` | Cadencia (velocidad de ataque en melee) |
| `impact` / `puncture` / `slash` | Bonus a un solo tipo físico. Se escala por la proporción de ese tipo en el daño base del arma (p. ej. Pummel +120% impacto solo suma lo que pesa el impacto) |
| `category` | Texto libre que se muestra en la tabla de la biblioteca de mods |
| `dmgPerStatus` | Bonus de daño por cada tipo de estado activo en el objetivo, ya multiplicado por los stacks (Galvanized Shot: `1.2` = +40% × 3). El número de tipos de estado se estima como los tipos de daño del arma más uno por cada mod elemental de la build |
| `sdmg` / `statusDamage` | Multiplica el daño de los procs y daños por tiempo (Pistol Elementalist: `0.9`) |
| `dur` | Duración de estado (`0.9` = +90%): alarga stacks de Puncture, Cold, Magnetic, Corrosive, Viral y Heat, y añade ticks a Slash, Heat, Toxin y Gas |
| `faction` + `fdmg` | Bono de facción (`fdmg: 0.55` = ×1.55 a todo el daño). Solo actúa si el enemigo pertenece a ese grupo (`bonus` de su facción en `data/enemies.js`) |
| `wpd` / `wpcc` | Daño de punto débil y probabilidad crítica de punto débil (Pistol Acuity: `3.5`). Solo cuentan con «Weak point hits» > 0% |
| `locks` | Lista de estadísticas que el mod bloquea: `"fr"` (cadencia) o `"ms"` (multishot). Se ignoran todos los bonos **y penalizaciones** de esa estadística |
| `requiresTrigger` | El mod solo se ofrece si el `Trigger` del ataque coincide (`"Semi-Auto"` acepta `Semi-Auto` y `Semi`, no modos mixtos como `Semi / Charge`) |
| `requiresWeapon` | El mod solo se ofrece si el nombre del arma coincide (Leaded Gas: `"Vesper 77"`) |
| `requiresWeakPoint` | El mod solo se ofrece si «Weak point hits» > 0% (Leaded Gas; el autobuild y los mods forzados lo omiten con 0%) |
| `procConvert` | Conversión de procs (Hemorrhage): `{ from, to, chance, slowChance, slowBelow }`. `slowChance` se usa si la cadencia modificada es menor que `slowBelow` |
| `exilus` | `true` si el mod cabe en el slot Exilus (utilidad: munición, retroceso, zoom, velocidad de proyectil…). Cada arma tiene 8 slots generales + 1 Exilus; la wiki solo lista ahí mods que no afectan al DPS, así que elegir uno **no cambia el cálculo**. Se combina con `requiresTrigger` cuando aplica (p. ej. Ruinous Extension solo con `Held`) |
| `set` | Nombre del set al que pertenece la mod (`Augur`, `Carnis`, `Jugulus`, `Saxum`, `Hunter`). El texto del bonus por número de piezas y si afecta al daño del arma están en la tabla `sets` de `data/mods.js` |
| `forceProc` | Fuerza un estado en cada golpe crítico, independiente de la probabilidad de estado: `{ type, chance, on: "crit" }` (Hunter Munitions: Slash, `0.30`). Ver «Procs forzados» más abajo |
| `conditional` | `true` si el mod depende de una condición (kill, apuntar, stacks). Se cuenta siempre activo salvo que se apague «Count conditional mods» |
| `modeled` | `false` = la mod se lista pero el autobuild la ignora (de utilidad o sin valor verificado; las condicionales sí se calculan, con la condición siempre activa) |
| `note` | Texto libre junto a la mod (condiciones, efectos no modelados) |
| `element` | `Heat`, `Cold`, `Electricity` o `Toxin` en mods elementales (participan en el emparejado). Un elemento ya combinado (`Radiation`, `Magnetic`…) suma su daño directamente y **no** entra en el emparejado. Obligatorio si la mod tiene `elem` |
| `mag` / `rl` | Bonus de tamaño del cargador / de velocidad de recarga (negativo = más lenta) |
| `type` | `"elem"` en mods elementales |
| `excludes` | Nombres de mods incompatibles con esta |
| `verified` | `true` si el valor se comprobó en la wiki; si es `false`, la página lo muestra con ≈ |

Los valores son fracciones (`1.65` = +165%) y pueden ser negativos. **Regla de condiciones:** las mods condicionales (al hacer headshot, al matar, al apuntar…) se calculan como si su condición fuera siempre verdadera y con los stacks al máximo. Por ejemplo, Galvanized Crosshairs vale `cc: 3.2` (+120% + 5 × 40%) y Galvanized Diffusion `ms: 2.3` (+110% + 4 × 30%). Documenta la cuenta en la `note` de cada mod. `"modeled": false` queda solo para mods de utilidad o sin valor verificado. Las mods con varios efectos simplemente combinan campos.

Aviso: los valores de mods cambian con las actualizaciones del juego. Solo algunos están marcados como `verified: true`; el resto conviene revisarlos en la wiki.

## Actualizar los datos de armas

Reemplaza los archivos de `data/` conservando el formato (`window.NOMBRE = { ..., "weapons": [...] };`) y los nombres de campo (`Name`, `AttackName`, `TotalDamage`, `CritChance`, `AvgShotDmg`, etc.). La fecha que aparece en el pie de página sale de `downloaded_at_utc`.

## Diseño

Inspirado en [warframe.com/en](https://www.warframe.com/en), con tema único oscuro (sin selector claro/oscuro).

- Los tokens y componentes están en `src/index.css`: fondo `#121214`, paneles negros, footer `#18181c`, rojo `#ff5151`, dorado `#ddc57d`, cian `#65c4ed`, tipografías Roboto e Imbue.
- Los recursos visuales locales (logo, hero, texturas grunge y patrón lotus) viven en `public/images/`. La decisión está en `docs/adr/0002-warframe-visual-system.md`.
- Accesibilidad: enlace "Skip to main content", foco visible, buscador tipo combobox con teclado (↑ ↓ Enter Esc), cabeceras de tabla ordenables con `aria-sort`, objetivos táctiles de 44 px y soporte de `prefers-reduced-motion`.

## Notas para mantener el código

- La cabecera y el pie de página están repetidos en los 4 HTML (son estáticos). Si cambias la navegación, edítala en las cuatro páginas.
- Todo el texto de la interfaz está en inglés.
- Los nombres de arma se escapan con `WF.esc()` antes de insertarlos en HTML; mantenlo en cualquier código nuevo que use `innerHTML`.
- No hay dependencias ni paso de compilación.


### Textos de mods y condiciones (23-dic-2026)

Cada mod tiene una descripción concreta: `fxText()` usa etiquetas claras (`base damage`, `critical chance`, `critical damage`, `magazine capacity`, `weak point critical chance`, `fire rate/multishot cannot be modified`) y añade `Condition: ...` desde el campo `condition` de `mods.json` (88 mods: los 35 condicionales y 53 restricciones de gatillo, arma, clase o weak point). Las ranuras muestran esa condición de forma visible y la nota completa queda en el `title`; la biblioteca muestra `fxText` y la nota. Ejemplo: Galvanized Diffusion = `+230% multishot · Condition: On Kill: +30% multishot for 20 s, stacks up to 4x (counted at full stacks); +110% multishot is always active.` Los mods sin estadísticas numéricas (utilidad, Exilus, desactivados) muestran su nota descriptiva. Tests `src/lib/build/modText.test.ts` (5).


### Armas continuas (beam), Microwave y bono de Progenitor (23-dic-2026)

Los ataques con `Trigger: Held` y `ShotType: Hit-Scan` se tratan como **armas continuas** según `Continuous Weapon` de la wiki (perfil centralizado en `src/engines/beam.ts`): un tick de daño cada `1 / cadencia modificada`; **multishot fusionado**: varios haces sobre el mismo objetivo forman un único tick con daño y probabilidad de estado sumados, pero la probabilidad crítica sigue siendo la de un solo haz; los estados forzados (Hunter Munitions, etc.) se aplican una vez por tick y su daño no recibe el multishot dos veces; los estados dañinos usan el daño del tick fusionado, por lo que su daño sí queda afectado dos veces por multishot (wiki `Multishot#Continuous Weapons`).

**Rampa por objetivo:** el daño empieza en el porcentaje de la página del arma y sube linealmente al 100% en 0,6 s (Basmu 0,5 s); tras 0,8 s sin impactar decae de vuelta al porcentaje inicial en 2 s. Porcentajes usados: Phantasma/Prime 15%; Ignis/Wraith, Atomos 35%; Amprex, Quanta/Vandal/Tenet, Nukor/Kuva Nukor, Cycron/Tenet Cycron, Synoid Gammacor, Glaxion Vandal 30%; Flux Rifle, Gammacor, Spectra/Vandal 25%; Embolist 45%; Phage 70%; Convectrix 60% primario / 80% alternativo; Catabolyst/Coda, Ocucor, Synapse/Coda, Tenet Glaxion, Glaxion y formas Incarnon/Enkaus/Lizzie/Panthera alt por defecto 20% (las páginas sin línea propia siguen la regla general). El modelo analítico multiplica las tasas por la rampa desde el inicio del objetivo; el discreto y `fightSim` la aplican tick a tick y reinician la rampa al aparecer un objetivo nuevo.

**Munición:** 0,5 por tick para la mayoría (override explícito de la página de Kuva Nukor, cuya fila de datos lista 1; Nukor ya lista 0,5); Basmu 1 por tick según su página; las armas con batería (Cycron/Tenet Cycron/Flux Rifle/Basmu) usan su tiempo de recarga/regeneración listado en los datos como ventana de pausa, sin modelar la regeneración parcial mientras se dispara. El coste por tick se generalizó en `ammoBase` y afecta al cargador efectivo y a la cadencia de recarga (p. ej. Kuva Nukor: 77 rondas → 154 ticks por cargador).

**Microwave:** Nukor y Kuva Nukor aplican el estado único invisible `Microwave` al tocar el objetivo; dura de forma infinita hasta que muere y cuenta como un tipo de estado adicional para Condition Overload, Galvanized Aptitude, Galvanized Savvy y Galvanized Shot (wiki `Microwave` y `Galvanized Shot`). Se muestra en la traza como `Microwave`, no pertenece al pool de estados aleatorios ni a los 13 estados estándar, y no hace daño por sí solo.

**Bono de Progenitor:** el panel se renombró a **Progenitor Elemental Bonus (Kuva / Coda / Tenet)**, solo aparece/aplica en armas Kuva, Tenet o Coda (incluido Dual Coda) y explicita que la wiki da 25%-60% del daño base como elemento elegido; el calculador usa el 60% máximo y lo suma como daño base de ese elemento. Auto progenitor solo se evalúa en esas armas. Fuera de alcance por ahora: encadenamiento a enemigos adicionales, la mecánica especial de carga de Onos Incarnon (su fila Held es Projectile), efectos visuales de extensión de Gammacor y rayos con Daño de área a otros objetivos.
