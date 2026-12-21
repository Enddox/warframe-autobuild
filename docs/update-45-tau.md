# Update 45: Tau — extracción y brechas para Warframe Autobuild

Fuente: <https://wiki.warframe.com/w/Update_45:_Tau> (actualizada al 19-dic-2026;
incluye Hotfix 45.0.1 a 45.0.5.1) y páginas de daño/enemigos/armas/arcanos enlazadas.
Fecha de extracción: 2026-12-20.

> **Estado (2026-12-21):** implementado en el proyecto. Esta nota resume qué quedó
> modelado y qué queda pendiente. Tau no es un modo separado: todo el contenido nuevo
> se integra en el mismo motor, biblioteca de mods, selector de facciones y slot de
> arcanos, y funciona contra cualquier facción (y lo del Origen funciona en Tau).

Este documento resume **todo lo nuevo de la update que afecta a una herramienta de
armas, mods y builds** y lo compara con lo que ya tiene el proyecto. Lo demás de la
update (quest, mapa, hubs, sindicatos, misiones, cosméticos, música, Warframes)
queda listado aparte como fuera de alcance.

## 1. Contenido nuevo que ya está en los datos de armas

Los generadores de la wiki ya actualizaron el dataset el 2026-12-20. Están presentes:

| Arma | Tipo | Notas |
|---|---|---|
| **Vondar** | Escopeta primaria (Semi-Auto; Alt-Fire Semi-Auto) | Sentient; disparo primario y alternativo con 6 proyectiles. |
| **Rauta Prime** | Escopeta primaria (Semi-Auto) | Firmas de Kullervo Prime; 10 proyectiles/status 30%. |
| **Corecracker** | Secundaria Exalted (Semi-Auto; Alt-Fire Mag Burst + Radial) | Arma Exalted de Brysko; `Class: Exalted Weapon`, MR 0, `Disposition: 0`. Ya aparece como no apta para Riven. |
| **Rain & Shine** | Melee Fist (Normal, Slam, Heavy Slam) | Trait *Sunshower* (+150% Finisher Damage y 20% chance de abrir a Finisher si hay 3+ enemigos cerca). |
| **Dabormu** | Melee Tonfa (Normal, Slam, Heavy Slam) | Trait: slide attacks lanzan orbe que aplica Tau Status fuerte y derriba; los haces aplican Tau reducido. |
| **Vitrica Prime** | Melee Heavy Blade (Normal, Glass Explosion, Slam, Heavy Slam) | Trait: ataque aéreo en Aim Glide glassa enemigos; Slam shatter glass. |

Warframe nuevo: **Brysko** (Exalted Corecracker, Hound moddable **Laika**, garras
**Stena-Zix**, que no admiten Rivens). Kullervo Prime no cambia armas existentes.

**Brechas de datos detectadas en armas:**

- **Haalvu** es un arma primaria de **daño Tau puro** (33 en Normal Attack / 34 en
  Alt-Fire, 100% Tau); `src/data/primary_weapons.json` la guardaba con todos los
  tipos a 0 y `prepare()` la convertía en Impact 1. **Corregido:** se añadió la
  columna `Tau` (33/34) y el campo `Tau` ya está en `WeaponEntry`/`TYPES`. El
  generador externo `WarframeWeapons` no extrae Tau del CSV de la wiki; si se
  regenera el JSON, hay que volver a aplicar Tau a Haalvu.
- **Venato Prime** aplica Tau Status sólo a través de su efecto único (sus filas de
  daño son IPS normales); su trait no está modelado, igual que otros traits de armas.
- No hay más armas con Tau innato según la página de Daño/Tau (Haalvu y Venato Prime).
- Los traits nuevos (Dabormu slide Tau, Rain & Shine finisher, Vitrica glass, Rauta
  combo, Vondar cargas/homing, Corecracker pseudo-core) no se modelan en el simulador
  de DPS actual y no estaban modelados antes para armas con traits.

## 2. Expansión de daño Tau (lo más importante para el motor)

### 2.1 Daño y estado Tau

- **Tau** es un tipo de daño **físico** (junto con Impact/Puncture/Slash y los nuevos
  Bind/Marrow/Rend). Los mods de Tau suman al **Base Damage** igual que un elemental.
