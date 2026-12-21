import { describe, expect, it } from 'vitest';
import { ENEMIES_DATA } from '../data';
import { byKey } from '../lib/catalog';
import { currentEnemy, factionSupportsArmor, factionSupportsShield, normalizeEnemyConfig } from '../lib/build/model';
import { buildParams, parseBuildState } from '../lib/build/state';

const F = ENEMIES_DATA.factions;

describe('faction stat restrictions', () => {
  it('declares shield, armor and note rules for every faction', () => {
    const noShield = ['Grineer', 'Kuva Grineer', 'Scaldra', 'Infested', 'Infested Deimos', 'Fornax Drowners', 'The Murmur', 'Sump Dazannah'];
    const withShield = ['Corpus', 'Corpus Amalgam', 'Orokin (Corrupted)', 'Sentient', 'Techrot', 'Neutralyst'];
    for (const name of Object.keys(F)) {
      expect(typeof F[name].shield, name).toBe('boolean');
      expect(typeof F[name].armor, name).toBe('boolean');
      expect(F[name].statNote, name).toBeTruthy();
      expect(factionSupportsShield(name), name).toBe(withShield.includes(name));
      expect(factionSupportsArmor(name), name).toBe(true);
    }
    for (const name of noShield) expect(F[name].shield, name).toBe(false);
    for (const name of withShield) expect(F[name].shield, name).toBe(true);
    expect(F.Corpus.statNote).toContain('Bursas');
    expect(F.Infested.statNote).toContain('Juggernauts');
    expect(F['The Murmur'].statNote).toContain('Rogue Necramechs');
    expect(F.Techrot.statNote).toContain('Scaart');
  });

  it('clamps shields from URLs for factions that have no shields', () => {
    const skana = byKey.get('Melee|Skana')!;
    for (const faction of ['Grineer', 'Kuva Grineer', 'Scaldra', 'Infested', 'Infested Deimos', 'Fornax Drowners', 'The Murmur', 'Sump Dazannah']) {
      const st = parseBuildState(new URLSearchParams(`weapon=${skana.name}&slot=Melee&cf=${encodeURIComponent(faction)}&cs=500&ca=300`));
      expect(st.custom.shield, faction).toBe(0);
      expect(st.custom.armor, faction).toBe(300);
      expect(currentEnemy(st).shield, faction).toBe(0);
      expect(buildParams(st).get('cs'), faction).toBe('0');
    }
    for (const faction of ['Corpus', 'Corpus Amalgam', 'Orokin (Corrupted)', 'Sentient', 'Techrot', 'Neutralyst']) {
      const st = parseBuildState(new URLSearchParams(`weapon=${skana.name}&slot=Melee&cf=${encodeURIComponent(faction)}&cs=120&ca=200`));
      expect(st.custom.shield, faction).toBe(120);
      expect(st.custom.armor, faction).toBe(200);
      const enemy = currentEnemy(st);
      expect(enemy.shield, faction).toBeGreaterThan(0);
      expect(enemy.armor, faction).toBeGreaterThan(0);
    }
  });

  it('normalizes a config when switching faction and guards the engine entry point', () => {
    expect(normalizeEnemyConfig({ faction: 'Grineer', health: 100, shield: 120, armor: 200, cap: 360, base: 1 }))
      .toEqual({ faction: 'Grineer', health: 100, shield: 0, armor: 200, cap: 360, base: 1 });
    const corpus = normalizeEnemyConfig({ faction: 'Corpus', health: 100, shield: 120, armor: 200, cap: 360, base: 1 });
    expect(corpus).toEqual({ faction: 'Corpus', health: 100, shield: 120, armor: 200, cap: 360, base: 1 });
    const st = parseBuildState(new URLSearchParams('weapon=Skana&slot=Melee&cf=Grineer'));
    expect(currentEnemy({ ...st, custom: { ...st.custom, shield: 500 } }).shield).toBe(0);
  });

  it('keeps reference enemies within their faction rules', () => {
    for (const e of ENEMIES_DATA.enemies) {
      expect(factionSupportsShield(e.faction) || e.shield === 0, e.name).toBe(true);
      expect(factionSupportsArmor(e.faction) || e.armor === 0, e.name).toBe(true);
    }
  });
});
