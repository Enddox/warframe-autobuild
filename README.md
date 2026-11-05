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
sim.js            Motor de combate con efectos de estado (modelo analítico + Monte Carlo)
build.js          Lógica de build.html (optimizador, interfaz y gráficas)

data/
  primary_weapons.js     window.WARFRAME_PRIMARY_WEAPONS
  secondary_weapons.js   window.WARFRAME_SECONDARY_WEAPONS
  melee_weapons.js       window.WARFRAME_MELEE_WEAPONS
  mods.js                window.WARFRAME_MODS (biblioteca de mods del autobuild)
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
- `build.html?weapon=Lex%20Prime&slot=Secondary&goal=crit`

## Autobuild de mods

El autobuild busca las 8 mods de `data/mods.js` que dan más daño real **contando los efectos de estado**. Está repartido en dos archivos:

- `sim.js`: el motor de combate (modelo analítico y simulación). Objeto global `WFSim`.
- `build.js`: interfaz, optimizador (búsqueda de mods) y gráficas.

### Qué simula

Cada pellet tira crítico y estado. Cuando hay un proc, el tipo de estado se elige según el peso de cada tipo de daño en el daño modificado del arma (un arma casi toda de Heat casi siempre aplica Heat). Reglas de cada estado (WARFRAME Wiki, *Status Effect*):

| Estado | Efecto modelado |
|---|---|
| Slash | Sangrado: 35% del daño base por tick × 6. Ignora armadura. Sin límite de stacks |
| Heat | 50% por tick × 6 y -50% de armadura mientras esté activo |
| Toxin / Electricity | 50% por tick × 6 |
| Gas | 50% por tick × 6, máximo 10 stacks |
| Blast | 30% del daño base tras 1.5 s |
| Viral | Daño a la salud +100%, +25% por stack extra, máximo +325% (10 stacks) |
| Corrosive | Armadura -26%, -6% por stack extra, máximo -80% |
| Cold | Multiplicador crítico +0.1, +0.05 por stack, máximo +0.5 (congelado a 10 stacks: +1.0) |
| Puncture | +5% de probabilidad de crítico por stack, máximo +25% |
| Impact, Magnetic, Radiation, Void | Sin efecto de daño modelado |

Los ticks de daño heredan el crítico del impacto que los provocó. Los elementos de las mods se combinan **por pares y en orden** (Cold + Toxin → Viral, Heat + Toxin → Gas…); el optimizador prueba los emparejamientos posibles. Galvanized Shot cuenta cuántos tipos de estado distintos hay activos en cada momento.

### Dos motores, una configuración

1. **Modelo analítico** (`WFSim.evaluate`). Los procs llegan como un proceso de Poisson, así que los stacks activos de cada estado siguen una distribución de Poisson. Los efectos con tope (Viral, Cold, Corrosive, Puncture, Gas) se promedian exactamente sobre esa distribución, y el DPS se integra en el tiempo para incluir el arranque de los stacks. Es muy rápido (unos 20 ms por arma entera), así que sirve para puntuar miles de builds.
2. **Simulación Monte Carlo** (`WFSim.simulate`). Dispara tiro a tiro: crítico por pellet, recarga, tiradas de estado, duración de cada stack y ticks de daño. Se ejecuta sobre la build final (150 combates) para verificarla y dibujar la gráfica. En pruebas sobre ~125 armas, la mediana de diferencia entre ambos fue del 3% (p90: 7%).

### Optimizador

1. Búsqueda voraz: en cada paso añade la mod que más sube la puntuación.
2. Búsqueda local: intenta cambiar cada mod elegida por otra y se queda con el cambio si mejora. Así resuelve incompatibilidades (`excludes`) y combinaciones que la búsqueda voraz no ve.
3. Máximo 4 mods elementales.

Objetivos: `dps` (DPS total del combate), `crit` (efectividad crítica y luego DPS) y `status` (procs por segundo y luego DPS).

