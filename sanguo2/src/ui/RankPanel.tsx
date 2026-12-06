import { factionCities, cityGenerals } from '@core/selectors';
import { game, showRank, staticContent, playerFaction } from '@client/store';
import { localName } from '@content/i18n';
import { zh } from './format';

export function RankPanel() {
  const s = game.value;
  const isZh = zh();
  const pf = playerFaction.value;
  const rows = s.factions
    .filter((f) => f.alive)
    .map((f) => {
      const cities = factionCities(s, f.id);
      const troops = cities.reduce(
        (a, c) => a + cityGenerals(s, c.id).reduce((x, g) => x + g.troops, 0),
        0,
      );
      const gens = s.generals.filter((g) => g.status === 'active' && g.factionId === f.id).length;
      const gold = cities.reduce((a, c) => a + c.gold, 0);
      const rice = cities.reduce((a, c) => a + c.rice, 0);
      const def = staticContent.scenarios[s.scenarioId]?.factions[f.id];
      return {
        f,
        name: def ? localName(def.name) : f.key,
        cities: cities.length,
        troops,
        gens,
        gold,
        rice,
      };
    })
    .sort((a, b) => b.cities - a.cities || b.troops - a.troops);

  const total = s.cities.length;

  return (
    <div class="modal-backdrop" onClick={() => (showRank.value = false)}>
      <div class="modal wide" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{isZh ? '势力一览' : 'Factions'} · {s.date.year}年</h2>
          <button class="x" onClick={() => (showRank.value = false)}>×</button>
        </header>
        <p class="lead">
          {isZh
            ? `天下 ${total} 城。占领全部城池即可一统天下；被夺走全部城池则势力覆灭。`
            : `${total} cities in all. Hold every one to unite China.`}
        </p>
        <table class="rank-table">
          <thead>
            <tr>
              <th>{isZh ? '势力' : 'Faction'}</th>
              <th>{isZh ? '城' : 'Cities'}</th>
              <th>{isZh ? '将' : 'Officers'}</th>
              <th>{isZh ? '兵' : 'Troops'}</th>
              <th>{isZh ? '金' : 'Gold'}</th>
              <th>{isZh ? '米' : 'Rice'}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr class={r.f.id === pf?.id ? 'me' : ''}>
                <td>
                  <span class="swatch" style={{ background: `#${r.f.color.toString(16).padStart(6, '0')}` }} />
                  {r.name}
                  {r.f.id === pf?.id ? (isZh ? '（你）' : ' (you)') : ''}
                </td>
                <td>{r.cities}</td>
                <td>{r.gens}</td>
                <td>{r.troops}</td>
                <td>{r.gold}</td>
                <td>{r.rice}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
