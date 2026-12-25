import type { ReactNode } from 'react';
import { ARCANES_DATA } from '../data';
import type { Weapon } from '../lib/catalog';
import {
  arcaneInfo, arcaneOptions, currentArcane, ARC_KINSHIP_MAX_BUFFS, ARC_OVERCHARGE_ENERGY_MAX,
  ARC_WARFRAME_ARMOR_MAX, ARC_EXPOSURE_MAX_STACKS, ARC_RETALIATION_SHIELDS_MAX,
  ARC_RETALIATION_OVERSHIELDS_MAX,
} from '../lib/build/model';
import type { ArcaneState } from '../lib/build/types';
import { ComboSelect } from './ComboSelect';
import { Switch } from './Switch';

interface ArcaneSlotProps {
  w: Weapon;
  arc: string;
  arcState: ArcaneState;
  onArcChange: (value: string) => void;
  onArcStateChange: (patch: Partial<ArcaneState>) => void;
  showAuto?: boolean;
  autoArc?: boolean;
  onAutoArcChange?: (value: boolean) => void;
  /** Optional simulated marginal node shown next to the slot description. */
  pct?: ReactNode;
  className?: string;
  note?: string;
}

/* Shared weapon-arcane selector, conditional controls and description used by the build result and
 * the Riven compare page. Manual selection keeps the same ids (arcSel, arcOverchargeChk, ...) on both pages. */