- El estado Tau aplica **Status Chance Vulnerability**:
  - **+10% de probabilidad de estado recibida por stack**, hasta **10 stacks** =
    **+100%** (multiplicador ×2 sobre la probabilidad de estado de la fuente).
  - Cada stack dura **8 s de forma independiente**; al pasar de 10 stacks se
    reemplaza el más antiguo.
  - Es **multiplicativo** con la probabilidad de estado de la fuente. Ejemplo oficial:
    210% de status con 5 stacks (×1.5) → 315%; con 10 stacks (×2.0) → 420%.
  - Los **procs forzados** no generan procs extra por esta vulnerabilidad.
- El texto de la update dice "capping Status Chance Multiplier at 100%", pero la
  página de Daño/Tau lo aclara: son +10% por stack hasta +100% (×2), consistente con
  el ejemplo.

### 2.2 Mods nuevos de daño Tau (familia del proyecto)

Máximo rango:

| Mod | Familia | Efecto | Notas |
|---|---|---|---|
| **Sensate Rounds** | Rifle | +90% Tau Damage | Naramon, rango máx. 5 |
| **Sensate Shell** | Shotgun | +90% Tau Damage | |
| **Sensate Shot** | Pistol | +90% Tau Damage | |
| **Sensate Strike** | Melee | +90% Tau Damage | |
| Sensate Claws | Claws (Beast) | +90% Tau Damage | fuera de la herramienta |
| Sensate Edge | Archmelee | +120% Tau Damage | fuera de la herramienta |
| Sensate Barrel | Archgun | +120% Tau Damage | fuera de la herramienta |

### 2.3 Tipos combinados nuevos (Tau + IPS)

| Nuevo tipo | Combinación | Efecto de estado |
|---|---|---|
| **Bind** | Tau + Impact | Al morir el enemigo afectado, atrae a los enemigos a 5 m (+1 m por stack, máx. 10 stacks = 15 m; 17 m con mejora del Fornax Ante). |
| **Marrow** | Tau + Puncture | Redirige al enemigo afectado el 15% del daño recibido por el jugador (+5% por stack; 8 stacks = 50% por enemigo; tope 80% entre todos los enemigos, 13 stacks). El daño redirigido se mitiga por armadura pero no dos veces. |
| **Rend** | Tau + Slash | Al morir el enemigo: 20% de probabilidad de Health Orb y 5% de Energy Orb por stack (máx. 10 stacks = 200% / 50%). |

Reglas de combinación (wiki de Daño/Tau, Bind, Marrow y Rend):

- **No se combinan con los tipos base** del arma. Hace falta equipar **a la vez un mod
  de IPS y un mod de Tau**.
- El arma debe tener ese tipo físico en su daño base (no basta con que el arma no
  tenga IPS, como Haalvu o Grimoire; los mods IPS no les afectan). El valencia de
  Impacto de un arma Adversary tampoco basta sin mod de Impact.
- **Rivens** pueden hacer de mod de IPS para habilitar la combinación, incluso si
  modifican el tipo físico en negativo, siempre que no lo dejen en 0.
- El resultado suma las cantidades de ambos tipos (ej. 20 Impact moddado + 190 Tau =
  210 Bind). Los tres tipos nuevos son **físicos** (no los propaga Melee Influence).
- Los **procs forzados** de un tipo físico eliminan el tipo combinado IPS y dejan sólo
  el Tau añadido (ej. Exodia Contagion, explosión de Glaive).
- Si hay varios IPS moddados, importa la posición/orden relativa de los mods (la wiki
  da el ejemplo Rending Strike → Sensate Strike → Heavy Trauma, donde Puncture se
  combina en Marrow). Hay que verificar/portar la regla exacta de prioridad antes de
  implementarlo en el autobuild.
- Los tres estados nuevos cuentan como estados distintos para mods tipo Galvanized
  Shot / Condition Overload aunque su efecto no sea daño directo.
