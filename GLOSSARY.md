# GLOSSARY — Warframe Autobuild

Términos del dominio usados en la interfaz y el motor. No incluye detalles de implementación.

- **Arma**: fila agrupada por nombre en los datasets de primarias, secundarias o melee.
- **Ataque / modo de ataque**: cada fila del arma (`Normal Attack`, `Incarnon Form`, etc.).
  Una misma arma puede tener varios ataques con estadísticas distintas.
- **Slot**: categoría de arma (`Primary`, `Secondary`, `Melee`).
- **Mod**: modificación equipable. `modeled: false` marca utilidad no puntuada.
- **Mod condicional**: mod cuyo bono depende de una condición (matar, apuntar, etc.). Se cuenta
  como siempre activo al máximo de stacks salvo que el usuario lo desactive.
- **Set**: conjunto de mods con un bono por número de piezas. El contador de la build solo suma
  piezas del arma; las de Warframe no se modelan.
- **Arcano**: bono equipado en el slot de arcano. Los arcanos de stacks empiezan en 0 y se
  acumulan durante la simulación.
- **Incarnon Genesis**: sistema de evoluciones de un arma. EVO1 desbloquea la forma Incarnon;
  EVO2–EVO4 ofrecen perks seleccionables.
- **Estado (proc)**: efecto de estado aplicado por un golpe. Por encima de 100% de probabilidad,
  un golpe garantiza `floor(sc)` procs y la fracción es la probabilidad de un proc extra.
- **Stack**: acumulación de un estado o bono, con tope, duración y reglas de refresco propias.
- **Daño de estado / DoT**: daño por tick de estados como Slash, Heat, Toxin, Electricity o Gas.
- **Riven**: mod personalizado definido por el usuario; ocupa un slot y se modela desde sus
  números.
- **Exhaustive search**: búsqueda que evalúa combinaciones de mods una por una, con presupuesto
  opcional para secundarias.
- **TTK**: tiempo hasta matar al enemigo configurado.
- **DPS efectivo**: daño por segundo esperado contra las capas del enemigo (Overguard, escudo,
  salud) con armadura, facción y estados incluidos.
