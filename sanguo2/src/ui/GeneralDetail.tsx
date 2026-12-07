import { generalLevel, generalWar } from '@core/selectors';
import { RULES, nextLevelExp, troopMix } from '@core/rules';
import { TRAIT_EFFECTS } from '@core/traits';
import { closeGeneralDetail, game, selectedDetailId, staticContent } from '@client/store';
import { localName } from '@content/i18n';
import { getPortraitUrl } from '@render/portraits';
import { zh } from './format';

const STATUS: Record<string, [string, string]> = {
  active: ['在职', 'Active'],
  free: ['在野', 'Free'],
  captured: ['被俘', 'Captive'],
  dead: ['阵亡', 'Dead'],
};

const TERRAIN: Record<string, [string, string]> = {
  plain: ['平地', 'Plain'],
  water: ['水', 'Water'],
  mountain: ['山', 'Mountain'],
};

/** 特性说明：把数值加成翻成人话 */
function traitText(name: string, isZh: boolean): string {
  const e = TRAIT_EFFECTS[name];
  if (!e) return isZh ? '特殊称号（无额外加成）' : 'Title (no bonus)';
  const bits: string[] = [];
  if (e.atk) bits.push(`攻击 +${Math.round((e.atk - 1) * 100)}%`);
  if (e.guard) bits.push(`受伤 -${Math.round((1 - e.guard) * 100)}%`);
  if (e.move) bits.push(`机动 +${e.move}`);
  if (e.tactic) bits.push(`战术值 +${e.tactic}`);
  if (e.duel) bits.push(`单挑 +${Math.round((e.duel - 1) * 100)}%`);
  if (e.charm) bits.push(`劝降 ${e.charm > 0 ? '+' : ''}${Math.round(e.charm * 100)}%`);
  return bits.join('，') || (isZh ? '无额外加成' : 'no bonus');
}

/** 武将详情 [D]：把规则里已有、但界面上此前看不到的成长信息展示出来 */
export function GeneralDetail() {
  const id = selectedDetailId.value;
  if (id === null) return null;
  const s = game.value;
  const g = s.generals[id];
  const def = staticContent.generals[id];
  if (!g || !def) return null;

  const isZh = zh();
  const lv = generalLevel(g);
  const need = nextLevelExp(g.exp);
  const gearName = (itemId?: number, atk?: boolean): string => {
    if (itemId === undefined) return '—';
    const it = staticContent.items[itemId];
    if (!it) return '—';
    const bonus = atk ? it.atk : it.def;
    const armorTag = !atk && it.armorClass ? (it.armorClass === 'heavy' ? ' 重甲' : ' 轻甲') : '';
    return `${localName(it.name)} ${atk ? '攻' : '防'}+${bonus ?? 0}${armorTag}`;
  };
  const treasureName = (itemId: number | undefined, stat: 'move' | 'tactics'): string => {
    if (itemId === undefined) return '—';
    const it = staticContent.items[itemId];
    if (!it) return '—';
    return `${localName(it.name)} ${stat === 'move' ? '移动' : '战术'}+${it[stat] ?? 0}`;
  };
  const faction = g.factionId !== undefined ? s.factions[g.factionId] : undefined;
  const scenarioFaction = faction
    ? staticContent.scenarios[s.scenarioId]?.factions[faction.id]
    : undefined;
  const factionName = scenarioFaction
    ? localName(scenarioFaction.name)
    : faction
      ? faction.key
      : isZh
        ? '在野'
        : 'free';
  const status = STATUS[g.status]?.[isZh ? 0 : 1] ?? g.status;

  const bars: Array<[string, number]> = [
    [isZh ? '体' : 'HP', g.hp],
    [isZh ? '武' : 'War', generalWar(g)],
    [isZh ? '智' : 'Int', g.int],
    [isZh ? '德' : 'Virtue', g.virtue],
    [isZh ? '忠' : 'Loyalty', Math.round(g.loyalty)],
  ];
  const cells: Array<[string, string]> = [
    [isZh ? '等级' : 'Level', `Lv${lv}`],
    [isZh ? '经验' : 'Exp', need ? `${g.exp} / ${need}` : `${g.exp} MAX`],
    [isZh ? '兵力' : 'Troops', `${g.troops} / ${RULES.maxTroopsPerGeneral}`],
    [isZh ? '战术值' : 'Tactic', `${Math.floor((g.int + lv * 4) / 8)}`],
    [isZh ? '所属' : 'Faction', factionName],
    [isZh ? '状态' : 'Status', status],
    [isZh ? '武器' : 'Weapon', gearName(g.weaponId, true)],
    [isZh ? '防具' : 'Armor', gearName(g.armorId, false)],
    [isZh ? '名马' : 'Horse', treasureName(g.horseId, 'move')],
    [isZh ? '兵书' : 'Book', treasureName(g.bookId, 'tactics')],
    [isZh ? '擅长地形' : 'Terrain', (TERRAIN[g.terrain] ?? ['?', '?'])[isZh ? 0 : 1] ?? g.terrain],
    [isZh ? '首次登场' : 'Appears', `${g.appearYear}`],
  ];
  // 兵种配比随等级变化，详情面板里给玩家一个直观的「步 / 弓 / 骑」
  const mix = troopMix(lv);
  const mixText = `${isZh ? '步' : 'Inf'} ${mix.inf} · ${isZh ? '弓' : 'Arc'} ${mix.archer} · ${isZh ? '骑' : 'Cav'} ${mix.cav}`;

  return (
    <div class="modal-backdrop" onClick={closeGeneralDetail}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{localName(def.name)}</h2>
          <button class="x" onClick={closeGeneralDetail}>
            ×
          </button>
        </header>

        <div class="detail-top">
          <img class="portrait big" src={getPortraitUrl(def.key)} alt="" />
          <div class="detail-bars">
            {bars.map(([label, val]) => (
              <div class="row">
                <span class="lbl">{label}</span>
                <div class="bar wide-bar">
                  <div style={{ width: `${Math.min(100, val)}%` }} />
                </div>
                <span class="stat-value">{val}</span>
              </div>
            ))}
          </div>
        </div>

        <p class="muted mix-note">{mixText}</p>

        <div class="stat-grid detail-grid">
          {cells.map(([label, val]) => (
            <div class="stat">
              <span class="stat-label">{label}</span>
              <span class="stat-value">{val}</span>
            </div>
          ))}
        </div>

        {def.traits.length > 0 && (
          <div class="chips traits">
            {def.traits.map((t) => (
              <span class="chip" title={traitText(t, isZh)}>
                {t}
              </span>
            ))}
          </div>
        )}
        {def.traits.length > 0 && (
          <p class="muted trait-note">{def.traits.map((t) => traitText(t, isZh)).join(' · ')}</p>
        )}

        {g.wounded && (
          <p class="warn">
            {isZh ? '受伤中：可在有医院的城池疗伤。' : 'Wounded — heal at a city with a hospital.'}
          </p>
        )}
        <p class="muted">
          {isZh ? '点击武将列表中的其他人可切换。' : 'Click another officer to switch.'}
        </p>
      </div>
    </div>
  );
}