- En la herramienta actual no hay simulación de daño recibido, muertes múltiples ni
  economía de orbes: Bind, Marrow y Rend no aportan daño directo al TTK de un solo
  enemigo; su valor real en el motor es repartir el daño y contar como estado activo.

### 2.4 Riven e IPS

- Los **bonos de IPS en Rivens suben ×1.5** (los números que muestra el juego ya
  vienen multiplicados). En la herramienta el Riven es un mod personalizado donde se
  escriben los números tal como los muestra el juego, así que no hay que multiplicar
  nada; sólo actualizar el texto de ayuda/limitaciones.
- **Tau no puede aparecer en un Riven ni ciclarse en él.** El panel de Riven no debe
  ofrecer Tau.
- Los mods de IPS existentes se actualizaron (máximo rango). Los que están hoy en la
  librería de la herramienta marcados con ★:

| Mod | Antes | Ahora |
|---|---|---|
| Rupture / Disruptor / Comet Blast / Meteor Crash | +90% Impact | +150% Impact |
| Crash Course / Full Contact / Pummel / Collision Force | +120% Impact | +180% Impact y +60% Damage (Collision Force: +60% Melee Damage) |
| Pummel ★ (pistol) | +120% Impact | +180% Impact y +60% Damage |
| Concussion Rounds ★ (pistol) | +90% Impact | +150% Impact |
| Saxum Spittle ★ (pistol) | +90% Impact y +60% Status | +120% Impact y +60% Status |
| Saxum Thorax | +90% Impact y +60% Status | +120% Impact y +60% Status |
| Heavy Trauma / Primed Heavy Trauma | +90% / +165% Impact | +150% / +275% Impact |
| Piercing Hit / Flechette / No Return ★ / Sundering Strike / Quasar Drill / Nebula Bore | +90% Puncture | +150% Puncture |
| Accelerated Blast | +60% Puncture y +60% Fire Rate | +90% Puncture y +60% Fire Rate |
| Jugulus Spines ★ / Jugulus Barbs | +90% Puncture y +60% Status | +120% Puncture y +60% Status |
| Rending Strike | +80% Puncture y +60% Slash | +110% Puncture y +90% Slash |
| **Bore ★ (pistol)** | +120% Puncture | +180% Puncture y **+1 max Puncture stacks** |
| Piercing Caliber / Breach Loader / Auger Strike | +120% Puncture | +180% Puncture y **+1 max Puncture stacks** |
| Sawtooth Clip / Shredder / Razor Shot ★ / Jagged Edge / Zodiac Shred / Astral Slash | +90% Slash | +150% Slash |
| Fanged Fusillade / Sweeping Serration / Buzz Kill | +120% Slash | +180% Slash y +45% Status Duration |
| Maim ★ (pistol) | +120% Slash | +180% Slash y +45% Status Duration |
| Carnis Stinger ★ / Carnis Mandible | +90% Slash y +60% Status | +120% Slash y +60% Status |
| Amar's Contempt | +90% Melee Damage y +30% Slash | +90% Melee Damage y +60% Slash |

★ = ya está en `src/data/mods.json` y necesita actualización de valores (Bore,
Concussion Rounds, Pummel, Saxum Spittle, No Return, Jugulus Spines, Carnis Stinger,
Maim, Razor Shot). Ojo: la página de la update escribe por error "+180% **Impact**" en
Piercing Caliber, Breach Loader, Bore y Auger Strike; por nombre y por las notas debe
ser **Puncture** (confirmar en la página de cada mod antes de cargarlo).

Cambios de mecánica asociados:

- **Bore y los otros tres mods** suben el máximo de stacks de Puncture de 5 a 6.
  `src/engines/sim.ts` (`punctureCC`) y `src/engines/fight.ts` (`capOf.Puncture`)
  tienen el tope 5 fijo; hay que modelar el +1 stack. Piercing Caliber también debería
  subir el máximo de Marrow en el futuro, pero el propio parche indica que aún no está
  activo en el juego.
- **Status Duration +45%** de Fanged Fusillade / Sweeping Serration / Maim / Buzz Kill:
  el campo `dur` y `durOf` ya existen, pero Maim está en la librería y hay que añadir
  el `dur: 0.45`.