Escenario ajustable en la página: duración del combate (10/30/60 s), armadura del objetivo (0/300/1000/3000) e incluir o no el tiempo de recarga. La URL guarda estos valores (`time`, `armor`, `reload`, `goal`).

Familia de mods según el arma: melee → `melee`; secundaria → `pistol`; primaria con clase Shotgun → `shotgun`; el resto → `rifle`. Las armas de clase "Exalted Weapon" no se pueden modear.

### Suposiciones y límites

Un solo objetivo, sin escudos, tipo de salud neutro, probabilidad de estado limitada al 100% por pellet, efectos de área ignorados y los stacks de Heat tratados como los de otros daños por tiempo. No considera capacidad de mods, polaridades, Rivens, arcanos ni bonos de facción. Las mods condicionales se calculan siempre activas y con los stacks al máximo. **Es una estimación, no un simulador exacto del juego.**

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
| `modeled` | `false` = la mod se lista pero el autobuild la ignora (de utilidad o sin valor verificado; las condicionales sí se calculan, con la condición siempre activa) |
| `note` | Texto libre junto a la mod (condiciones, efectos no modelados) |
| `element` | `Heat`, `Cold`, `Electricity` o `Toxin` en mods elementales. Obligatorio si la mod tiene `elem` |
| `mag` / `rl` | Bonus de tamaño del cargador / de velocidad de recarga (negativo = más lenta) |
| `type` | `"elem"` en mods elementales |
| `excludes` | Nombres de mods incompatibles con esta |
| `verified` | `true` si el valor se comprobó en la wiki; si es `false`, la página lo muestra con ≈ |

Los valores son fracciones (`1.65` = +165%) y pueden ser negativos. **Regla de condiciones:** las mods condicionales (al hacer headshot, al matar, al apuntar…) se calculan como si su condición fuera siempre verdadera y con los stacks al máximo. Por ejemplo, Galvanized Crosshairs vale `cc: 3.2` (+120% + 5 × 40%) y Galvanized Diffusion `ms: 2.3` (+110% + 4 × 30%). Documenta la cuenta en la `note` de cada mod. `"modeled": false` queda solo para mods de utilidad o sin valor verificado. Las mods con varios efectos simplemente combinan campos.

Aviso: los valores de mods cambian con las actualizaciones del juego. Solo algunos están marcados como `verified: true`; el resto conviene revisarlos en la wiki.

## Actualizar los datos de armas

Reemplaza los archivos de `data/` conservando el formato (`window.NOMBRE = { ..., "weapons": [...] };`) y los nombres de campo (`Name`, `AttackName`, `TotalDamage`, `CritChance`, `AvgShotDmg`, etc.). La fecha que aparece en el pie de página sale de `downloaded_at_utc`.

## Diseño

Inspirado en [lawsofux.com](https://lawsofux.com/).

- Los colores y el tema están definidos como variables CSS al inicio de `style.css`. El tema claro se activa con `data-theme="light"` en `<html>`.
- La preferencia de tema se guarda en `localStorage` (clave `wf-theme`). Un pequeño script en el `<head>` de cada página la aplica antes de pintar para evitar parpadeos.
- Accesibilidad: enlace "Skip to main content", foco visible, buscador tipo combobox con teclado (↑ ↓ Enter Esc), cabeceras de tabla ordenables con `aria-sort`, objetivos táctiles de 44 px y soporte de `prefers-reduced-motion`.

## Notas para mantener el código

- La cabecera y el pie de página están repetidos en los 4 HTML (son estáticos). Si cambias la navegación, edítala en las cuatro páginas.
- Todo el texto de la interfaz está en inglés.
- Los nombres de arma se escapan con `WF.esc()` antes de insertarlos en HTML; mantenlo en cualquier código nuevo que use `innerHTML`.
- No hay dependencias ni paso de compilación.
