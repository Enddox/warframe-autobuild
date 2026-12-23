/* Enemy shield mechanics (optional toggle) shared by the analytic, deterministic expected and
 * stochastic engines.
 *
 * Verified against WARFRAME Wiki:
 *  - Shield#Shield Gating: enemies have a 0.1 s shield gate; while it is active only 5% of direct
 *    damage reaches health; weak-point hits completely bypass it; status effects keep damaging
 *    through it; Toxin bypasses shields.
 *  - Enemy_Level_Scaling (Update 36): shield recharge delay is unified, scales from a minimum to a
 *    maximum depending on damage dealt to shields (breaking counts as 200% damage), up to 3 s;
 *    recharge rate scales with enemy level and accelerates while recharging, with a base multiplier
 *    jump after level 80; Magnetic status prevents shield regeneration for its duration.
 *
 * The wiki does not publish numeric constants for the enemy minimum delay or the recharge rate /
 * acceleration curves. Those are explicit APPROXIMATIONS below, labelled as such in /info and docs:
 * the gate (0.1 s / 5% / weak-point bypass) and the 3 s maximum delay are wiki-exact.
 */
export const SHIELD_GATE_DURATION = 0.1;
export const SHIELD_GATE_LEAK = 0.05;
export const SHIELD_RECHARGE_MAX_DELAY = 3;
export const SHIELD_RECHARGE_MIN_DELAY = 1; // approximation; wiki only states a min..max range
export const SHIELD_RECHARGE_ACCEL_CAP = 3; // approximation

export function shieldRechargeDelay(accumFrac: number) {
  if (!(accumFrac > 0)) return 0;
  const t = Math.max(0, Math.min(1, accumFrac / 2));
  return SHIELD_RECHARGE_MIN_DELAY + (SHIELD_RECHARGE_MAX_DELAY - SHIELD_RECHARGE_MIN_DELAY) * t;
}

/* Fraction of maximum shields per second before the while-recharging acceleration. */
export function shieldRechargePctPerSec(level: number) {
  const lv = Math.max(1, level || 1);
  return 0.04 + 0.0005 * Math.min(lv, 80) + 0.0015 * Math.max(0, lv - 80);
}

/* Multiplier over the first seconds of continuous recharge (1x at start, capped at 3x at 8 s). */
export function shieldRechargeAcceleration(elapsed: number) {
  return Math.min(SHIELD_RECHARGE_ACCEL_CAP, 1 + 0.25 * Math.max(0, elapsed));
}

/* Integral of shieldRechargeAcceleration over [from, to] seconds since recharge started. */
export function shieldRechargeIntegral(from: number, to: number) {
  const prim = (e: number) => {
    const x = Math.max(0, e);
    const edge = (SHIELD_RECHARGE_ACCEL_CAP - 1) / 0.25;
    if (x <= edge) return x + 0.125 * x * x;
    return edge + 0.125 * edge * edge + SHIELD_RECHARGE_ACCEL_CAP * (x - edge);
  };
  return Math.max(0, prim(to) - prim(from));
}

/* Fraction of health damage that gets through a shield gate: weak-point hits bypass it and the
 * rest is reduced to 5%. `bypassFrac` is the share of the hit's damage coming from weak points. */
export function shieldGateMultiplier(bypassFrac: number, leak = SHIELD_GATE_LEAK) {
  const b = Math.max(0, Math.min(1, bypassFrac || 0));
  return b + (1 - b) * leak;
}
