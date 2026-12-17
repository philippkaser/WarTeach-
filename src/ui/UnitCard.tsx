import { DATASHEETS, FACTIONS, WEAPONS } from '../game/data/factions';
import { ABILITY_INFO, abilityLabel, STAT_INFO, WEAPON_STAT_INFO } from '../game/data/glossary';
import type { Datasheet, Weapon } from '../game/types';
import { Tip } from './Tooltip';

export function StatBox({ k, value }: { k: string; value: string | number }) {
  const info = STAT_INFO[k];
  return (
    <Tip
      as="div"
      className="stat"
      tip={
        <>
          <b>{info.name}</b>
          <br />
          {info.text}
        </>
      }
    >
      <span>{info.short}</span>
      <b>{value}</b>
    </Tip>
  );
}

export function StatLine({ ds }: { ds: Datasheet }) {
  const s = ds.stats;
  return (
    <>
      <div className="statline">
        <StatBox k="M" value={`${s.M}"`} />
        <StatBox k="T" value={s.T} />
        <StatBox k="Sv" value={`${s.Sv}+`} />
        <StatBox k="W" value={s.W} />
        <StatBox k="Ld" value={`${s.Ld}+`} />
        <StatBox k="OC" value={s.OC} />
      </div>
      {(s.inv || s.fnp) && (
        <div className="statline extra">
          {s.inv && <StatBox k="inv" value={`${s.inv}++`} />}
          {s.fnp && <StatBox k="fnp" value={`${s.fnp}+++`} />}
        </div>
      )}
    </>
  );
}

function Th({ k, label }: { k: string; label: string }) {
  const info = WEAPON_STAT_INFO[k];
  return (
    <Tip
      as="th"
      tip={
        <>
          <b>{info.name}</b>
          <br />
          {info.text}
        </>
      }
    >
      {label}
    </Tip>
  );
}

export function AbilityChips({ w }: { w: Weapon }) {
  if (!w.abilities.length) return null;
  return (
    <div className="wab">
      {w.abilities.map((a, i) => (
        <Tip
          key={i}
          className="chip gold"
          tip={
            <>
              <b>{abilityLabel(a)}</b>
              <br />
              {ABILITY_INFO[a.kind].text.replace('X', String(a.value ?? 'X'))}
            </>
          }
        >
          {abilityLabel(a)}
        </Tip>
      ))}
    </div>
  );
}

export interface WeaponRowState {
  selected?: boolean;
  done?: boolean;
  disabledReason?: string;
  onClick?: () => void;
  checkbox?: boolean;
}

export function WeaponTable({ weapons, type, rowState }: { weapons: Weapon[]; type: 'ranged' | 'melee'; rowState?: (w: Weapon) => WeaponRowState }) {
  const list = weapons.filter((w) => w.type === type);
  if (!list.length) return null;
  return (
    <table className="wtable">
      <thead>
        <tr>
          <th>{type === 'ranged' ? 'RANGED WEAPONS' : 'MELEE WEAPONS'}</th>
          <Th k="range" label="RNG" />
          <Th k="A" label="A" />
          <Th k="skill" label={type === 'ranged' ? 'BS' : 'WS'} />
          <Th k="S" label="S" />
          <Th k="AP" label="AP" />
          <Th k="D" label="D" />
        </tr>
      </thead>
      <tbody>
        {list.map((w) => {
          const st = rowState?.(w) ?? {};
          return (
            <tr key={w.id} className={`${st.selected ? 'wsel' : ''} ${st.done ? 'wdone' : ''} ${st.onClick ? 'clickable' : ''}`} onClick={st.onClick} title={st.disabledReason}>
              <td>
                {st.checkbox && <span className={`checkbox ${st.selected ? 'on' : ''}`}>{st.selected ? '✓' : ''}</span>}
                {w.name}
                <AbilityChips w={w} />
              </td>
              <td>{w.type === 'melee' ? 'Melee' : `${w.range}"`}</td>
              <td>{w.attacks}</td>
              <td>{w.abilities.some((a) => a.kind === 'spray') ? 'N/A' : `${w.skill}+`}</td>
              <td>{w.strength}</td>
              <td>{w.ap === 0 ? '0' : w.ap}</td>
              <td>{w.damage}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function DatasheetBody({ ds, rowState, showTip = true }: { ds: Datasheet; rowState?: (w: Weapon) => WeaponRowState; showTip?: boolean }) {
  const weapons = ds.weapons.map((id) => WEAPONS[id]);
  return (
    <>
      <StatLine ds={ds} />
      <WeaponTable weapons={weapons} type="ranged" rowState={rowState} />
      <WeaponTable weapons={weapons} type="melee" rowState={rowState} />
      <div className="up-section">
        <h4>ABILITIES</h4>
        {ds.abilities.map((a) => (
          <div className="ability" key={a.name}>
            <b>{a.name}:</b> {a.text}
          </div>
        ))}
        <div className="ability" style={{ color: 'var(--muted)' }}>
          <b style={{ color: 'var(--muted)' }}>Keywords:</b> {ds.keywords.join(', ')}
        </div>
      </div>
      {showTip && <div className="tipbox">💡 {ds.tip}</div>}
    </>
  );
}

export function factionOf(dsId: string) {
  return FACTIONS[DATASHEETS[dsId].faction];
}
