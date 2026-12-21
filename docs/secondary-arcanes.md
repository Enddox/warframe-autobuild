# Arcanos de Secondary (verificación completa)

Revisión de la página completa de la wiki **Arcane Enhancement** y de las páginas individuales de los 20 arcanos equipables en el slot Secondary (Update 45 incluido): 18 modelados y 2 desactivados (`modeled: false`: Secondary Surge y Secondary Outburst). Valores de rango máximo (rango 5). El cálculo vive en `src/engines/sim.ts`, `src/engines/fight.ts` y `src/lib/build/model.ts`; los datos en `src/data/arcanes.json`.

## Tabla de modelado

| Arcano | Efecto a rango 5 (wiki) | `kind` / motor | Suposiciones y límites |
|---|---|---|---|
| **Secondary Merciless** | +30% daño por stack, 12 stacks, 4 s (decae de uno en uno); +30% recarga pasiva | `killStacks` | Stacks desde 0; el modelo analítico busca el punto fijo por muertes y la simulación los lleva en tiempo real. |
| **Secondary Enervate** | +10% crítico absoluto por golpe; reinicia tras 6 críticos grandes (naranjas/rojos) | `critStacks` | Media por ciclos (`critStackAvg`), a menos de ~0.8 pp de la fórmula AFCC de la wiki. Simulación: todos los perdigones de un mismo disparo/tick cuentan como un golpe, comparten los stacks previos al disparo y se limita a 30 activaciones/s. |
| **Cascadia Empowered** | +750 daño plano por cada efecto de estado, del tipo del estado | `flatOnProc` | No lo afectan mods de daño, crítico ni Galvanized Shot; sí facción una vez, tipo/armadura/viral y capas. Ya se aplica también en `fightSim`. |
| **Cascadia Flare** | +12% daño por stack, máx. 40 (+480%), 10 s compartidos, se pierde todo de golpe; máximo 1 stack por disparo | `flareStacks` | `sharedStacks()` calcula la esperanza exacta estacionaria con tope; el disparo usa la probabilidad de al menos un Heat por disparo. La simulación tira los stacks y limita a uno por disparo. |
| **Cascadia Overcharge** | +300% crítico mientras haya Overshields | `conditionalCrit` | Control en el slot del arcano: **Overshields active** (por defecto off → 0%). **Aditivo con mods** como Pistol Gambit: `base × (1 + mods + 3.0)`. Corregido (antes multiplicaba). |
| **Cascadia Accuracy** | +300% crítico en Weak Points durante 4 s tras rodar | `weakCrit` | Control en el slot del arcano: **Roll buff active (4 s)** (por defecto off → 0%). Solo afecta a impactos en punto débil y es aditivo con mods (Pistol Gambit / Pistol Acuity). |
| **Akimbo Slip Shot** | +65% Ammo Efficiency deslizándose o planeando; solo Dual Pistols, Dual Shotguns y (Prisma) Dual Decurions | `ammoEfficiency` | Control en el slot del arcano: **Sliding / aim gliding** (por defecto off). Lista explícita `DUAL_SECONDARY`; excluye Exalted (Dex Pixia, Regulators). Reduce el coste de munición a 0.35 por disparo (tope +75%). |
| **Secondary Encumber** | 24% al aplicar un estado desde esta secundaria de aplicar otro estado aleatorio; máx. 1 por instante | `encumber` | Fórmula exacta por disparo: por perdigón `floor(status)` procs garantizados + Bernoulli(`frac(status)`), cada uno con 24% de activar, y multishot como `floor(pellets)` + Bernoulli(`frac(pellets)`). 13 tipos estándar (sin Tau/Bind/Marrow/Rend), uniforme. La simulación cuenta los procs reales del disparo, incluidos los forzados. |
| **Conjunction Voltage** | +1.5% recarga y +3% multishot por stack de Electricity, 40 stacks, 12 s compartidos, se pierde todo | `conjVoltage` | `sharedStacks()` con autoconstencia de multishot/recarga. La simulación usa los valores esperados; solo procs de Electricity del arma. |
| **Secondary Shiver** | +45% daño por stack de Cold activo en el objetivo (máx. +450% a 10) | `shiver` | Aditivo con mods de daño en la mayoría de armas; **multiplicativo** en las excepciones de la wiki: Cyanex, Catchmoon, Epitaph/Epitaph Prime, Seer/Kuva Seer, Sepulcrum y Tenet Spirex. Usa stacks esperados de Cold (analítico) o reales (simulación), incluidos los de Cryogenic. Efectividad reducida en Ballistica (charge) e Incarnon secundarias no modelada (la wiki no da valor); daño radial ignorado. |
| **Secondary Deadhead** | +120% daño por stack, 3 stacks, 24 s (decae de uno en uno); +30% multiplicador de headshot y −50% retroceso pasivos | `killStacks` (`weakOnly`) | Stacks solo con Weak Point kills (probabilidad `weakRate`); el multiplicador de headshot multiplica el multiplicador de punto débil como en la wiki. Retroceso ignorado. |
| **Secondary Dexterity** | +60% daño por stack, 6 stacks, 20 s, stacks por melee kills; +7.5 s duración de combo | `utility` | La calculadora solo dispara la secundaria: no hay melee kills, stacks 0; duración de combo no afecta al TTK de un objetivo. |
| **Secondary Outburst** | Al cambiar a la secundaria consume todo el combo: +20% crítico y +20% daño crítico por combo durante 30 s | `unmodeled` (`modeled: false`) | **Desactivado**: no se puede simular el combo melee ni la frecuencia de cambio de arma y asumir 12× combo en cada cambio era irreal. Sigue en el selector con nota "Not modeled" y sin efecto en el cálculo. |
| **Secondary Kinship** | +20.04% crítico por buff único de Warframe aplicado a aliados | `buffCrit` | Campo numérico en el slot del arcano: **Active Warframe buffs** (0–99, por defecto 0): `+20.04% × buffs`, aditivo con mods. Sin tope de stacks. |
| **Secondary Surge** | Tras lanzar habilidad, el siguiente disparo gana +0.5% daño por energía actual, máx. ×8 | `unmodeled` (`modeled: false`) | **Desactivado**: no se puede simular la frecuencia de habilidades ni la energía actual, y asumir ×8 en cada disparo era irreal. Sigue en el selector con nota "Not modeled" y sin efecto en el cálculo. |
| **Secondary Fortifier** | ×8 daño a Overguard y roba 1 Overguard por cada 100 de daño (tope 15.000) | `overguardDamage` | El multiplicador ×8 se aplica a Overguard en analítico y simulación; el robo defensivo de Overguard no se simula. |
| **Secondary Irradiate** | Con 10 stacks de Radiation en el objetivo, 180% del daño del golpe en un área de 7 m a otros enemigos | `utility` | No añade daño al objetivo original; sin efecto en TTK de un objetivo único. |
| **Secondary Cryogenic** | Cada Puncture aplica 3 stacks de Cold al objetivo principal y a enemigos a 15 m | `punctureCold` | Solo objetivo principal; los 3 stacks usan tope 10 y duración 6 s (mods de duración), no se combinan con elementos. Analítico: llegada compuesta de Poisson en lotes de 3 (1 stack por Cold, 3 por Puncture) con tope 10 y expiración individual (`batchStackExpectation`). Simulación: aplica los 3 stacks reales. |
| **Secondary Dauntless** | Consume 18 de Overguard por impacto para sumar +36 daño base (200% de lo consumido) | `baseDamage` | Control en el slot del arcano: **Overguard available** (por defecto off → 0). Activo suma +36 a `B0` antes de mods; el pool de Overguard del jugador no se simula. |
| **Secondary Targe** | Tras romperse el escudo, 3 s: los Weak Point kills restauran +48% del escudo máximo | `utility` | Defensivo, sin efecto en tiempo de muerte; texto informativo. |

