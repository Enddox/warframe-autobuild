import { describe, expect, it } from 'vitest';
import { context, isAdversaryWeapon } from './model';
import { parseBuildState } from './state';

describe('progenitor elemental bonus (Kuva / Coda / Tenet)', () => {
  it('only recognizes Kuva, Tenet and Coda weapons', () => {
    for (const n of ['Kuva Nukor', 'Tenet Cycron', 'Coda Synapse', 'Coda Catabolyst', 'Dual Coda Torxica']) expect(isAdversaryWeapon(n), n).toBe(true);
    for (const n of ['Strun Wraith', 'Soma Prime', 'Lex Prime', 'Skana', 'Coda']) expect(isAdversaryWeapon(n), n).toBe(false);
  });

  it('adds 60% of base damage as the chosen element only for adversary weapons', () => {
    const withEl = context(parseBuildState(new URLSearchParams('weapon=Kuva%20Nukor&slot=Secondary&elembonus=Heat')).w!, 0,
      parseBuildState(new URLSearchParams('weapon=Kuva%20Nukor&slot=Secondary&elembonus=Heat')));
    const plainState = parseBuildState(new URLSearchParams('weapon=Kuva%20Nukor&slot=Secondary'));
    const plain = context(plainState.w!, plainState.idx, plainState);
    // Kuva Nukor: 21 Radiation base + 60% (12.6) Heat.
    expect(withEl.base.share.Heat).toBeCloseTo(12.6 / 33.6, 12);
    expect(plain.base.share.Heat || 0).toBe(0);
    // A non-adversary weapon ignores an old elembonus URL parameter.
    const brS = parseBuildState(new URLSearchParams('weapon=Braton&slot=Primary&elembonus=Heat'));
    const brPlainS = parseBuildState(new URLSearchParams('weapon=Braton&slot=Primary'));
    const br = context(brS.w!, brS.idx, brS), brPlain = context(brPlainS.w!, brPlainS.idx, brPlainS);
    expect(br.base.share.Heat || 0).toBe(brPlain.base.share.Heat || 0);
  });
});
