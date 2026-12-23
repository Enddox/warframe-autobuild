import { describe, expect, it } from 'vitest';
import { parseBuildState } from './state';
import { conflicts, context, elemCount, finish, GOALS, optimize, SLOT_COUNT } from './model';

describe('new beam/pair optimizer', () => {
  it('keeps forced mods conflict-free, fills 8 slots and returns a valid deterministic build', () => {
    const state = parseBuildState(new URLSearchParams('weapon=Skana&slot=Melee&fm=Pressure%20Point'));
    const ctx = context(state.w!, state.idx, state);
    const chosen = optimize(ctx, ctx.lib, {});
    const names = chosen.map((m) => m.name);
    expect(names.length).toBe(SLOT_COUNT);
    expect(new Set(names).size).toBe(SLOT_COUNT);
    expect(names).toContain('Pressure Point');
    expect(names).not.toContain('Primed Pressure Point');
    expect(names).not.toContain('Sacrificial Pressure');
    for (let i = 0; i < chosen.length; i++) {
      for (let j = i + 1; j < chosen.length; j++) expect(conflicts(chosen[i], [chosen[j]]), names[i] + ' / ' + names[j]).toBe(false);
    }
    expect(elemCount(chosen)).toBeLessThanOrEqual(4);
    const R = finish(ctx, chosen);
    expect(R.built.ev.rate).toBeGreaterThan(R.stock.ev.rate);
    const again = optimize(ctx, ctx.lib, {});
    expect(again.map((m) => m.name).sort()).toEqual(names.slice().sort());
  }, 120_000);

  it('offers only Fastest kill and maps retired goal URLs to dps', () => {
    expect(Object.keys(GOALS)).toEqual(['dps']);
    expect(parseBuildState(new URLSearchParams('weapon=Skana&slot=Melee&goal=crit')).goal).toBe('dps');
    expect(parseBuildState(new URLSearchParams('weapon=Skana&slot=Melee&goal=status')).goal).toBe('dps');
  }, 120_000);
});
