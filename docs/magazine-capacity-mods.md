# Mods de capacidad de cargador (verificación completa)

Revisión de las páginas de la WARFRAME Wiki de los 16 mods de capacidad de cargador para armas primarias, secundarias y melee. Todos están en `src/data/mods.json` con su URL `wiki`, su valor de rango máximo y `verified: true`. Hay 15 mods activos con `mag` y un mod desactivado (`Combo Fury`, `modeled: false`).

## Tabla de modelado

| Mod | Familia | Rango máximo | Efecto (wiki) | Campos / notas |
|---|---|---|---|---|
| **Magazine Warp** | Rifle | 5 | +30% capacidad de cargador | `mag: 0.30`; excluye a Primed Magazine Warp. |
| **Primed Magazine Warp** | Rifle | 10 | +55% capacidad de cargador | `mag: 0.55`; excluye a Magazine Warp. |
| **Wildfire** | Rifle | 3 | +20% cargador y +60% daño Heat | `mag: 0.20`, `elem: 0.60`, `element: 'Heat'`. |
| **Tainted Mag** | Rifle | 10 | +66% cargador y −33% velocidad de recarga | `mag: 0.66`, `rl: -0.33`; `excludeClasses: ['Bow', 'Crossbow', 'Sniper Rifle']`. La wiki lo permite en rifles de asalto, lanzadores y semiautomáticas como Latron, y lo excluye en arcos, ballestas y francotiradores. |
| **Magnetic Capacity** | Rifle | 3 | +40% cargador y +60% daño Magnetic | `mag: 0.40`, `elem: 0.60`, `element: 'Magnetic'`; el Magnetic se añade directo y no entra en el emparejamiento elemental. |
| **Ammo Stock** | Shotgun | 5 | +60% capacidad de cargador | `mag: 0.60`; excluye a Primed Ammo Stock. |
| **Primed Ammo Stock** | Shotgun | 10 | +110% capacidad de cargador | `mag: 1.10`; excluye a Ammo Stock. |
| **Atomic Fallout** | Shotgun | 3 | +40% cargador y +60% daño Radiation | `mag: 0.40`, `elem: 0.60`, `element: 'Radiation'`; el Radiation se añade directo y no entra en el emparejamiento elemental. |
| **Shotgun Elementalist** | Shotgun | 5 | +90% daño de estado y +60% cargador | `mag: 0.60`, `sdmg: 0.90`; el daño de estado usa el mismo multiplicador que Pistol Elementalist y afecta a los DoTs. |
| **Burdened Magazine** | Shotgun | 5 | +60% cargador y −18% velocidad de recarga | `mag: 0.60`, `rl: -0.18`. |
| **Slip Magazine** | Pistol | 5 | +30% capacidad de cargador | `mag: 0.30`; ya no está como `modeled: false`; excluye a Primed Slip Magazine. |
| **Primed Slip Magazine** | Pistol | 10 | +55% capacidad de cargador | `mag: 0.55`; ya no está como `modeled: false`; excluye a Slip Magazine. |
| **Ice Storm** | Pistol | 3 | +40% cargador y +40% daño Cold | `mag: 0.40`, `elem: 0.40`, `element: 'Cold'`; ya existía y se mantiene verificado. |
| **Tainted Clip** | Pistol | 5 | +60% cargador y −30% velocidad de recarga | `mag: 0.60`, `rl: -0.30`; ya existía y se mantiene verificado. |
| **Stockpiled Blight** | Pistol, solo Kunai y Mk1-Kunai | 3 | +200% cargador y efecto Blight | `mag: 2.00`, `requiresWeapons: ['Kunai', 'Mk1-Kunai']`. El efecto radial Blight (daño Viral en 25 m, energía y velocidad de movimiento tras ganar afinidad) no se modela; la nota del mod lo indica. |
| **Combo Fury** | Melee, solo Glaives | 5 | Tras una muerte melee: +100% velocidad de recarga y +100% cargador para la secundaria durante 12 s | `modeled: false`, `onlyClasses: ['Glaive']`. No cambia el daño del arma melee y el simulador pelea con un arma a la vez; aparece en rojo con su motivo en la biblioteca de melee y en `/info`. |

## Reglas del motor

- **Cargador entero:** el tamaño final es `round(base.mag0 × (1 + mag))` y ese mismo entero se usa en el motor analítico y en `fightSim`. Ejemplos de la wiki comprobados en tests: Strun 6 × 1.60 = 9.6 → 10; Exergis 1 × 1.60 = 1.6 → 2; Braton 45 × 1.30 = 58.5 → 59; Kunai 10 × (1 + 2.00 + 0.40 + 0.30) = 37.
- **DPS sostenido:** el cargador más grande reduce la proporción de tiempo recargando y sube el DPS sostenido, no el daño por disparo. La velocidad de recarga negativa alarga la recarga: `reload = reload0 / max(0.05, 1 + rl + otros)`.
- **Armas que ignoran el cargador:** Bows, Epitaph, Epitaph Prime y las formas Incarnon no reciben bonos de capacidad de cargador (`noMagBonus` en `prepare()`); el motor pone `b.mag = 0` antes de calcular el ciclo. Los mods siguen apareciendo en la biblioteca cuando son equipables, pero el cálculo los ignora.
- **Restricciones:** `Tainted Mag` no se ofrece en arcos, ballestas ni francotiradores; `Stockpiled Blight` solo en Kunai y Mk1-Kunai; `Combo Fury` solo se lista en Glaives y queda desactivado. Los pares normal/Primed son mutuamente excluyentes.
- **Armas de batería:** usan el mismo modelo genérico de cargador y recarga; la regeneración de munición de las armas de batería no se simula.

## Pruebas

- `src/engines/magazineMods.test.ts` reúne 10 tests: valores de los 15 mods de cargador, `Combo Fury` desactivado, exclusividades, redondeo, recarga negativa, daño de estado de Shotgun Elementalist, ejemplos de Kunai, exclusión en Bows/Epitaph/Incarnon y restricciones por clase/arma.
- `e2e/smoke.e2e.ts` comprueba que Slip Magazine y Primed Slip Magazine ya no salen desactivados en la biblioteca, que Tainted Mag indica que no sirve en un arma incompatible, que Combo Fury sale desactivado con su motivo y que `/info` lo documenta.
