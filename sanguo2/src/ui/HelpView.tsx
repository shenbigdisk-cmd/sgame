import { showHelp } from '@client/store';
import { zh } from './format';

export function HelpView() {
  const isZh = zh();
  return (
    <div class="modal-backdrop" onClick={() => (showHelp.value = false)}>
      <div class="modal wide" onClick={(e) => e.stopPropagation()}>
        <header>
          <h2>{isZh ? '霸王的大陆 · 复刻' : 'Haou no Tairiku · Remake'}</h2>
          <button class="x" onClick={() => (showHelp.value = false)}>
            ×
          </button>
        </header>
        <p class="lead">
          {isZh
            ? '189年，汉室倾颓，群雄并起。每月拥有有限的“命令书”，用它经营城池、招揽人才、调兵遣将，最终一统天下。'
            : 'In 189 AD the Han collapses. Each month you get a limited number of command books. Build cities, recruit officers and conquer all of China.'}
        </p>
        <div class="help-grid">
          <section>
            <h3>{isZh ? '命令书' : 'Command books'}</h3>
            <p>
              {isZh
                ? '城池越多，命令书越多（3～13本）。每执行一条指令消耗一本；任命太守不消耗。'
                : 'More cities give more books (3–13). Each order costs one; appointing a governor is free.'}
            </p>
          </section>
          <section>
            <h3>{isZh ? '内政' : 'Governance'}</h3>
            <p>
              {isZh
                ? '开发土地（十月收米多）、产业（四月收金多）、人口（放大收益）。统治度低于50会民变，防灾91以上可挡灾害。'
                : 'Develop land (rice in Oct), industry (gold in Apr) and population. Order under 50 invites revolt.'}
            </p>
          </section>
          <section>
            <h3>{isZh ? '武将' : 'Officers'}</h3>
            <p>
              {isZh
                ? '武将自带兵力（上限1000），属性为体/武/智/德/忠。智力高开发与计策强，德行高招人易。'
                : 'Officers carry their own troops (max 1000). INT aids schemes, VIRTUE aids recruitment.'}
            </p>
          </section>
          <section>
            <h3>{isZh ? '战斗' : 'Battle'}</h3>
            <p>
              {isZh
                ? '出征后进入战场：移动、攻击、阵法（长蛇/鹤翼/锋矢/铁锹）、战术（咒缚/挑战/爆炎）与计策。主将败则全军败，30日不下则退兵。'
                : 'Move, attack, pick a formation, use tactics and schemes. If your commander falls, the army breaks.'}
            </p>
          </section>
          <section>
            <h3>{isZh ? '设施' : 'Facilities'}</h3>
            <p>
              {isZh
                ? '商店（买米卖宝）、学校（读书加智）、医院（疗伤）、武库（买兵器，可升到 3 级）。初始部分城池已有，其余可用【建造设施】开工（需统治度 ≥40、耗金耗书）。赏赐宝物可一次大幅提忠。'
                : 'Shop, school, hospital and armory. Build missing ones with the facility order (order ≥40, gold + a book).'}
            </p>
          </section>
          <section>
            <h3>{isZh ? '计策' : 'Schemes'}</h3>
            <p>
              {isZh
                ? '原版 16 条计策全部可用：火计/陷阱/虚兵/要击/乱水/火箭/连弩/连环/落石/水攻/十面埋伏/伪击转杀/共杀/笼络/劫火/奇门遁甲。解锁看地形与智力（智 90 可用奇门遁甲）。'
                : 'All 16 classic schemes are in: terrain and INT gate them, INT 90 unlocks Qimen Dunjia.'}
            </p>
          </section>
          <section>
            <h3>{isZh ? '单挑处置' : 'Duel result'}</h3>
            <p>
              {isZh
                ? '劝降成功则敌将归顺；撤退保命但判负。胜负后按武艺差与忠诚裁决：生擒成俘（战后可招降）、阵前斩将、负伤脱身。君主战死由同势力德行最高者继位。'
                : 'Wooed officers join you; retreating loses the duel but survives. The winner may capture, kill or let the loser go. If a ruler falls, the most virtuous officer succeeds him.'}
            </p>
          </section>
          <section>
            <h3>{isZh ? '键盘操作' : 'Hotkeys'}</h3>
            <p>
              {isZh
                ? '战场内：方向键移动、A 攻击最近敌军、W 待机、E 结束本日、R 撤退。点敌军格子可指定目标，强弩生效时可隔一格射击。'
                : 'In battle: arrows move, A attacks nearest, W waits, E ends the day, R retreats. Click a foe to target it.'}
            </p>
          </section>
          <section>
            <h3>{isZh ? '包围与士气' : 'Encirclement'}</h3>
            <p>
              {isZh
                ? '贴身包围敌军的友军越多伤害越高（至多 +16%）。敌军残兵会退向友军，孤城守军士气低落。粮尽则每日损兵。'
                : 'Each friendly unit adjacent to the target adds damage (up to +16%). Wounded units retreat toward allies; isolated garrisons lose heart.'}
            </p>
          </section>
          <section>
            <h3>{isZh ? '单挑' : 'Duel'}</h3>
            <p>
              {isZh
                ? '牵制必中伤害小，攻击均衡，舍身一击风险大收益高；剑克刀、刀克矛、矛克剑。'
                : 'Probe always hits lightly; attack is balanced; reckless hits hard but misses badly. Sword > Blade > Spear > Sword.'}
            </p>
          </section>
          <section>
            <h3>{isZh ? '搜索与人才' : 'Search'}</h3>
            <p>
              {isZh
                ? '在城中【搜索】可发现金、米、宝与在野武将（如赵云在幽州、诸葛亮在荆州）。德行越高成功率越高。'
                : 'Search a city to find gold, rice, treasure and unaffiliated officers. High VIRTUE helps.'}
            </p>
          </section>
        </div>
        <footer class="modal-foot">
          <span class="muted">{isZh ? '点击任意处关闭' : 'Click outside to close'}</span>
          <button class="btn primary" onClick={() => (showHelp.value = false)}>
            {isZh ? '开始' : 'Start'}
          </button>
        </footer>
      </div>
    </div>
  );
}
