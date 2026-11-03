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
build.js          Lógica de build.html (algoritmo del autobuild)

data/
  primary_weapons.js     window.WARFRAME_PRIMARY_WEAPONS
  secondary_weapons.js   window.WARFRAME_SECONDARY_WEAPONS
  melee_weapons.js       window.WARFRAME_MELEE_WEAPONS
  mods.js                window.WARFRAME_MODS (biblioteca de mods del autobuild)
```

Los datos se cargan con etiquetas `<script>` y no con `fetch()`, para que todo funcione al abrir los archivos con doble clic (`file://`). Cada página carga primero los `data/*.js`, luego `app.js` y al final su propio script.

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

`build.js` elige hasta 8 mods de `data/mods.js` con una búsqueda voraz: en cada paso añade la mod que más mejora el objetivo.

- Objetivos: `dps` (DPS esperado), `crit` (efectividad crítica y luego DPS) y `status` (procs por segundo y luego DPS).
- Los bonos del mismo tipo se suman entre sí y luego multiplican el valor base. El daño y los elementales se suman juntos.
- El estado por pellet se limita al 100%.
- Se permiten como máximo 2 mods elementales.
- Las incompatibilidades (`excludes`) se resuelven probando las dos alternativas y quedándose con la mejor build final.
- Familia de mods según el arma: melee → `melee`; secundaria → `pistol`; primaria con clase Shotgun → `shotgun`; el resto → `rifle`. Las armas de clase "Exalted Weapon" no se pueden modear.

**Es una estimación**, no un simulador. No considera capacidad de mods, polaridades, mods condicionales o Galvanized, Rivens, arcanos, bonos de facción ni armadura enemiga.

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
| `type` | `"elem"` en mods elementales |
| `excludes` | Nombres de mods incompatibles con esta |
| `verified` | `true` si el valor se comprobó en la wiki; si es `false`, la página lo muestra con ≈ |

Los valores son fracciones (`1.65` = +165%) y pueden ser negativos. Las mods con varios efectos simplemente combinan campos.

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
