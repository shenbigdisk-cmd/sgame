import { buildParty } from "./party";
import { World } from "../src/game/world";
import { canCast } from "../src/game/spellcasting";
import { computeAc } from "../src/game/character";
const party = buildParty();
for (const c of party) console.log(c.name.padEnd(14), c.cls.padEnd(7), "hp", c.hp+"/"+c.hpMax, "ac", computeAc(c).total, "thac0", c.thac0, "slots", c.slots.max.join(","), "mem", JSON.stringify(c.memorised));
const w = new World({ seed: 7, party: [...party], mapId: "marsh_road" });
w.paused = false;
w.orderMove(12, 9);
for (let i=0;i<30*40;i++){
  for (const p of w.aliveParty()) {
    if (p.action?.type === "attack") continue;
    const e = w.aliveEnemies().sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0];
    if (e) w.orderAttack(e.id);
  }
  for (const caster of [party[1], party[2]]) {
    if (caster.dead || caster.action?.type === "cast" || !w.aliveEnemies().length) continue;
    const mem = caster.memorised.flat().filter(Boolean);
    const spell = mem.find((id) => canCast(caster, id).ok);
    if (!spell) continue;
    const t = w.aliveEnemies().sort((a,b)=>Math.hypot(a.x-caster.x,a.y-caster.y)-Math.hypot(b.x-caster.x,b.y-caster.y))[0];
    if (spell.startsWith("cure")) {
      const hurt = w.aliveParty().sort((a,b)=>a.hp/a.hpMax-b.hp/b.hpMax)[0];
      if (hurt && hurt.hp < hurt.hpMax*0.7) w.orderCast(caster.id, spell, hurt.id);
    } else if (Math.hypot(t.x-caster.x,t.y-caster.y) < 12) w.orderCast(caster.id, spell, t.id);
  }
  w.update(1/30);
}
console.log("\n--- after 40s ---");
for (const c of w.allCreatures()) console.log(c.team.padEnd(7), c.name.padEnd(20), c.hp+"/"+c.hpMax, c.dead?"DEAD":"", "@"+c.x.toFixed(1)+","+c.y.toFixed(1));
console.log("\nlog:");
for (const l of w.logEntries.slice(-25)) console.log("  ["+l.kind+"]", l.text);
