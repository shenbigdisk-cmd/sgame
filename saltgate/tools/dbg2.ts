import { buildParty } from "./party";
import { World } from "../src/game/world";
import { canCast, consumeSpell } from "../src/game/spellcasting";
const party = buildParty();
const w = new World({ seed: 7, party: [...party], mapId: "inn" });
const mage = party[2];
console.log("mem", JSON.stringify(mage.memorised), "slots", mage.slots);
console.log("canCast", canCast(mage, "magicMissile"));
w.paused = false;
console.log("orderCast", w.orderCast(mage.id, "magicMissile", party[0].id));
console.log("action", JSON.stringify(mage.action));
for (let i=0;i<10;i++){ w.update(1/30); console.log(i, JSON.stringify(mage.action), JSON.stringify(mage.memorised[0]), JSON.stringify(mage.slots)); }
consumeSpell(mage,"magicMissile");
console.log("after consume", JSON.stringify(mage.memorised[0]), JSON.stringify(mage.slots));
console.log("canCast2", canCast(mage, "magicMissile"));