- El cambio de Hotfix 45.0.3 que impedía la recursión de Status Chance fue
  **revertido en Hotfix 45.0.4**; no hay que modelar ninguna restricción de recursión
  permanente.

## 3. Mods nuevos relevantes para el autobuild

Todos a rango máximo. "Merciful" = sólo contra enemigos abiertos a Mercy Kills.

| Mod | Familia | Efecto | Modelado posible |
|---|---|---|---|
| **Kinbound Hornet Strike** | Pistol | +220% Damage; ×1.33 daño a Sentients. Umbra. Incompatible con Hornet Strike / Flawed Hornet Strike. | Sí: `dmg: 2.2`, facción Sentient 0.33 con ×1.33; bonos de set Kinbound. |
| **Kinbound Gunslinger** | Pistol | +132% Fire Rate; ×1.33 daño a Sentients. Umbra. Parte del set Kinbound. | Sí: `fr: 1.32` y facción Sentient. |
| **Focus Fire** | Rifle | +180% Weak Point Damage y +60% Electricity | Sí: `wpd: 1.8`, elemento directo; sólo con weak points > 0%. |
| **Overkill** | Shotgun | +180% Weak Point Damage y +60% Toxin | Sí. |
| **Crack Shot** | Pistol | +180% Weak Point Damage y +60% Cold | Sí. |
| **Exploitation** | Rifle | +300% Weak Point Damage a enemigos abiertos a Mercy Kills | Requiere estado "mercy open" que no existe; candidato a `modeled: false` o toggle condicional. |
| **Death Sender** | Shotgun | +300% Weak Point Damage a enemigos abiertos a Mercy Kills | Igual. |
| **Final Mercy** | Pistol | +300% Weak Point Damage a enemigos abiertos a Mercy Kills | Igual. |
| **Point Attraction** | Shotgun | Weak Point hits aplican Void Status (Bullet Attractor) 2 s | Utilidad/aim-assist; no afecta DPS de un objetivo fijo; `modeled: false`. |
| **Caustic Induction** | Rifle | +60% Corrosive y +40% Fire Rate | Sí: `elem: 0.6 element Corrosive` directo + `fr: 0.4`. |
| **Caustic Ruinate** | Shotgun | +60% Corrosive y +40% Critical Damage | Sí: `elem` directo + `cd: 0.4`. |
| **Caustic Fortuity** | Pistol | +60% Corrosive y +40% Critical Chance | Sí: `elem` directo + `cc: 0.4`. |
| **Caustic Span** | Melee | +60% Corrosive y +1 Range | Corrosivo sí; Range no se modela. |

Nombres finales de los Caustic (Hotfix 45.0.2): Caustic Trigger → Caustic Induction,
Caustic Ravage → Caustic Ruinate, Caustic Scope → Caustic Fortuity, Caustic Reach →
Caustic Span (los de Claws/Archmelee/Archgun quedan fuera).

**Set Kinbound** (2 piezas: Hornet Strike + Gunslinger):

- Con una sola pieza: cada mod da su valor normal (+220% dmg / +132% FR; ×1.33 a
  Sentients).
- Con las dos piezas: los valores primarios de ambos suben +25% → **+275% Damage** y
  **+165% Fire Rate**; el multiplicador a Sentients sube a **×1.70 en cada mod**. El
  motor suma los bonus de facción de los dos mods (convención aditiva existente):
  `1 + 0.70 + 0.70 = ×2.40` contra Sentients; queda pendiente confirmar si en el
  juego se suman o multiplican entre sí.
- La librería actual sólo procesa el set Vigilante; el set Kinbound se añadió con
  manejo dinámico en `configure()` y el grupo de facción `"Sentient"` en
  `enemies.json`.

Mods nuevos fuera del optimizador de armas (Warframe/Parazon/Aura/Augment):
Regenerating Vitality, Evasive Recovery, Elemental Focus (aura +12% squad Status
Chance), Sentient Training (aura +60% Overshield Capacity), Essence Siphon,
Detonation Injector, Rakhali's Charge, Redline Barrage, Undying Rampage, Blazing
Glory. Quedan fuera salvo que algún día se agregue un constructor de Warframes.

