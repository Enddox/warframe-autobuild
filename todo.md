# TODO — Warframe Autobuild

Seguimiento de **modelado pendiente** y **features pendientes** (verificación mod-por-mod en curso).

## Features / motor pendientes
- [x] **Daño de estado (Status Damage)** como multiplicador global de DoTs/procs (soporte `sdmg`/`statusDamage` en `sim.js`, aplicado a DoT/Blast; usado por *Pistol Elementalist*).
- [ ] **Efectos de punto débil (weak point / headshot)**: daño a punto débil y prob. crítica en punto débil (p. ej. *Pistol Acuity*).
- [ ] **Restricción “el multishot no puede modificarse”** (Acuity): el autobuild no impide añadir mods de multishot cuando aplica esta regla.
- [ ] **Restricción “solo semi-auto / cadencia de fuego no modificable”** (p. ej. *Semi-Pistol Cannonade*): aplicabilidad por `Trigger` implementada en `build.js` (`requiresTrigger`, coincidencia por inclusión); **bloqueo de `fr`** aún no aplicado.
- [ ] **Perforación (Punch Through)**: sin efecto en el cálculo de daño (anotado en mods relevantes).
- [ ] **Conversión/procs condicionales** (p. ej. *Hemorrhage*: Impacto → proc de Cortante, condicionado a cadencia).
- [ ] **Bonos de facción condicionales** (Expel/Primed Expel): `modeled: false`, sin multiplicador por facción objetivo.
- [ ] **Duración de estado** (Augur Seeker, Perpetual Agony): `modeled: false` / no afecta el modelo actual.
- [ ] **Mods de utilidad/Exilus sin impacto en daño** (munición, zoom, retroceso, ruido, movimiento, etc.): presentes como referencia, `modeled: false` cuando aplica.
- [ ] **Mods específicos de arma**: *Ruinous Extension* (beam, alcance), *Concealed Explosives* (arrojadizas), canticles/invocaciones de Tomo — `modeled: false`.
- [ ] **Mods PvP exclusivos**: no agregados a la librería (Blind Shot, Calculated Victory, Full Capacity, Heavy Warhead, Hydraulic Barrel, Impaler Munitions, Loose Magazine, Meteor Munitions, Night Stalker, Razor Munitions, Recuperate, Secondary Wind).
- [ ] **Interacción de elementos combinados directos** en mods (p. ej. *Accelerated Isotope* → Radiation, *Magnetic Might* → Magnetic): la magnitud se aplica, pero el emparejado/jerarquía con la lógica de combinación por slots (`sim.js`) puede no reflejar exactamente todas las reglas del juego. Revisar/validar.
- [ ] **Condicionales “siempre activas / stacks al máximo”** (Galvanized, Hydraulic Crosshairs, Sharpened Bullets, Pressurized Magazine, etc.): modeladas como supuesto fijo; podría añadirse modo condicional configurable.
- [ ] Revisar `verificado`/valores restantes en toda la librería (muchos mods siguen `verified: false` o con notas de valor no verificado).

## Modelado pendiente por mod (parcial / no modelado)
> Mods con `modeled: false` o con efectos importantes fuera del motor. Actualizar al verificar cada mod.

- [ ] **Pistol Acuity** — daño/crit de punto débil no modelado; bloqueo de multishot no aplicado.
- [ ] **Semi-Pistol Cannonade** — `dmg` modelado; restringido a armas cuyo `Trigger` incluye `Semi-Auto` (`requiresTrigger`); bloqueo de cadencia aún no aplicado; perforación no modelada.
- [ ] **Hemorrhage** — conversión Impacto→Cortante condicional no modelada.
- [x] **Pistol Elementalist** — `rl` y +90% daño de estado (`sdmg`) modelados.
- [ ] **Accelerated Isotope** — `elem`/`fr` modelados; matiz de elemento combinado directo (ver features).
- [ ] **Magnetic Might** — `elem`/`cd` modelados; matiz de elemento combinado directo.
- [ ] **Todos los `modeled: false` en `data/mods.js`** (actualmente ~48 entradas, todas las familias): facción, utilidad/Exilus, duración de estado, Tomo/beam/arrojadizas, etc. — verificar caso por caso.
- [ ] **Verificación de valores** mod-por-mod (en curso, guiada por el usuario).

## Notas
- El autobuild usa `sim.js` (modelo analítico + Monte Carlo) y restricciones simples (p. ej. máx. 2 mods `type:"elem"` en `build.js`). Ver `README.md` para convenciones de campos.
- Registrar aquí cada corrección/decisión tomada durante la verificación.
