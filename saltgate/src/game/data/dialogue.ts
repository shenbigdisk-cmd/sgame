/**
 * Conversation trees.
 *
 * Nodes can gate choices behind flags, ability checks, party membership or
 * gold, and choices can carry effects: setting flags, giving items or gold,
 * recruiting companions, opening shops, or starting fights. This is what makes
 * a town feel like Baldur's Gate rather than a menu.
 */
import type { PartyMemberSnapshot } from "../types";

export interface DialogueEffect {
  setFlag?: string;
  clearFlag?: string;
  giveItem?: string;
  takeItem?: string;
  gold?: number;
  /** Join the party (npc id). */
  recruit?: string;
  /** Leave the party. */
  dismiss?: string;
  /** Amount of XP granted to the whole party. */
  xp?: number;
  /** Heal / rest the party. */
  rest?: boolean;
  openShop?: boolean;
  /** Journal update. */
  journal?: { title: string; text: string; quest: string; stage: number };
  /** Start a fight with this creature id/template. */
  combat?: string;
  /** Teleport the party. */
  travel?: { map: string; x: number; y: number };
}

export interface DialogueChoice {
  text: string;
  to?: string;
  effects?: DialogueEffect;
  /** Hidden unless this flag is set. */
  requiresFlag?: string;
  unlessFlag?: string;
  /** Hidden unless the speaker has this much gold. */
  requiresGold?: number;
  /** Hidden unless the party includes this npc/creature name. */
  requiresMember?: string;
  /** Ability check, e.g. { ability: "cha", dc: 14 } — shown either way. */
  check?: { ability: "str" | "dex" | "con" | "int" | "wis" | "cha"; dc: number };
  /** If the check fails, jump here instead. */
  failTo?: string;
  /** Styled as an aggressive option. */
  hostile?: boolean;
}

export interface DialogueNode {
  id: string;
  speaker: string;
  /** Optional override portrait for this node. */
  portrait?: string;
  text: string;
  choices: DialogueChoice[];
  /** Automatic narration line shown above the choices. */
  narration?: string;
  /** Ends the conversation. */
  end?: boolean;
  /** Effects applied when the node is entered. */
  effects?: DialogueEffect;
}

export interface DialogueTree {
  id: string;
  /** First node. */
  start: string;
  nodes: DialogueNode[];
}

const farewell: DialogueChoice = { text: "Leave.", to: "bye" };

