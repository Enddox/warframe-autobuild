# Arcanos de Secondary (verificación completa)

Revisión de la página completa de la wiki **Arcane Enhancement** y de las páginas individuales de los 20 arcanos equipables en el slot Secondary (Update 45 incluido): 18 modelados y 2 desactivados (`modeled: false`: Secondary Surge y Secondary Outburst). Valores de rango máximo (rango 5). El cálculo vive en `src/engines/sim.ts`, `src/engines/fight.ts` y `src/lib/build/model.ts`; los datos en `src/data/arcanes.json`.

## Tabla de modelado

| Arcano | Efecto a rango 5 (wiki) | `kind` / motor | Suposiciones y límites |
|---|---|---|---|
| **Secondary Merciless** | +30% daño por stack, 12 stacks, 4 s (decae de uno en uno); +30% recarga pasiva | `killStacks` | Stacks desde 0; el modelo analítico busca el punto fijo por muertes y la simulación los lleva en tiempo real. |
| **Secondary Enervate** | +10% crítico absoluto por golpe; reinicia tras 6 críticos grandes (naranjas/rojos) | `critStacks` | Media por ciclos (`critStackAvg`); límite de 30 activaciones/s y agrupación de impactos múltiples simplificados. |
| **Cascadia Empowered** | +750 daño plano por cada efecto de estado, del tipo del estado | `flatOnProc` | No lo afectan mods de daño, crítico ni Galvanized Shot; sí facción una vez, tipo/armadura/viral y capas. Ya se aplica también en `fightSim`. |
| **Cascadia Flare** | +12% daño por stack, máx. 40 (+480%), 10 s compartidos, se pierde todo de golpe; máximo 1 stack por disparo | `flareStacks` | `sharedStacks()` calcula la esperanza exacta estacionaria con tope; el disparo usa la probabilidad de al menos un Heat por disparo. La simulación tira los stacks y limita a uno por disparo. |
| **Cascadia Overcharge** | +300% crítico mientras haya Overshields | `conditionalCrit` | Asumido activo. **Aditivo con mods** como Pistol Gambit: `base × (1 + mods + 3.0)`. Corregido (antes multiplicaba). |
| **Cascadia Accuracy** | +300% crítico en Weak Points durante 4 s tras rodar | `weakCrit` | Asumido activo; solo afecta a impactos en punto débil y es aditivo con mods (Pistol Gambit / Pistol Acuity). |
| **Akimbo Slip Shot** | +65% Ammo Efficiency deslizándose o planeando; solo Dual Pistols, Dual Shotguns y (Prisma) Dual Decurions | `ammoEfficiency` | Asumido activo. Lista explícita `DUAL_SECONDARY`; excluye Exalted (Dex Pixia, Regulators). Reduce el coste de munición a 0.35 por disparo (tope +75%). |
| **Secondary Encumber** | 24% al aplicar un estado desde esta secundaria de aplicar otro estado aleatorio; máx. 1 por instante | `encumber` | `1 − (1 − 0.24 × min(sc,1))^pelletCount` por disparo; 13 tipos estándar (sin Tau/Bind/Marrow/Rend), uniforme. Procs forzados no incluidos en la probabilidad. |
| **Conjunction Voltage** | +1.5% recarga y +3% multishot por stack de Electricity, 40 stacks, 12 s compartidos, se pierde todo | `conjVoltage` | `sharedStacks()` con autoconstencia de multishot/recarga. La simulación usa los valores esperados; solo procs de Electricity del arma. |
| **Secondary Shiver** | +45% daño por stack de Cold activo en el objetivo (máx. +450% a 10) | `shiver` | Aditivo con mods de daño; usa stacks esperados de Cold (analítico) o reales (simulación). No modela los casos multiplicativos de armas concretas ni daño radial. |
| **Secondary Deadhead** | +120% daño por stack, 3 stacks, 24 s (decae de uno en uno); +30% multiplicador de headshot y −50% retroceso pasivos | `killStacks` (`weakOnly`) | Stacks solo con Weak Point kills (probabilidad `weakRate`); el multiplicador de headshot multiplica el multiplicador de punto débil como en la wiki. Retroceso ignorado. |
| **Secondary Dexterity** | +60% daño por stack, 6 stacks, 20 s, stacks por melee kills; +7.5 s duración de combo | `utility` | La calculadora solo dispara la secundaria: no hay melee kills, stacks 0; duración de combo no afecta al TTK de un objetivo. |
| **Secondary Outburst** | Al cambiar a la secundaria consume todo el combo: +20% crítico y +20% daño crítico por combo durante 30 s | `unmodeled` (`modeled: false`) | **Desactivado**: no se puede simular el combo melee ni la frecuencia de cambio de arma y asumir 12× combo en cada cambio era irreal. Sigue en el selector con nota "Not modeled" y sin efecto en el cálculo. |
| **Secondary Kinship** | +20.04% crítico por buff único de Warframe aplicado a aliados | `buffCrit` | Asume 3 buffs (ejemplo de la wiki): +60.12% aditivo con mods; cada buff extra suma +20.04%. Sin tope de stacks. |
| **Secondary Surge** | Tras lanzar habilidad, el siguiente disparo gana +0.5% daño por energía actual, máx. ×8 | `unmodeled` (`modeled: false`) | **Desactivado**: no se puede simular la frecuencia de habilidades ni la energía actual, y asumir ×8 en cada disparo era irreal. Sigue en el selector con nota "Not modeled" y sin efecto en el cálculo. |
| **Secondary Fortifier** | ×8 daño a Overguard y roba 1 Overguard por cada 100 de daño (tope 15.000) | `overguardDamage` | El multiplicador ×8 se aplica a Overguard en analítico y simulación; el robo defensivo de Overguard no se simula. |
| **Secondary Irradiate** | Con 10 stacks de Radiation en el objetivo, 180% del daño del golpe en un área de 7 m a otros enemigos | `utility` | No añade daño al objetivo original; sin efecto en TTK de un objetivo único. |
| **Secondary Cryogenic** | Cada Puncture aplica 3 stacks de Cold al objetivo principal y a enemigos a 15 m | `punctureCold` | Solo objetivo principal; los 3 stacks usan tope 10 y duración 6 s (mods de duración), no se combinan con elementos. El analítico aproxima el lote como tasa extra de Cold; la simulación añade stacks reales. |
| **Secondary Dauntless** | Consume 18 de Overguard por impacto para sumar +36 daño base (200% de lo consumido) | `baseDamage` | Suma +36 a `B0` antes de mods; asume Overguard disponible en cada impacto (el pool del jugador no se simula). |
| **Secondary Targe** | Tras romperse el escudo, 3 s: los Weak Point kills restauran +48% del escudo máximo | `utility` | Defensivo, sin efecto en tiempo de muerte; texto informativo. |

