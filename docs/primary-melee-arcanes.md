# Arcanos de Primary, Longbow, Shotgun y Melee (verificación completa)

Revisión de las páginas individuales de la WARFRAME Wiki de los **28 arcanos de arma** que faltaban: 16 de Primary/Longbow/Shotgun y 12 de Melee. Todos están en `src/data/arcanes.json` con `verified: true`, su URL `wiki` y valores de rango máximo (rango 5). Con esto `arcanes.json` tiene **51 arcanos**: 20 de Secondary (ver [`secondary-arcanes.md`](secondary-arcanes.md)), 15 del slot Primary (incluido Primary Darkshot), 1 de Longbow, 2 de Shotgun y 13 de Melee.

- **46 arcanos** están activos en el selector: 33 con efecto numérico/de estado o nota informativa y 13 de utilidad sin daño a un objetivo único.
- **5 arcanos** están desactivados (`modeled: false`, `kind: 'unmodeled'`): Primary Debilitate, Primary Compression, Primary Darkshot, Secondary Surge y Secondary Outburst. Aparecen en rojo, no se pueden seleccionar, muestran el motivo en hover y Auto arcanes los excluye. `/info` les dedica una tarjeta a cada uno con su slot, el efecto a rango 5 de la wiki (`effect`), el motivo por el que quedan fuera (`disabledReason`) y el enlace a su página.
- Todos los controles condicionales nuevos empiezan **activados** o en su valor máximo y la URL solo guarda desviaciones (`primaryovercharge=0`, `maxenergy=500`, `wfarmor=1200`, `vendetta=0`, `fractal=0`, `exposure=2`, `shields=700`, `overshields=300`). `cacheKey` incluye todo `arcState`.

## Primary, Longbow y Shotgun

| Arcano | Efecto a rango 5 (wiki) | `kind` / motor | Suposiciones y límites |
|---|---|---|---|
| **Primary Frostbite** | Al aplicar Cold con esta primaria: +3% daño crítico y +2.25% multishot por stack, 40 stacks (+120% daño crítico, +90% multishot), 12 s compartidos y se pierde todo junto | `procStacks` (`Cold`) | `sharedStacks()` calcula los stacks esperados con el bucle de realimentación de multishot resuelto; el daño crítico es aditivo con mods. Solo cuentan procs de Cold de esta primaria; la simulación usa los valores esperados. |
| **Primary Blight** | Al aplicar Toxin con esta primaria: +3.6% daño crítico y +1.8% multishot por stack, 40 stacks (+144% daño crítico, +72% multishot), 12 s compartidos y se pierde todo junto | `procStacks` (`Toxin`) | Igual que Frostbite, con procs de Toxin de esta primaria. |
| **Primary Plated Round** | Al recargar el cargador: bonificación de daño = 15 × √(5 × tamaño del cargador) × fracción recargada durante 10 s | `platedRound` | Aditivo con mods de daño como Serration. Se modela como el promedio sostenido durante el tiempo de disparo del cargador (recargas completas); los arcos, los cargadores de batería (`AmmoType: None`) y el melee no pueden activarlo, y las recargas parciales no se simulan. |
| **Primary Exhilarate** | Al aplicar Impact con una primaria: +1.2 energía/s por stack, 3 stacks, 10 s | `utility` | Solo economía de energía; no cambia el tiempo de muerte de un objetivo único. |
| **Primary Obstruct** | Al aplicar Magnetic con una primaria: inutiliza las armas enemigas en 15 m, 10 s de recarga | `utility` | Control de masas; no cambia el daño a un objetivo único. |
| **Primary Crux** | Al golpear un punto débil: +30% probabilidad de estado y +6% Ammo Efficiency por stack, 10 stacks, 10 s (+300% estado, +60% eficiencia); se pierde todo al expirar | `crux` | Cada perdigón de punto débil puede dar stack. Los stacks esperados según «Weak point hits» resuelven el bucle eficiencia de munición/ritmo sostenido; la probabilidad de estado es aditiva con mods y la eficiencia tiene tope +75%. La simulación usa los valores esperados. |
| **Primary Bulwark** | +1% daño por cada punto de armadura del Warframe por encima de 1000, tope +500% a 1500 de armadura | `warframeArmorDamage` | Aditivo con Serration. Control **Warframe armor** (0–1500, empieza en 1500): entre 0 y 1000 no da nada. |
| **Primary Debilitate** | Al golpear con un estado elemental combinado a 10+ stacks: 100% de probabilidad de aplicar un estado extra como instancia de daño separada | `unmodeled` (`modeled: false`) | **No modelado:** exige seguir los topes y el consumo de stacks de los estados combinados (Blast) y casos de jefes, que el simulador no representa. |
| **Primary Overcharge** | Con energía por encima del 90%: multishot hasta +350% con 1000 de energía máxima, escalando linealmente con la energía máxima | `conditionalMultishotEnergy` | Aditivo con mods de multishot. Controles **Energy above 90%** (activado) y **Warframe max energy** (0–1000, empieza en 1000); el estado de energía de la habilidad no se simula. |
| **Primary Compression** | Al apuntar: −80% de radio de explosión y +100% daño y +5.5% Ammo Efficiency por metro de radio perdido | `unmodeled` (`modeled: false`) | **No modelado:** el radio de explosión no está en los datos de armas y la wiki lista muchas excepciones por arma; el daño sería multiplicativo con Serration. |
| **Primary Deadhead** | Por Weak Point Kill: +120% daño por stack, 3 stacks, 24 s (decae de uno en uno). Pasiva: +30% multiplicador de headshot y −50% retroceso | `killStacks` (`weakOnly`, `headshotBonus: 0.3`) | Aditivo con Serration; las muertes en punto débil siguen «Weak point hits». El retroceso se ignora; el +30% multiplica el multiplicador de punto débil como indica la wiki. |
| **Primary Dexterity** | Por Melee Kill: +60% daño de primaria por stack, 6 stacks, 20 s. Pasiva: +7.5 s de duración de combo melee | `utility` | Las muertes melee no se simulan en esta calculadora de un arma primaria. |
| **Primary Merciless** | Por muerte: +30% daño por stack, 12 stacks, 4 s (decae de uno en uno). Pasiva: +30% velocidad de recarga | `killStacks` | Aditivo con Serration; el modelo analítico busca el punto fijo por muertes y la simulación lleva los stacks reales. |
| **Fractalized Reset** | Al lanzar una habilidad: +240% velocidad de recarga durante 5 s | `conditionalReload` | Aditivo con mods de recarga como Fast Hands. Control **Ability cast in last 5 s** (activado); la frecuencia de habilidades no se simula. |
| **Longbow Sharpshot** | Al golpear un punto débil: el siguiente disparo hace +300% daño | `nextShotWeak` | Multiplicativo con Serration. Solo arcos (no ballestas). Factor esperado `1 + 300% × P(algún perdigón en punto débil del disparo anterior)` según «Weak point hits»; se simplifican el primer disparo y casos de multishot en el mismo disparo. |
| **Shotgun Vendetta** | Al matar con escopeta a 5 m o menos: +180% multishot y +75% velocidad de recarga durante 15 s | `conditionalMultishotReload` | Aditivo con mods de multishot y recarga. Control **Kill within 5 m (sustained)** (activado); se asume que el buff se mantiene refrescado y no se simulan distancia ni muertes reales. |