## Otros arcanos de arma con controles

- **Melee Scourge** (`randomStatus`): control **Combo below 6×** en el slot del arcano (por defecto off). Activo añade la tasa esperada de 7 estados aleatorios de los 13 estándar con 15% por golpe melee.
- **Shotgun Chipflip** (`chipflip`): los dos buffs de 5 s (+150% CC con ≥3 perdigones en weak point, +150% CD con ≥3 perdigones fuera) se simulan con temporizadores reales en `fightSim()` y, en analítico, con el uptime estacionario exacto por disparos (`1 − (1 − p)^m`, `m = ceil(5 s × cadencia) − 1`).
- **Disposición de la UI**: todos los desplegables usan `ComboSelect`; las opciones desactivadas (`modeled:false` o mods marcados como no poseídos) aparecen en rojo, no se pueden seleccionar y muestran el motivo en `title` al hacer hover.

## Cambios en arcanos que ya estaban

- **Controles condicionales (21-dic-2026)**: Cascadia Overcharge, Cascadia Accuracy, Akimbo Slip Shot, Secondary Kinship, Secondary Dauntless y Melee Scourge dejan de asumirse activos al máximo; cada uno tiene su interruptor/campo en el slot del arcano (por defecto off/0) y se guarda en la URL.
- **Precisión (21-dic-2026)**: Secondary Encumber con fórmula exacta >100% y multishot fraccional; Secondary Cryogenic con lote de 3 stacks (Poisson compuesto, tope 10, 6 s); Secondary Shiver multiplicativo en las excepciones de la wiki; Shotgun Chipflip con temporizadores reales de 5 s y uptime estacionario exacto; Secondary Enervate agrupado por disparo y con tope de 30/s en simulación.
- **UI**: todos los desplegables usan el combobox buscable; arcanos y mods desactivados aparecen en rojo con el motivo en hover y no se pueden elegir.
- **Cascadia Overcharge**: la wiki y su ejemplo (Lex Prime 25% con Pistol Gambit +120% y Overcharge +300% → 130%) indican que es **aditivo**. Antes el motor multiplicaba (`base × mods × 3`); corregido.
- **Cascadia Flare**: se sustituyó la estimación antigua por la esperanza exacta de stacks con temporizador compartido y tope, y se limita a un stack por disparo (nota de la wiki sobre Multishot/estados múltiples).
- **Cascadia Empowered**: antes la simulación no aplicaba el daño plano; ahora se aplica como instancia extra del tipo del estado que corresponda.
- **Akimbo Slip Shot**: se comprobó el valor (+65%) y se restringió a armas duales; antes aparecía en cualquier secundaria.
- **Secondary Dauntless / Secondary Targe**: siguen en el selector, pero ya no están como `modeled:false`; pasan a `baseDamage` y `utility` con su nota.
- **Secondary Surge**: desactivado (`modeled:false`, `kind:'unmodeled'`). Antes asumía ×8 en cada disparo; como el simulador no conoce la frecuencia de lanzamiento de habilidades ni la energía actual, ese supuesto es irreal. No afecta al daño y Auto arcanes lo excluye.
- **Secondary Outburst**: desactivado (`modeled:false`, `kind:'unmodeled'`). Antes asumía 12× combo consumido en cada cambio de arma; el combo melee y la frecuencia de cambio no se simulan y ese supuesto es irreal. No afecta al daño ni al crítico y Auto arcanes lo excluye.

## Pendiente fuera de alcance

- Arcanos de Primary y Melee restantes (28 en «Arcanes not in the app yet» de `/info`).
- Fuentes de estado/habilidades de Warframe (Kinship, Overguard de Dauntless, etc.) más allá de los controles manuales documentados.
- Ballistica (charge) e Incarnon secundarias con Secondary Shiver: la wiki indica menor efectividad pero no da el valor exacto, así que se aplica el caso aditivo normal.
- Diferencia menor del ciclo de Secondary Enervate con la fórmula AFCC empírica de la wiki: el ciclo queda a ≤0.8 pp; el límite de 30/s y la agrupación por disparo ya se aplican en la simulación.