## Cambios en arcanos que ya estaban

- **Cascadia Overcharge**: la wiki y su ejemplo (Lex Prime 25% con Pistol Gambit +120% y Overcharge +300% → 130%) indican que es **aditivo**. Antes el motor multiplicaba (`base × mods × 3`); corregido.
- **Cascadia Flare**: se sustituyó la estimación antigua por la esperanza exacta de stacks con temporizador compartido y tope, y se limita a un stack por disparo (nota de la wiki sobre Multishot/estados múltiples).
- **Cascadia Empowered**: antes la simulación no aplicaba el daño plano; ahora se aplica como instancia extra del tipo del estado que corresponda.
- **Akimbo Slip Shot**: se comprobó el valor (+65%) y se restringió a armas duales; antes aparecía en cualquier secundaria.
- **Secondary Dauntless / Secondary Targe**: siguen en el selector, pero ya no están como `modeled:false`; pasan a `baseDamage` y `utility` con su nota.
- **Secondary Surge**: desactivado (`modeled:false`, `kind:'unmodeled'`). Antes asumía ×8 en cada disparo; como el simulador no conoce la frecuencia de lanzamiento de habilidades ni la energía actual, ese supuesto es irreal. No afecta al daño y Auto arcanes lo excluye.
- **Secondary Outburst**: desactivado (`modeled:false`, `kind:'unmodeled'`). Antes asumía 12× combo consumido en cada cambio de arma; el combo melee y la frecuencia de cambio no se simulan y ese supuesto es irreal. No afecta al daño ni al crítico y Auto arcanes lo excluye.

## Pendiente fuera de alcance

- Arcanos de Primary y Melee restantes (28 en «Arcanes not in the app yet» de `/info`).
- Fuentes de estado/habilidades de Warframe (Kinship, Overguard de Dauntless, etc.) más allá de las suposiciones documentadas.
- Interacciones de armas concretas con Secondary Shiver (comportamiento multiplicativo en algunas armas) y agrupación exacta de impactos múltiples de Enervate/Encumber.
