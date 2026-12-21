import primaryRaw from './primary_weapons.json';
import secondaryRaw from './secondary_weapons.json';
import meleeRaw from './melee_weapons.json';
import modsRaw from './mods.json';
import arcanesRaw from './arcanes.json';
import enemiesRaw from './enemies.json';
import incarnonRaw from './incarnon.json';
import wikiRaw from './wiki.json';
import type {
  ArcanesData,
  EnemiesData,
  IncarnonData,
  ModsData,
  WeaponDataset,
  WikiData,
} from '../types/warframe';

export const PRIMARY_DATA = primaryRaw as unknown as WeaponDataset;
export const SECONDARY_DATA = secondaryRaw as unknown as WeaponDataset;
export const MELEE_DATA = meleeRaw as unknown as WeaponDataset;
export const MODS_DATA = modsRaw as unknown as ModsData;
export const ARCANES_DATA = arcanesRaw as unknown as ArcanesData;
export const ENEMIES_DATA = enemiesRaw as unknown as EnemiesData;
export const INCARNON_DATA = incarnonRaw as unknown as IncarnonData;
export const WIKI_DATA = wikiRaw as unknown as WikiData;

export const DATASETS: Record<'Primary' | 'Secondary' | 'Melee', WeaponDataset> = {
  Primary: PRIMARY_DATA,
  Secondary: SECONDARY_DATA,
  Melee: MELEE_DATA,
};
