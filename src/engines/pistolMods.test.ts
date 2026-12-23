import { describe, expect, it } from 'vitest';
import { MODS_DATA } from '../data';
import type { Mod } from '../types/warframe';

const mod = (name: string) => MODS_DATA.families.pistol.mods.find((m: Mod) => m.name === name)!;

describe('pistol mods verified against the WARFRAME Wiki', () => {
  it('has no unverified pistol mods and keeps the max-rank values checked on each page', () => {
    const unverified = MODS_DATA.families.pistol.mods.filter((m: Mod) => m.verified === false);
    expect(unverified).toEqual([]);
    expect(mod('Convulsion')).toMatchObject({ elem: 0.9, element: 'Electricity', verified: true });
    expect(mod('Deep Freeze')).toMatchObject({ elem: 0.9, element: 'Cold', verified: true });
    expect(mod('Heated Charge')).toMatchObject({ elem: 0.9, element: 'Heat', verified: true });
    expect(mod('Primed Heated Charge')).toMatchObject({ elem: 1.65, element: 'Heat', verified: true });
    expect(mod('Pathogen Rounds')).toMatchObject({ elem: 0.9, element: 'Toxin', verified: true });
    expect(mod('Expel The Murmur')).toMatchObject({ fdmg: 0.3, faction: 'Murmur', verified: true });
    expect(mod('Embedded Catalyzer')).toMatchObject({ sc: 0.9, conditional: true, verified: true });
    expect(mod('Embedded Catalyzer').modeled).not.toBe(false);
  });

  it('documents values and weapon restrictions for the non-damage, Exilus and Tome mods', () => {
    expect(mod('Synth Charge')).toMatchObject({ modeled: false, verified: true });
    expect(mod('Synth Charge').note).toContain('+200% damage');
    expect(mod('Air Recon').note).toContain('-60% zoom');
    expect(mod('Hawk Eye').note).toContain('+80% zoom');
    expect(mod('Concealed Explosives').onlyClasses).toEqual(['Thrown']);
    expect(mod('Concealed Explosives').note).toContain('250 Blast');
    for (const name of ['Fass Canticle', 'Jahu Canticle', 'Khra Canticle', 'Lohk Canticle', 'Netra Invocation', 'Ris Invocation', 'Vome Invocation', 'Xata Invocation']) {
      expect(mod(name).onlyClasses, name).toEqual(['Tome']);
      expect(mod(name).modeled, name).toBe(false);
      expect(mod(name).verified, name).toBe(true);
    }
    expect(mod('Fulmination').note).toContain('+24% blast radius');
    expect(mod('Primed Fulmination').note).toContain('+44% blast radius');
    expect(mod('Primed Pistol Ammo Mutation').note).toContain('92.4%');
  });
});