## 4. Arcanos nuevos

13 en total; 5 son de arma y 8 de Warframe/Operador. Todos a rango máximo:

### Arcanos de arma (aplicables a la herramienta)

| Arcano | Slot | Efecto final | Modelado posible |
|---|---|---|---|
| **Melee Scourge** | Melee | On Melee Hit: 15% de probabilidad de aplicar 7 Status Effects aleatorios mientras Combo Count < 5x (según notas, 5x aún funciona; 6x o más lo bloquea; no aplica Tau/Bind/Marrow/Rend). | Complejo: añade procs aleatorios por golpe; requiere modelar La Melee Scourge como fuente de estados extra. |
| **Secondary Dauntless** | Secondary | Consume 18 Overguard por golpe para aumentar el daño base del arma en 200% del Overguard consumido (= +36 daño base por golpe a rango 5). | Requiere asumir Overguard del jugador (no se simula daño recibido); candidato a toggle "Overguard disponible" o aproximación +36 flat. |
| **Shotgun Chipflip** | Primary (Shotgun) | **Valor final tras Hotfix 45.0.4:** Weak Point hits con 3 perdigones: +150% Critical Chance 5 s. Non-Weak Point hits con 3 perdigones: +150% Critical Hit Damage 5 s. Ambos buffs son aditivos con Blunderbuss/Ravage y afectan a todo el daño saliente; se pueden tener a la vez. | Complejo pero factible: depende de perdigones por disparo y de la tasa de weak points; con menos de 3 perdigones no activa. |
| **Primary Darkshot** | Primary | On Player Invisible upon damaging Overguard: +300% Critical Chance 24 s. | Condición invisibilidad + Overguard enemigo (sólo Eximus u otros con Overguard); candidato a condicional/toggle. |
| **Secondary Targe** | Secondary | On Shield Break: 3 s, Weak Point kills restauran +48% max Shields. | Defensivo, sin efecto en DPS; `modeled: false` o informativo. |

**Ojo:** los datos actuales de `arcanes.json` sólo contenían arcanos de slot
`Secondary`; `currentArcane()` en `model.ts` despachaba por `kind` y cualquier `kind`
desconocido caía en la rama `killStacks`. **Corregido:** `arcanes.json` tiene ahora 11
arcanos (6 previos + 5 de U45). Se añadieron los slots `Shotgun`/`Primary`/`Melee`,
los kinds `chipflip` (Shotgun Chipflip, con temporizadores reales de 5 s en simulación y uptime estacionario exacto en analítico) y `randomStatus`
(Melee Scourge, modelado como procs extra esperados) y `unmodeled` para Secondary
Dauntless, Primary Darkshot y Secondary Targe (`modeled: false`, se muestran en el
selector con su nota).

### Arcanos fuera del optimizador de armas

- Fornax: Arcane Transposition (Warframe).
- Perita: Arcane Excision (Warframe; heal 12% a rango 5 tras el fix del Hotfix
  45.0.3), Arcane Glacier (Warframe), Arcane Rapport (Warframe).
- Tau Steel Path: Arcane Barricade (Warframe), Arcane Investment (Warframe), Arcane
  Thermodynamic (Warframe), Magus Phase (Operator).

## 5. Enemigos y facciones nuevas

| Facción | Modificadores de daño | Bonus de facción | Notas |
|---|---|---|---|
| **Fornax Drowners** | Cold +50%, Electricity +50%, Toxin −50%; resto neutral (Tau neutral) | **Sentient** (los Kinbound deben llevar ×1.33/×1.70 contra ellos; Hotfix 45.0.2/45.0.4) | Enemigos de Fornax: Drowners + Fornax Vulchie + Hokra Brothers. |
| **Sump Dazannah** | Impact +50%, Tau +50%, Radiation −50%; resto neutral | No consta | Enemigos de Perita. |
| **Sentient** (existente) | Cold +50%, Radiation +50%, Corrosive −50% | Añadir `bonus: "Sentient"` | Antes no tenía `bonus`; lo necesitan los Kinbound. |

- En `src/data/enemies.json` sólo existen las facciones antiguas; faltan las dos
  nuevas y el `bonus: "Sentient"` en Sentient.
