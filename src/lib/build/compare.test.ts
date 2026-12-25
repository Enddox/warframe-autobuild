import { describe, expect, it } from 'vitest';
import { compareParams, emptyCompareRiven, parseCompareState, rivenHasStats, verdictOf } from './compare';
import type { MarginalEstimate } from '../../engines/marginal';

function est(gain: number | null, ci: number | null, extra: Partial<MarginalEstimate> = {}): MarginalEstimate {
  return { gain, ci, runs: 48, valid: gain == null ? 0 : 48, missingFull: 0, missingVariant: 0, converged: true, atMax: false, ...extra };
}

describe('Riven compare URL state', () => {
  it('parses the shared weapon/scenario params and both prefixed Rivens', () => {
    const p = new URLSearchParams(
      'weapon=Lex%20Prime&slot=Secondary&cf=Grineer&ch=300&ca=500&level=60&attack=0&weak=50&reload=0&cond=0&inc=1,0,0&arc=Secondary%20Enervate&overcharge=0&buffs=5' +
      '&arvsc=145&arvms=191&arvel=Heat&arvelv=60&arvfac=Corpus&arvfacv=30&brvcc=120&brvdmg=85&brvel=Toxin&brvelv=45&brvfac=Infested&brvfacv=25',
    );
    const st = parseCompareState(p);
    expect(st.base.w?.name).toBe('Lex Prime');
    expect(st.base.idx).toBe(0);
    expect(st.base.rv.on).toBe(false);
    expect(st.base.forcedMods).toEqual([]);
    expect(st.base.weak).toBe(50);
    expect(st.base.reload).toBe(false);
    expect(st.base.cond).toBe(false);
    expect(st.base.inc).toEqual([1, 0, 0]);
    expect(st.base.arc).toBe('Secondary Enervate');
    expect(st.base.arcState.overcharge).toBe(false);
    expect(st.base.arcState.kinshipBuffs).toBe(5);
    expect(st.a).toMatchObject({ on: true, el: 'Heat', fac: 'Corpus' });
    expect(st.a.stats).toMatchObject({ sc: '145', ms: '191', elv: '60', facv: '30' });
    expect(st.b).toMatchObject({ on: true, el: 'Toxin', fac: 'Infested' });
    expect(st.b.stats).toMatchObject({ cc: '120', dmg: '85', elv: '45', facv: '25' });
    expect(rivenHasStats(st.a)).toBe(true);
    expect(rivenHasStats(st.b)).toBe(true);
    expect(rivenHasStats(emptyCompareRiven())).toBe(false);
  });

  it('round-trips through compareParams and ignores invalid/empty values', () => {
    const p = new URLSearchParams('weapon=Braton&slot=Primary&arvsc=145&arvms=191&arvel=Radiation&brelv=Nope&brvcc=abc&brvcd=-50');
    const st = parseCompareState(p);
    expect(st.a.el).toBe('');
    expect(st.a.stats.sc).toBe('145');
    expect(st.a.stats.ms).toBe('191');
    expect(st.b.el).toBe('');
    expect(st.b.stats.cc).toBe('');
    expect(st.b.stats.cd).toBe('-50');
    expect(rivenHasStats(st.a)).toBe(true);
    expect(rivenHasStats(st.b)).toBe(true);
    const st2 = parseCompareState(compareParams(st));
    expect(st2.base.w?.name).toBe('Braton');
    expect(st2.a).toEqual(st.a);
    expect(st2.b).toEqual(st.b);
    expect(st2.base.custom).toEqual(st.base.custom);
    expect(st2.base.inc).toEqual(st.base.inc);
    expect(st2.base.arc).toBe(st.base.arc);
    expect(st2.base.arcState).toEqual(st.base.arcState);
    expect(compareParams(st2).toString()).toBe(compareParams(st).toString());
  });

  it('returns empty params without a selected weapon', () => {
    const st = parseCompareState(new URLSearchParams('arvsc=145&brvms=100'));
    expect(st.base.w).toBeNull();
    expect(st.a.stats.sc).toBe('145');
    expect(compareParams(st).toString()).toBe('');
  });

  it('treats zero/blank stats as empty and negative/any nonzero stat as present', () => {
    expect(rivenHasStats({ on: true, el: '', fac: '', stats: { dmg: '' } })).toBe(false);
    expect(rivenHasStats({ on: true, el: '', fac: '', stats: { dmg: '0', sc: '0.0', ms: 'NaN' } })).toBe(false);
    expect(rivenHasStats({ on: true, el: '', fac: '', stats: { dmg: '-20' } })).toBe(true);
    expect(rivenHasStats({ on: true, el: '', fac: '', stats: { elv: '60' } })).toBe(true);
  });
});

describe('Riven compare verdict', () => {
  it('declares A the winner only when its paired 95% CI is entirely above zero', () => {
    const aOverB = est(12.5, 1.1);
    const bOverA = est(-11.2, 0.9);
    expect(verdictOf(aOverB, bOverA)).toEqual({ winner: 'a', advantage: aOverB, signed: aOverB });
  });

  it('declares B the winner and reports B positive advantage from its own paired study', () => {
    const aOverB = est(-8.4, 1.2);
    const bOverA = est(9.2, 1.3);
    const v = verdictOf(aOverB, bOverA);
    expect(v.winner).toBe('b');
    expect(v.advantage).toBe(bOverA);
    expect(v.signed).toBe(aOverB);
  });

  it('calls it a tie when the 95% CI includes zero or the paired difference is zero', () => {
    expect(verdictOf(est(0.8, 1.5), est(-0.7, 1.4)).winner).toBe('tie');
    expect(verdictOf(est(0, 0), est(0, 0)).winner).toBe('tie');
    expect(verdictOf(est(-1.2, 1.6), est(1.1, 1.5)).winner).toBe('tie');
  });

  it('falls back to the reversed study or missing-kill information when a side has no valid pairs', () => {
    expect(verdictOf(null, est(15, 1)).winner).toBe('b');
    expect(verdictOf(est(null, null, { valid: 0, missingVariant: 3 }), null).winner).toBe('a');
    expect(verdictOf(null, est(null, null, { valid: 0, missingVariant: 2 })).winner).toBe('b');
    expect(verdictOf(null, null).winner).toBe('none');
  });
});