## Melee

| Arcano | Efecto a rango 5 (wiki) | `kind` / motor | Suposiciones y límites |
|---|---|---|---|
| **Melee Afflictions** | Al derribar o lanzar un enemigo con un ataque melee: +6 stacks a cada estado que ya tenga | `utility` | Stances, derribos y lanzamientos no se simulan; sin efecto en daño a un objetivo único. |
| **Melee Doughty** | Aumenta el multiplicador crítico: `round(proporción de Puncture moddada × probabilidad de estado moddada en % × 0.1 × 1.0, 1 decimal)`, tope +50x | `doughty` | Se calcula en `configure()` con la proporción final de Puncture sobre el daño total y la probabilidad de estado total del arma moddada (incluidos stacks); se suma plano al multiplicador crítico final. |
| **Melee Careen** | ×2.5 daño contra enemigos totalmente congelados (10 stacks de Cold) | `frozenDamageMult` | La tirada que aplica Cold alrededor del jugador no se simula; el multiplicador se aplica cuando el objetivo llega a 10 stacks de Cold por procs melee (probabilidad en analítico, stacks reales en simulación). El daño crítico extra por congelación ya está en la curva de Cold. |
| **Melee Assimilation** | Tras romperse los escudos, 20 s: +150% daño de Heavy Attack y las muertes con Heavy Attack restauran 30% de escudos máximos | `utility` | Heavy attacks y rotura de escudos del jugador no se simulan. |
| **Melee Animosity** | Los golpes melee normales dan +42% probabilidad crítica por stack (máx. 10) al siguiente Heavy Attack | `utility` | Los Heavy Attacks no se simulan; sin efecto en ataques normales. |
| **Melee Crescendo** | Los finishers otorgan +6 de combo inicial de forma permanente | `utility` | Combo melee y finishers no se simulan. |
| **Melee Duplicate** | En críticos Base (amarillos, tier 1): 100% de probabilidad de golpear una segunda vez, volviendo a tirar tier crítico y probabilidad de estado | `duplicateCrit` | Multiplicador de daño directo `1 + 100% × P(tier 1)` según la probabilidad crítica moddada; no se simulan por separado los estados duplicados ni excepciones de procs forzados (Seeking Talons, Exodia Contagion). |
| **Melee Exposure** | Al lanzar una habilidad: +60% daño Corrosive por stack a los golpes melee durante 25 s, hasta 4 stacks (+240%), temporizador compartido que se refresca | `conditionalElement` | Se añade como daño Corrosive directo del arma. Control **Ability cast stacks** (0–4, empieza en 4); el lanzamiento de habilidades no se simula. |
| **Melee Fortification** | Por Melee Kill: +210 armadura durante 10 s, hasta 255 stacks | `utility` | Defensivo; no cambia el tiempo de muerte. |
| **Melee Influence** | Al aplicar un estado elemental: 20% de probabilidad de propagar ese estado y su daño a enemigos en 20 m durante 18 s | `utility` | Excluye físicos, Tau y Void; solo afecta a otros enemigos, así que no cambia el daño al objetivo original. |
| **Melee Retaliation** | Bonificación de daño = 30% × floor(escudos actuales / 200) + 15% × floor(overshields actuales / 200) | `shieldDamage` | Aditivo con mods como Pressure Point. Controles **Current shields** (0–2800, empieza en 2800) y **Current overshields** (0–1600, empieza en 1600): el ejemplo de la wiki (700 escudos + 300 overshields) da +105%. |
| **Melee Vortex** | Al matar a un enemigo con Magnetic: 45% de probabilidad de atraer enemigos en 18 m | `utility` | Control de masas; no cambia el daño a un objetivo único. |