- **Escalado:** `src/engines/enemy.ts` elige la curva con `faction.scaling`
  (`grineer`, `corpus`, `infested`, `corrupted`, `murmur`, `scaldra`, `techrot`). No
  hay curva `sentient`; Sentient usa `murmur`. **Implementado con marcadores:** Fornax
  Drowners usa `murmur` y Sump Dazannah `grineer`; falta confirmar la curva de escalado
  de nivel real de ambas facciones (la wiki indica que las misiones endless de Tau
  escalan tan rápido como Void Cascade/Zariman, pero eso es velocidad de misión, no
  necesariamente la curva de vida/escudo por nivel).
- **Adaptación Sentient:** la update menciona que se corrigió la adaptación de
  Sentients a tipos de daño (vuelven a su resistencia original). La herramienta no
  modela adaptación/resistencias dinámicas de Sentient; queda como limitación conocida.

## 6. Cambios de Hotfix que afectan valores finales

- **45.0.2:** renombrado de los Caustic mods (nombres finales arriba).
- **45.0.3:** eliminada la recursión de Status Chance → **revertida en 45.0.4** (no
  cambia el modelo).
- **45.0.4:** **Shotgun Chipflip completamente reworkeado**; usar los valores finales
  (+150% CC / +150% CD con 3 perdigones), no los de lanzamiento (+200% status / +200%
  weak point damage).
- **45.0.4:** punto de atracción sólo afecta al shotgun equipado (bugfix, sin efecto en
  el modelo) y los mods Kinbound ya hacen daño extra a Hive-Drowned Sentients de
  Fornax (por eso Fornax Drowners cuenta como Sentient).
- **45.0.3:** heal de Arcane Excision corregido a 2-12% (fuera de alcance).
- **45.0.3:** fix de daño compartido de Brysko's Takedown (no aplica a armas).
- **45.0.5/45.0.5.1:** sólo cambios de spawns, recursos, VFX, misiones; nada de mods
  ni armas.

## 7. Qué tenemos que cambiar en Warframe Autobuild