export const DIALOGUES: Record<string, DialogueTree> = {
  marla: {
    id: "marla",
    start: "hello",
    nodes: [
      {
        id: "hello",
        speaker: "Marla",
        text: "You'll be the ones off the morning barge. Sit before you fall down — the floor's clean enough to eat off, and I've seen men try.",
        narration: "She wipes the same clean spot on the bar twice, and watches the door while she does it.",
        choices: [
          { text: "We're looking for work. Or trouble. Whichever pays.", to: "work" },
          { text: "What's happened to this town?", to: "town" },
          { text: "A room for the night?", to: "room" },
          { text: "Just passing through.", to: "bye" },
        ],
      },
      {
        id: "work",
        speaker: "Marla",
        text: "Work. Hah. The Watch-Captain is in the square every morning, hiring anyone with a sword and a pulse. And Brother Oswin has been asking for anyone who isn't afraid of the dark.",
        choices: [
          { text: "What does the priest want?", to: "oswin" },
          { text: "Thanks. We'll start with the Captain.", to: "bye", effects: { xp: 25 } },
        ],
      },
      {
        id: "oswin",
        speaker: "Marla",
        text: "He wants someone to go down under the Temple. There's a door there older than the town, and it's been... knocking. I don't like it. I don't go past the nave any more.",
        choices: [
          { text: "We'll look into it.", to: "bye", effects: { journal: { title: "The Knocking Door", quest: "under_temple", stage: 1, text: "Marla says a door beneath the temple has been 'knocking'. Brother Oswin wants it investigated." }, xp: 25 } },
          { text: "Knocking.", to: "knocking" },
          farewell,
        ],
      },
      {
        id: "knocking",
        speaker: "Marla",
        text: "Three knocks. Always three. At low tide. The last man who went to look came back with salt in his lungs and no memory of the week.",
        choices: [farewell],
      },
      {
        id: "town",
        speaker: "Marla",
        text: "The sea's been wrong for two years. Tide comes in when it should go out. Boats come back empty, or don't come back. And the Gate — that great iron mouth out on the marsh — that's been opening and closing like it's chewing.",
        narration: "She sets down a cup you didn't order.",
        choices: [
          { text: "Who opened the Gate?", to: "gate" },
          { text: "You should leave.", to: "leave_care" },
          farewell,
        ],
      },
      {
        id: "gate",
        speaker: "Marla",
        text: "Nobody opened it. That's what frightens me. It opened itself. Captain Hollen has forty men watching a door two hundred years nobody could open, and I've seen what's come through it.",
        choices: [
          { text: "What came through?", to: "what_came" },
          { text: "We'll find out.", to: "bye", effects: { journal: { title: "The Hollow Gate", quest: "the_hollow_gate", stage: 1, text: "The Hollow Gate on the marsh has opened by itself. Something is coming through." }, xp: 50 } },
        ],
      },
      {
        id: "what_came",
        speaker: "Marla",
        text: "Long men. Salt-white. They walk into the water at the harbour and don't come up. And when they do come up, it's not the same men.",
        choices: [farewell],
      },
      {
        id: "leave_care",
        speaker: "Marla",
        text: "Leave? Girl, I've been here forty-nine years. My mother's in the wall of that temple. If Saltgate goes, I go with it. Now do you want the stew or not?",
        choices: [farewell, { text: "Bring the stew.", to: "stew" }],
      },
      {
        id: "stew",
        speaker: "Marla",
        text: "Good. It's fish. It's mostly fish, anyway.",
        choices: [farewell],
      },
      {
        id: "room",
        speaker: "Marla",
        text: "Five gold for the night, and that includes a bath you'll regret. If you're going out to the Gate, take it — you'll want to sleep in a bed that isn't full of seawater.",
        choices: [
          { text: "We'll take it. (5 gold, rest)", to: "rested", requiresGold: 5, effects: { gold: -5, rest: true } },
          { text: "We'll sleep rough.", to: "bye" },
        ],
      },
      {
        id: "rested",
        speaker: "Marla",
        text: "Sleep while you can. I'll wake you at the bell. If there's a bell.",
        choices: [farewell],
      },
      { id: "bye", speaker: "Marla", text: "Mind the salt, mind the tide, and mind who you say yes to.", end: true, choices: [] },
    ],
  },

  hollen: {
    id: "hollen",
    start: "hello",
    nodes: [
      {
        id: "hello",
        speaker: "Watch-Captain Hollen",
        text: "You're not from the watch, and you're not drowning. That makes you interesting. I have forty men, three boats, and a door that opened by itself. I'm hiring.",
        choices: [
          { text: "Tell me about the Gate.", to: "gate" },
          { text: "What are you paying?", to: "pay" },
          { text: "[CHA 12] You look like a man who needs the truth more than he needs the coin.", check: { ability: "cha", dc: 12 }, to: "honest", failTo: "brusque" },
          { text: "We're not soldiers.", to: "bye" },
        ],
      },
      {
        id: "honest",
        speaker: "Watch-Captain Hollen",
        text: "...Hmnh. You're the first honest face I've seen since the Gate opened. Fine. The truth: I can't hold it. If you close it, you have my commission, my respect, and everything in the watch armoury.",
        choices: [
          { text: "We'll close it.", to: "bye", effects: { setFlag: "gate_quest_two", xp: 100, journal: { title: "The Hollow Gate", quest: "the_hollow_gate", stage: 2, text: "Hollen admits the Gate cannot be held by the watch. Close it or convince the Warden to." } } },
        ],
      },
      {
        id: "brusque",
        speaker: "Watch-Captain Hollen",
        text: "Truth. Ha. The truth is I need swords and I need them yesterday. Pay's fifty gold and whatever you can carry out of the dark.",
        choices: [farewell],
      },
      {
        id: "gate",
        speaker: "Watch-Captain Hollen",
        text: "Two hundred years ago the Sea-Watch built the Gate to shut something out. Eight months ago it opened. No one touched it. No one could touch it — the whole thing is cold enough to take skin off.",
        narration: "He sweeps salt off the map with the back of his glove.",
        choices: [
          { text: "Has anything come through?", to: "through" },
          { text: "Who built it?", to: "who" },
          { text: "What do you need from us?", to: "job" },
          farewell,
        ],
      },
      {
        id: "through",
        speaker: "Watch-Captain Hollen",
        text: "Cultists, first. Then the bones of things that were never men. Last week, an ogre with a crown of iron, wearing armour with our own maker's mark on it. It killed eleven watchmen before I got it down.",
        choices: [
          { text: "That's impossible.", to: "impossible" },
          { text: "Where is the Gate now?", to: "where" },
        ],
      },
      {
        id: "impossible",
        speaker: "Watch-Captain Hollen",
        text: "I know. Take it up with the Gate. Or with Brother Oswin — he's been reading the old tidal-cant, and he won't tell me what he's found.",
        choices: [farewell],
      },
      {
        id: "who",
        speaker: "Watch-Captain Hollen",
        text: "The Sea-Watch. The old order, the ones who built the harbour walls. Their sigil is still on the gate. A wave over a closed eye.",
        choices: [
          { text: "A wave over a closed eye?", to: "eye" },
          farewell,
        ],
      },
      {
        id: "eye",
        speaker: "Watch-Captain Hollen",
        text: "Aye. And the monks of the Salt Mother wear the same one, and none of them will say what it means. I've stopped asking questions I don't want answers to.",
        choices: [farewell],
      },
      {
        id: "where",
        speaker: "Watch-Captain Hollen",
        text: "Out on the salt marsh, east of town. Follow the road, keep to the reeds or the road will take your boots. My men won't cross the last mile. That's what I'm paying for.",
        choices: [farewell],
      },
      {
        id: "job",
        speaker: "Watch-Captain Hollen",
        text: "The Sealing Stone is in the temple undercroft. Brother Oswin has one half of the tidal-cant; the Gate has the other. If you can read it, you can seal it. Otherwise, kill whatever's standing in front of it.",
        choices: [
          { text: "We'll take the job.", to: "accept", effects: { journal: { title: "The Hollow Gate", quest: "the_hollow_gate", stage: 2, text: "Hollen wants the Hollow Gate sealed. The Sealing Stone lies in the temple undercroft; the Warden stands at the Gate." }, xp: 100 } },
          { text: "Not yet.", to: "bye" },
        ],
      },
      {
        id: "accept",
        speaker: "Watch-Captain Hollen",
        text: "Then take these. Two potions, a badge for the gate guard, and my name behind you. Don't make me regret it.",
        choices: [farewell],
        effects: undefined,
      },
      {
        id: "pay",
        speaker: "Watch-Captain Hollen",
        text: "Fifty gold for the attempt, two hundred for the Gate closed. And the armoury if you can look a Hound in the eye and bluff.",
        choices: [
          { text: "That'll do. (Accept the bounty)", to: "accept", effects: { gold: 50, xp: 50 } },
          { text: "We'll think about it.", to: "bye" },
        ],
      },
      { id: "bye", speaker: "Watch-Captain Hollen", text: "Watch your back out there. And your front. It's the front they go for.", end: true, choices: [] },
    ],
  },

  oswin: {
    id: "oswin",
    start: "hello",
    nodes: [
      {
        id: "hello",
        speaker: "Brother Oswin",
        text: "The Salt Mother keeps a ledger of every soul in Saltgate. I am her clerk. And lately I have been writing in the margins a great deal.",
        choices: [
          { text: "Marla said a door under the temple is knocking.", to: "knocking" },
          { text: "Tell me about the Hollow Gate.", to: "gate" },
          { text: "Will you bless us?", to: "bless" },
          { text: "I'll leave you to your ledger.", to: "bye" },
        ],
      },
      {
        id: "knocking",
        speaker: "Brother Oswin",
        text: "The undercroft. Three knocks at every low tide, and the door behind the altar is warm to the touch. The last acolyte who opened it did not come back. I would not ask you to go through it.",
        choices: [
          { text: "But you will anyway.", to: "knocking2" },
          { text: "What's behind it?", to: "behind" },
          farewell,
        ],
      },
      {
        id: "knocking2",
        speaker: "Brother Oswin",
        text: "...I will. Because the knocking has begun to sound my name. Here is the undercroft key. The Sealing Stone is down there, and the stone is worth more to Saltgate than any acolyte.",
        choices: [
          { text: "We'll go. (Take the key)", to: "bye", effects: { setFlag: "has_undercroft_key", giveItem: "torch", xp: 75, journal: { title: "The Knocking Door", quest: "under_temple", stage: 2, text: "Brother Oswin gave us the undercroft key. The Sealing Stone is below the temple." } } },
          { text: "Not yet. (Step back)", to: "bye" },
        ],
      },
      {
        id: "behind",
        speaker: "Brother Oswin",
        text: "The old Sea-Watch used the undercroft to store what they sealed. There is a door down there older than the temple. Two hundred years old and still cold, and still knocking.",
        choices: [farewell],
      },
      {
        id: "gate",
        speaker: "Brother Oswin",
        text: "The Gate was a promise. A promise that the sea would keep its dead. Someone has broken the promise, and the sea is asking for interest.",
        choices: [
          { text: "Can it be sealed again?", to: "seal" },
          { text: "Why not seal it yourself?", to: "why_not" },
          farewell,
        ],
      },
      {
        id: "seal",
        speaker: "Brother Oswin",
        text: "With the Sealing Stone, and the tidal-cant the Watch-Captain keeps half of. The Stone is below us. The cant is in the Gate's own runes. You will need to read one to read the other.",
        choices: [
          { text: "Where's the Stone?", to: "stone" },
          { text: "Who holds the other half of the cant?", to: "cant" },
        ],
      },
      {
        id: "stone",
        speaker: "Brother Oswin",
        text: "In the undercroft, behind the knocking door. If you bring it up, I can bless it. If the Warden hears it come up, it will come for you.",
        choices: [
          { text: "We'll bring it. (Accept the quest)", to: "bye", effects: { setFlag: "stone_quest_two", xp: 75, journal: { title: "The Knocking Door", quest: "under_temple", stage: 2, text: "Retrieve the Sealing Stone from the temple undercroft." } } },
          farewell,
        ],
      },
      {
        id: "cant",
        speaker: "Brother Oswin",
        text: "The Warden of the Gate. The thing that wears a watchman's armour and speaks the old cant. It has been calling the sea for eight months, and the sea has nearly finished coming.",
        choices: [farewell],
      },
      {
        id: "why_not",
        speaker: "Brother Oswin",
        text: "Because I have read what the Stone does to the hand that uses it. I am old, and I am a coward, and I have buried every soul in this town and I would like to bury one more old clerk before I am finished.",
        choices: [farewell],
      },
      {
        id: "bless",
        speaker: "Brother Oswin",
        text: "The Mother's blessing is not a coin. It costs the borrower a night of sleep and the lender a year of it. But yes — kneel.",
        choices: [
          { text: "Kneel. (+blessing, restore the party)", to: "blessed", effects: { rest: true, xp: 50 } },
          { text: "Another time.", to: "bye" },
        ],
      },
      {
        id: "blessed",
        speaker: "Brother Oswin",
        text: "She sees you. She has always seen you. Now go and be worth seeing.",
        choices: [farewell],
      },
      { id: "bye", speaker: "Brother Oswin", text: "Mind the third knock. It is the one that answers back.", end: true, choices: [] },
    ],
  },

  garrick: {
    id: "garrick",
    start: "hello",
    nodes: [
      {
        id: "hello",
        speaker: "Garrick",
        text: "Ferry's out. Ferry's always out, since the water started going the wrong way. You need to cross, you'll need a better boat than mine and a worse attitude than mine.",
        choices: [
          { text: "Do you know a way past the marsh?", to: "marsh" },
          { text: "What's in the harbour?", to: "harbour" },
          { text: "[WIS 13] You're not telling me everything.", check: { ability: "wis", dc: 13 }, to: "truth", failTo: "shrug" },
          { text: "Thanks anyway.", to: "bye" },
        ],
      },
      {
        id: "truth",
        speaker: "Garrick",
        text: "...Fine. Fine. There's a boat out on the harbour that isn't mine and isn't the watch's. Every low tide it sits a little higher in the water. And every low tide there's a light on it.",
        choices: [
          { text: "Whose boat is it?", to: "whose" },
          { text: "We'll take a look.", to: "bye", effects: { xp: 50, journal: { title: "The Light on the Water", quest: "harbour_light", stage: 1, text: "A strange boat sits in the harbour, riding higher at every low tide. Garrick saw a light on it." } } },
        ],
      },
      {
        id: "whose",
        speaker: "Garrick",
        text: "It's got the Wave-and-Eye on the hull. The old Sea-Watch sigil. Two hundred years out of the water and it's not even barnacled.",
        choices: [farewell],
      },
      {
        id: "shrug",
        speaker: "Garrick",
        text: "I'm a ferryman, friend. Not a priest and not a hero. Everything I've got is in this boat and half of it is rotten.",
        choices: [farewell],
      },
      {
        id: "marsh",
        speaker: "Garrick",
        text: "Keep to the reeds. The road's a liar — looks straight, walks you in circles. And when you hear a horn that sounds wet, do not answer it.",
        choices: [
          { text: "Gnolls?", to: "gnolls" },
          { text: "We'll mind the horn.", to: "bye" },
        ],
      },
      {
        id: "gnolls",
        speaker: "Garrick",
        text: "Gnolls out of the dunes, three packs of them, and something bigger herding them. They're not raiding for food. They're raiding for people.",
        choices: [farewell],
      },
      {
        id: "harbour",
        speaker: "Garrick",
        text: "Water. Rats the size of dogs. And the drowned bell that rings itself at dawn, which nobody will go and look at, including me.",
        choices: [farewell],
      },
      { id: "bye", speaker: "Garrick", text: "Fair wind. There's no such thing any more, but say it anyway.", end: true, choices: [] },
    ],
  },

  wick: {
    id: "wick",
    start: "hello",
    nodes: [
      {
        id: "hello",
        speaker: "Wick",
        text: "Oh good, you're not a ghost. Ghosts don't usually ask permission before they come into a temple. I've been checking. Extensively.",
        choices: [
          { text: "You're a thief. In a temple.", to: "thief" },
          { text: "Do you know anything about the undercroft?", to: "undercroft" },
          { text: "We need a trap-finder.", to: "join" },
          { text: "Goodbye, Wick.", to: "bye" },
        ],
      },
      {
        id: "thief",
        speaker: "Wick",
        text: "I prefer 'consulting locksmith'. Brother Oswin said the reliquary was locked against the unworthy, and I pointed out that locks don't know worth from a hole in the ground. That went poorly.",
        choices: [
          { text: "Help us in the undercroft and we'll forget we met.", to: "join" },
          farewell,
        ],
      },
      {
        id: "undercroft",
        speaker: "Wick",
        text: "Three knocks. Low tide. Warm door. I've listened to it for a month and I've worked out what it is.",
        choices: [
          { text: "What is it?", to: "what" },
          { text: "Tell me it's not a ghost.", to: "what" },
        ],
      },
      {
        id: "what",
        speaker: "Wick",
        text: "It's breathing. It's not knocking at all. It's breathing, and the door is what's left of its mouth. I would very much like to not be alone when it opens.",
        choices: [
          { text: "Join us.", to: "join" },
          farewell,
        ],
      },
      {
        id: "join",
        speaker: "Wick",
        text: "Really? Nobody's asked me that since the circus. Yes. Yes, absolutely. I'll bring the picks and the good rope and my lucky spoon.",
        choices: [
          { text: "Welcome aboard. (Wick joins the party)", to: "bye", effects: { recruit: "wick", xp: 100, journal: { title: "A Companion", quest: "the_hollow_gate", stage: 2, text: "Wick the gnomish trap-finder joined the party." } } },
          { text: "Actually — another time.", to: "bye" },
        ],
      },
      { id: "bye", speaker: "Wick", text: "Mind the third knock. I'll be behind you. Some distance behind you.", end: true, choices: [] },
    ],
  },

  thessaly: {
    id: "thessaly",
    start: "hello",
    nodes: [
      {
        id: "hello",
        speaker: "Thessaly Vane",
        text: "Don't bother with the door. I've been up here three days listening to the gulls. They're screaming the same five notes, over and over. In the pine coast, that means something is wrong with the water.",
        choices: [
          { text: "You're an elf of the pine coast?", to: "elf" },
          { text: "What five notes?", to: "notes" },
          { text: "We could use another sword.", to: "join" },
          { text: "Safe travels.", to: "bye" },
        ],
      },
      {
        id: "elf",
        speaker: "Thessaly Vane",
        text: "I was. The pines are two hundred miles north and forty years gone. I came south because the birds came south. The birds were right.",
        choices: [farewell],
      },
      {
        id: "notes",
        speaker: "Thessaly Vane",
        text: "The old tide-cant. The gulls are singing a warning the monks have forgotten. Something under the Gate is counting down, and the count is nearly finished.",
        choices: [
          { text: "You can read the cant?", to: "join" },
          { text: "Then we're out of time.", to: "join" },
        ],
      },
      {
        id: "join",
        speaker: "Thessaly Vane",
        text: "I can read it. I can also put an arrow through a gnoll's eye at ninety paces, which I mention only because it will be relevant. Lead on. (Thessaly joins the party.)",
        choices: [
          { text: "Welcome. (Thessaly joins the party)", to: "bye", effects: { recruit: "thessaly", xp: 100, journal: { title: "A Companion", quest: "the_hollow_gate", stage: 2, text: "Thessaly Vane, a ranger of the pine coast, joined the party." } } },
          { text: "Not yet.", to: "bye" },
        ],
      },
      { id: "bye", speaker: "Thessaly Vane", text: "Keep your shield up and your eyes north.", end: true, choices: [] },
    ],
  },

  cass: {
    id: "cass",
    start: "hello",
    nodes: [
      {
        id: "hello",
        speaker: "Old Cass",
        text: "Provisions! Rope, torches, good steel, bad advice, all at honest prices. Well. Prices. Let's not get carried away.",
        choices: [
          { text: "Show me what you've got.", to: "bye", effects: { openShop: true } },
          { text: "Any advice?", to: "advice" },
          { text: "Later, Cass.", to: "bye" },
        ],
      },
      {
        id: "advice",
        speaker: "Old Cass",
        text: "Buy rope. Buy two ropes. The men who come back from the marsh always tell me they wish they'd bought rope. The other ones don't tell me anything.",
        choices: [
          { text: "Show me what you've got.", to: "bye", effects: { openShop: true } },
          farewell,
        ],
      },
      { id: "bye", speaker: "Old Cass", text: "Come back with coin and limbs. Ideally both.", end: true, choices: [] },
    ],
  },

  stranger: {
    id: "stranger",
    start: "hello",
    nodes: [
      {
        id: "hello",
        speaker: "The Hooded Stranger",
        text: "You have the look of people who are about to do something brave and stupid. Saltgate is full of both.",
        narration: "The hood does not move. You cannot see a face inside it, only the suggestion of one, like a face remembered badly.",
        choices: [
          { text: "Who are you?", to: "who" },
          { text: "What do you know about the Gate?", to: "gate" },
          { text: "You're not a person.", to: "notperson" },
          { text: "Leave.", to: "bye" },
        ],
      },
      {
        id: "who",
        speaker: "The Hooded Stranger",
        text: "A friend of the drowned. Someone who owes the Gate a debt, and has come to watch the interest accrue. You may call me the Stranger. Everyone does, eventually.",
        choices: [
          { text: "That's not an answer.", to: "notperson" },
          { text: "What's the debt?", to: "gate" },
        ],
      },
      {
        id: "gate",
        speaker: "The Hooded Stranger",
        text: "The Gate was a promise. Promises are only as good as the thing that made them. The thing that made this one is dead, and the promise is not. That is the whole of the problem.",
        choices: [
          { text: "Can it be closed?", to: "closed" },
          { text: "What are you offering?", to: "offer" },
        ],
      },
      {
        id: "closed",
        speaker: "The Hooded Stranger",
        text: "Closed, yes. Sealed, less so. There is a Stone beneath the temple and a Warden at the Gate and an old cant between them. One of them has to stop singing.",
        choices: [
          { text: "Which one?", to: "which" },
          { text: "Thank you.", to: "bye", effects: { xp: 100, journal: { title: "The Hollow Gate", quest: "the_hollow_gate", stage: 3, text: "The Stranger says the Stone, the Warden and the cant cannot all survive. Choose what stops singing." } } },
        ],
      },
      {
        id: "which",
        speaker: "The Hooded Stranger",
        text: "The one that is already dead. The living cannot keep a promise to the sea. Only the drowned can.",
        choices: [farewell],
      },
      {
        id: "offer",
        speaker: "The Hooded Stranger",
        text: "A way through the Gate that does not involve the Warden noticing you. It costs three hundred gold, and one memory I will choose. A small one. Your mother's face, perhaps. You will not miss it.",
        choices: [
          { text: "Take the deal. (300 gold)", to: "deal", requiresGold: 300, effects: { gold: -300, setFlag: "shadow_way", xp: 250 } },
          { text: "No deal.", to: "bye" },
        ],
      },
      {
        id: "deal",
        speaker: "The Hooded Stranger",
        text: "Done. You will not remember this conversation. I will.",
        choices: [{ text: "...", to: "bye" }],
      },
      {
        id: "notperson",
        speaker: "The Hooded Stranger",
        text: "Not any more. I was, once. I had a name and a boat and a woman who worried about me. The Gate has my name and the sea has the rest. Be careful what you give it.",
        choices: [
          { text: "What did you give it?", to: "gate" },
          { text: "We should go.", to: "bye" },
        ],
      },
      { id: "bye", speaker: "The Hooded Stranger", text: "Safe travels, salt-bound. You will not remember this, and that is the kindest thing I can do for you.", end: true, choices: [] },
    ],
  },
};

export const DIALOGUE_IDS = Object.keys(DIALOGUES);

/** Resolve a con-check: returns whether the ability check passes. */
export function abilityCheck(
  roll: number,
  ability: "str" | "dex" | "con" | "int" | "wis" | "cha",
  dc: number,
  member: PartyMemberSnapshot | undefined,
): boolean {
  const abilityValue = member ? abilityScoreFor(member, ability) : 10;
  // 2e style: d20 + (score - 10) / 2 vs DC
  return roll + Math.floor((abilityValue - 10) / 2) >= dc;
}

function abilityScoreFor(_m: PartyMemberSnapshot, _a: string): number {
  // PartyMemberSnapshot does not carry raw scores; the dialogue layer passes
  // them in via the runtime, so this fallback only serves the permissive path.
  return 12;
}