## Verificación y pruebas

- `src/engines/primaryMeleeArcanes.test.ts` comprueba que los 28 arcanos existen con su enlace de wiki, que los 5 desactivados son los únicos `modeled: false`, las restricciones de slot (Longbow solo arcos, no ballestas; Shotgun Vendetta solo escopetas), los valores numéricos de cada mecánica y que todos los arcanos se ejecutan sin errores en analítico y simulación.
- `e2e/smoke.e2e.ts` comprueba los selectores de Primary/Longbow/Shotgun/Melee, las opciones desactivadas en rojo, los controles nuevos y la URL, y que `/info` lista los 51 arcanos con 0 pendientes de añadir.
- **Fuera del cálculo:** daño en área, varios objetivos, habilidades del Warframe, combo melee, Heavy Attacks, finishers, derribos, estado de escudos del jugador y frecuencia de muertes; los arcanos de utilidad quedan documentados en el selector con su texto de la wiki.


## Actualización 22-dic-2026: motor de eventos unificado

`src/engines/combat.ts` comparte reglas y temporizadores entre `engageDiscrete` y `fightSim`. **Primary Frostbite/Blight** (40 stacks, 12 s compartidos, daño crítico y multishot por stack), **Conjunction Voltage** (recarga y multishot), **Primary Crux** (golpes a punto débil, 10 s, probabilidad de estado y ammo efficiency), **Primary Plated Round** (bonus de 10 s al completar la recarga, aditivo con mods de daño base), **Longbow Sharpshot** (siguiente disparo tras punto débil), **Melee Duplicate** (golpe extra que rerollea crítico y estado) y los mods **Galvanized** llevan pilas y temporizadores reales en ambos motores. El modelo analítico continuo mantiene sus valores esperados estacionarios para la búsqueda rápida.


## Actualización 22-dic-2026 (enemigos infinitos)

`engageDiscrete()` y `fightSim` comparten un ciclo de **enemigos infinitos**: al morir uno aparece otro idéntico de inmediato y los stacks del jugador (Frostbite/Blight, Voltage, Crux, Plated Round, Chipflip, Sharpshot, Duplicate, arcanos de muerte…) se conservan entre muertes; solo se reinician los estados del objetivo. El ranking determinista simula hasta 40 muertes (o 600 s), descarta las 5 primeras como rampa y puntúa por el intervalo medio entre muertes. El test de sensibilidad `src/engines/engineSensitivity.test.ts` vigila la coherencia con `fightSim`.


## Actualización 22-dic-2026 (precisión Monte Carlo)

La build final se elige con `raceMonteCarlo()` sobre `fightSim` real tras un cribado determinista rápido; los stacks persistentes y timers de estos arcanos se evalúan con tiradas reales en la decisión final.