| Sistema / archivo | Estado actual | Cambio necesario | Prioridad |
|---|---|---|---|
| `src/types/warframe.ts` (`DamageType`) y `src/engines/sim.ts` (`TYPES`, `COMBO`, `DUR`) | Sólo 14 tipos (IPS + HCET + Void); sin Tau/Bind/Marrow/Rend | Añadir los 4 tipos nuevos; Tau con estado de stacks de 8 s; Bind/Marrow/Rend como estados sin daño directo; actualizar etiquetas/iconos del detalle y la tabla. | Alta |
| `src/engines/sim.ts` (combinación de elementos y `configure`) | Combina sólo HCET en pares y elementos directos; no hay mods Tau ni combinación Tau+IPS | Añadir estadística `tau` (y posible `tauPct`/`elem`), reglas de combinación Tau+IPS con mods, requisito de IPS base, orden/prioridad de mods, y cálculo de Bind/Marrow/Rend. Definir cómo interactúa con HCET y con `elementOutcome`. | Alta (diseño + tests) |
| `src/engines/sim.ts` + `fight.ts` (status chance) | La probabilidad de estado es fija (`sc`) por golpe; sin vulnerabilidad Tau | Modelar stacks Tau (10 × 10%, 8 s individuales) multiplicando la status chance de golpes posteriores; procs forzados no se multiplican. En analítico, aproximar/iterar la tasa; en `fight.ts`, estado real por tick. | Alta |
| `src/engines/sim.ts` (`punctureCC`) y `fight.ts` (`capOf.Puncture`) | Tope de stacks Puncture = 5 | Añadir campo de mod para +1 max Puncture stacks (Bore y los otros tres) y usar tope 6 si está equipado. | Media |
| `src/data/mods.json` | 13 rifle, 14 shotgun, 95 pistol, 9 melee; varios IPS con valores viejos | Actualizar los 9 mods IPS presentes (ver tabla §2.4) y añadir los nuevos mods de §3 (Sensate, Kinbound, Focus Fire, Overkill, Crack Shot, Exploitation, Death Sender, Final Mercy, Point Attraction, Caustic ×4, Maim `dur`, etc.). Marcar `verified` y `note`. | Alta |
| `src/engines/sim.ts` (`configure`) | Sólo maneja set Vigilante | Añadir set Kinbound (2 piezas: +25% al stat primario y ×1.70 a Sentient con ambos); validar incompatibilidades Hornet Strike / Gunslinger. | Media |
| `src/lib/build/model.ts` (`currentArcane`, `arcaneOptions`, `arcaneInfo`) + `src/engines/*` | Sólo arcanos Secondary: killStacks, critStacks, flatOnProc, flareStacks, conditionalCrit, ammoEfficiency | Añadir slots Primary/Shotgun/Melee y los kinds de los 5 arcanos nuevos (o marcarlos `modeled: false` con nota). Revisar UI de arcanos y `arcPctStr`/auto arcano. | Alta (datos) / Media (cálculo) |
| `src/data/enemies.json` | 12 facciones; Sentient sin bonus | Añadir Fornax Drowners (Cold+0.5, Electricity+0.5, Toxin-0.5, bonus Sentient), Sump Dazannah (Impact+0.5, Tau+0.5, Radiation-0.5) y `bonus: "Sentient"` a Sentient. Confirmar `scaling` para ambas. | Alta |
| `src/data/primary_weapons.json` + generador | Haalvu sin Tau (todo 0 → Impact 1) | Añadir `Tau` al schema/generador y corregir Haalvu (33/34 Tau 100%). Mantener filas nuevas ya cargadas. | Alta |
| Reglas de Riven | Riven personalizado con stats escritos a mano; sin Tau | No multiplicar IPS ×1.5 (el usuario ya escribe el valor del juego); actualizar hint para mencionar el ×1.5 y que Tau no puede ir en Riven. No añadir campo Tau. | Baja |
| UI de detalle/build/tabla | Muestra tipos de daño y leyendas de elementos | Añadir Tau/Bind/Marrow/Rend a los textos de tipos, orden de elementos y explicación de combinación; actualizar el texto de ayuda de `BuildResultView` (dice que sólo combinan elementos HCET). | Media |
| Tests / fixtures | Paridad numérica de armas existentes; E2E de 4 vistas | No deben cambiar los números de armas sin Tau; añadir tests de Tau (stack status chance), combinación, mods IPS actualizados, set Kinbound, arcanos nuevos y facciones. | Alta |
| `README.md`, `AGENTS.md`, `docs/model.md`, `todo.md` | Desactualizados respecto a U45 | Documentar el sistema Tau y lo que quede `modeled: false`; actualizar contadores si cambian (no cambian: 623 armas, 6 arcanos → pasarán a más arcanos). | Media |

### Decisiones de modelado a confirmar antes de programar

1. **Tau en el motor:** ¿lo modelamos completo (stacks + combinación + nuevos tipos)
   o hacemos primero una fase de datos (mods, facciones, armas) y después el motor?
2. **Marrow/Bind/Rend:** al no haber daño recibido/multienemigo/orbes, su efecto
   directo en DPS es 0; ¿los añadimos sólo para reparto de daño y conteo de estados
   (Galvanized), o los dejamos fuera del cálculo y sólo mostramos el tipo?
3. **Shotgun Chipflip y Secondary Dauntless:** ¿los aproximamos con supuestos
   (Overguard disponible, 3+ perdigones y tasa de weak points) o los marcamos
   `modeled: false` hasta tener una simulación más fina?
4. **Melee Scourge:** el pool de "7 random Status Effects" y la regla de combo <5x
   necesitan una decisión de modelado (probabilidad por golpe, selección de estados).
5. **Facciones nuevas:** confirmar curva de escalado de Fornax Drowners y Sump
   Dazannah; mientras tanto usar una curva existente o no permitir escalado por nivel.

## 8. Fuera de alcance de Warframe Autobuild