export function ArcaneSlot({
  w, arc, arcState, onArcChange, onArcStateChange,
  showAuto = true, autoArc = false, onAutoArcChange, pct, className, note = 'Needs an Arcane Adapter.',
}: ArcaneSlotProps) {
  const arcOpts = arcaneOptions(w);
  const arcCurrent = currentArcane(w, arc, arcState);
  const arcValue = arcCurrent ? arcCurrent.name : '';
  const arcChoices = [
    { value: '', label: '— None —' },
    ...arcOpts.map((a) => ({
      value: a.name,
      label: a.name,
      disabled: a.modeled === false || a.kind === 'unmodeled',
      reason: a.modeled === false || a.kind === 'unmodeled' ? (a.note || 'Not modeled') : undefined,
    })),
  ];
  return (
    <div className={`slot exilus-slot arcane-slot${className ? ' ' + className : ''}`}>
      <span className="n">ARCANE SLOT</span>
      {arcOpts.length ? (
        <ComboSelect
          id="arcSel"
          label="Arcane"
          value={arcValue}
          options={arcChoices}
          itemNoun="arcanes"
          clearable={false}
          className="arc-select"
          onChange={onArcChange}
        />
      ) : <span className="muted" style={{ fontSize: '.88rem' }}>No arcanes in the library for this weapon type yet. Add them to data/arcanes.</span>}
      {arcCurrent?.kind === 'conditionalCrit' ? (
        <div className="arc-controls">
          <Switch id="arcOverchargeChk" checked={arcState.overcharge} onChange={(v) => onArcStateChange({ overcharge: v })}>Overshields active</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'weakCrit' ? (
        <div className="arc-controls">
          <Switch id="arcAccuracyChk" checked={arcState.accuracy} onChange={(v) => onArcStateChange({ accuracy: v })}>Roll buff active (4 s)</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'ammoEfficiency' ? (
        <div className="arc-controls">
          <Switch id="arcAkimboChk" checked={arcState.akimbo} onChange={(v) => onArcStateChange({ akimbo: v })}>Sliding / aim gliding</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'baseDamage' ? (
        <div className="arc-controls">
          <Switch id="arcDauntlessChk" checked={arcState.dauntless} onChange={(v) => onArcStateChange({ dauntless: v })}>Overguard available</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'randomStatus' ? (
        <div className="arc-controls">
          <Switch id="arcScourgeChk" checked={arcState.scourge} onChange={(v) => onArcStateChange({ scourge: v })}>Combo below 6×</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'buffCrit' ? (
        <div className="arc-controls">
          <label className="arc-number" htmlFor="arcKinshipBuffs">
            <span>Active Warframe buffs</span>
            <input
              id="arcKinshipBuffs"
              className="input"
              type="number"
              min={0}
              max={ARC_KINSHIP_MAX_BUFFS}
              step={1}
              value={arcState.kinshipBuffs}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ kinshipBuffs: isFinite(v) ? Math.min(ARC_KINSHIP_MAX_BUFFS, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: '.76rem' }}>Starts at 3 buffs (wiki example); Auto arcanes assumes 3 buffs.</span>
        </div>
      ) : null}
      {arcCurrent?.kind === 'warframeArmorDamage' ? (
        <div className="arc-controls">
          <label className="arc-number" htmlFor="arcBulwarkArmor">
            <span>Warframe armor</span>
            <input
              id="arcBulwarkArmor"
              className="input"
              type="number"
              min={0}
              max={ARC_WARFRAME_ARMOR_MAX}
              step={1}
              value={arcState.warframeArmor}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ warframeArmor: isFinite(v) ? Math.min(ARC_WARFRAME_ARMOR_MAX, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: '.76rem' }}>0–1000 gives nothing; caps at 1500 armor (+500%).</span>
        </div>
      ) : null}
      {arcCurrent?.kind === 'conditionalMultishotEnergy' ? (
        <div className="arc-controls">
          <Switch id="arcPrimaryOverchargeChk" checked={arcState.primaryOverchargeActive} onChange={(v) => onArcStateChange({ primaryOverchargeActive: v })}>Energy above 90%</Switch>
          <label className="arc-number" htmlFor="arcPrimaryOverchargeEnergy">
            <span>Warframe max energy</span>
            <input
              id="arcPrimaryOverchargeEnergy"
              className="input"
              type="number"
              min={0}
              max={ARC_OVERCHARGE_ENERGY_MAX}
              step={1}
              value={arcState.primaryOverchargeEnergy}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ primaryOverchargeEnergy: isFinite(v) ? Math.min(ARC_OVERCHARGE_ENERGY_MAX, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: '.76rem' }}>Caps at 1000 max energy (+350% multishot).</span>
        </div>
      ) : null}
      {arcCurrent?.kind === 'conditionalMultishotReload' ? (
        <div className="arc-controls">
          <Switch id="arcVendettaChk" checked={arcState.vendettaClose} onChange={(v) => onArcStateChange({ vendettaClose: v })}>Kill within 5 m (sustained)</Switch>
          <span className="muted" style={{ fontSize: '.76rem' }}>Assumes the 15 s buff is refreshed; actual distance/kills are not simulated.</span>
        </div>
      ) : null}
      {arcCurrent?.kind === 'conditionalReload' ? (
        <div className="arc-controls">
          <Switch id="arcFractalChk" checked={arcState.fractalResetActive} onChange={(v) => onArcStateChange({ fractalResetActive: v })}>Ability cast in last 5 s</Switch>
        </div>
      ) : null}
      {arcCurrent?.kind === 'conditionalElement' ? (
        <div className="arc-controls">
          <label className="arc-number" htmlFor="arcExposureStacks">
            <span>Ability cast stacks</span>
            <input
              id="arcExposureStacks"
              className="input"
              type="number"
              min={0}
              max={ARC_EXPOSURE_MAX_STACKS}
              step={1}
              value={arcState.meleeExposureStacks}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ meleeExposureStacks: isFinite(v) ? Math.min(ARC_EXPOSURE_MAX_STACKS, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: '.76rem' }}>+60% Corrosive damage per stack (max 4 = +240%).</span>
        </div>
      ) : null}
      {arcCurrent?.kind === 'shieldDamage' ? (
        <div className="arc-controls">
          <label className="arc-number" htmlFor="arcRetaliationShields">
            <span>Current shields</span>
            <input
              id="arcRetaliationShields"
              className="input"
              type="number"
              min={0}
              max={ARC_RETALIATION_SHIELDS_MAX}
              step={200}
              value={arcState.retaliationShields}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ retaliationShields: isFinite(v) ? Math.min(ARC_RETALIATION_SHIELDS_MAX, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <label className="arc-number" htmlFor="arcRetaliationOvershields">
            <span>Current overshields</span>
            <input
              id="arcRetaliationOvershields"
              className="input"
              type="number"
              min={0}
              max={ARC_RETALIATION_OVERSHIELDS_MAX}
              step={200}
              value={arcState.retaliationOvershields}
              onChange={(ev) => {
                const v = parseInt(ev.target.value, 10);
                onArcStateChange({ retaliationOvershields: isFinite(v) ? Math.min(ARC_RETALIATION_OVERSHIELDS_MAX, Math.max(0, v)) : 0 });
              }}
            />
          </label>
          <span className="muted" style={{ fontSize: '.76rem' }}>30% per 200 shields, 15% per 200 overshields; additive with Pressure Point.</span>
        </div>
      ) : null}
      <span className="fx">
        {arcaneInfo(w, arcValue, arcState)}
        {arcValue && ARCANES_DATA.arcanes.find((a) => a.name === arcValue)?.wiki ? (
          <> <a className="wiki-link" href={ARCANES_DATA.arcanes.find((a) => a.name === arcValue)!.wiki} target="_blank" rel="noopener noreferrer" title={`${arcValue} on WARFRAME Wiki`}>Wiki ↗</a></>
        ) : null}
      </span>
      {showAuto && onAutoArcChange ? (
        <label style={{ marginLeft: 8, fontSize: '.85rem' }}>
          <input type="checkbox" checked={autoArc} onChange={(ev) => onAutoArcChange(ev.target.checked)} /> Auto arcanes
        </label>
      ) : null}
      {pct}
      <span className="muted exilus-note">{note}</span>
    </div>
  );
}