No afectan al optimizador de armas: nueva quest Tau y mapa (Fornax, Perita, hubs,
misiones, Nightwalk, Ringway, Portau, Fornax Ante, sindicatos, recursos), Brysko y
Laika como Warframe/compañero, Kullervo Prime Access, Prime Legends/reliquias,
cosméticos/TennoGen, Somachords, Honoria, Captura Scenes, mods de Warframe/Parazon/
Aura/Augment, arcanos de Warframe/Operador y cambios de QoL/FX/UI. Tampoco cambian
las 623 armas del dataset.

## 8.1. Estado de implementación (2026-12-21)

Implementado en la misma app y el mismo motor (sin modos separados):

- Tipos `Tau`, `Bind`, `Marrow`, `Rend` en `DamageType`, `TYPES`, detalle de arma y UI de build.
- Estado Tau en analítico (`tauMultAt`/`ratesAt`) y en `fightSim` (stacks reales por golpe, cap 10, 8 s); procs forzados no multiplicados.
- Combinación Tau + IPS con mods, requisito de IPS base, orden por mods y variantes en `orderings()`.
- Rework IPS en los 9 mods presentes; `punctureStacks` y `cfg.pMax` para Bore.
- Mods nuevos en `mods.json` (Sensate ×4, Focus Fire, Overkill, Crack Shot, Caustic ×4, Kinbound ×2, Exploitation, Death Sender, Final Mercy, Point Attraction) y set Kinbound.
- Arcanos nuevos en `arcanes.json` (11 en total): `Shotgun Chipflip` y `Melee Scourge` modelados; Secondary Dauntless, Primary Darkshot y Secondary Targe listados con `modeled: false` y su nota en UI.
- Facciones Fornax Drowners y Sump Dazannah y `bonus: "Sentient"` en Sentient. Escalado provisional: `murmur` para Drowners y `grineer` para Sump Dazannah.
- Haalvu con Tau 33/34 en `primary_weapons.json`.
- UI: colores y filas de tipos nuevos en el detalle, textos de estados/arcanos/combinación en Build, aviso de Riven IPS ×1.5 y Tau no permitido.
- Tests: `src/engines/update45.test.ts` (12 tests), E2E nuevo de U45 y actualización de los valores esperados de Strun Wraith (36,562 DPS) y Lex Prime (28,303 DPS) porque el optimizador ya elige mods nuevos.

Pendiente o aproximado:

- **No modelados:** Secondary Dauntless (necesita pool de Overguard del jugador), Primary Darkshot (invisibilidad + Overguard enemigo), Secondary Targe (defensivo), Exploitation/Death Sender/Final Mercy (estado Mercy-open), Point Attraction (Void Bullet Attractor).
- **Aproximaciones:** Shotgun Chipflip simula temporizadores reales de 5 s y el analítico usa uptime estacionario exacto; Melee Scourge tiene interruptor Combo below 6× (off por defecto) y distribución uniforme con reemplazo; el analítico de Tau usa una curva esperada de stacks.
- **Por confirmar:** curvas de escalado de Fornax Drowners/Sump Dazannah; si los dos bonus Sentient de Kinbound se suman (el motor da ×2.40) o se multiplican; el CSV/generador de armas tendrá que añadir Tau si se regenera el dataset.

## 9. Fuentes consultadas

- Update 45: Tau — <https://wiki.warframe.com/w/Update_45:_Tau>
- Tau Damage — <https://wiki.warframe.com/w/Damage/Tau_Damage>
- Bind / Marrow / Rend — <https://wiki.warframe.com/w/Damage/Bind_Damage>,
  <https://wiki.warframe.com/w/Damage/Marrow_Damage>,
  <https://wiki.warframe.com/w/Damage/Rend_Damage>
- Fornax Drowners / Sump Dazannah / Sentient —
  <https://wiki.warframe.com/w/Damage/Fornax_Drowners>,
  <https://wiki.warframe.com/w/Damage/Sump_Dazannah>,
  <https://wiki.warframe.com/w/Damage/Sentient>
- Arcanos: Melee Scourge, Secondary Dauntless, Shotgun Chipflip, Primary Darkshot,
  Secondary Targe (páginas individuales de la wiki).
- Kinbound Set / Hornet Strike — <https://wiki.warframe.com/w/Kinbound_Set>
- Haalvu — <https://wiki.warframe.com/w/Haalvu>
