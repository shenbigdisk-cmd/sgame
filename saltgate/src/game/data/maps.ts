/**
 * The Saltgate campaign map set.
 *
 * Maps are written as ASCII art so they are readable and editable by hand.
 * Legend (see LEGEND below):
 *   #  dungeon wall          .  flagstone floor       ,  rubble
 *   ~  water                 T  tree                 =  bridge
 *   g  grass                 s  sand                 w  wood planks
 *   c  carpet                +  door (auto)           D  locked door
 *   B  secret door           m  marble               ^  stairs up   v  stairs down
 *   o  rock                  :  moss                 *  pit
 *   =  low wall (cover)      _  shallow water (slow)  x  bramble (slow, blocks sight)
 *   -  packed dirt           F  flagstone (broken pavement)
 */
import type { EnemyAiProfile } from "../types";

export interface AsciiLegend {
  [char: string]: number;
}

export const LEGEND: AsciiLegend = {
  "#": 7, // wall
  "%": 8, // wall alt
  ".": 0, // floor
  ",": 11, // rubble
  "~": 5, // water
  T: 10,
  g: 3,
  s: 4,
  w: 2,
  m: 17,
  ":": 16,
  o: 9,
  c: 15,
  "*": 18,
  // tactical terrain
  "=": 19, // low wall: blocks movement, not sight (+cover)
  "_": 20, // shallow marsh water: passable, slow
  "x": 21, // bramble: passable, slow, blocks sight, hurts
  "-": 22, // packed dirt road: the open, fast lane
  F: 23, // cracked flagstone: broken pavement, open ground
};

export interface SpawnDef {
  /** Monster or npc id. */
  id: string;
  x: number;
  y: number;
  name?: string;
  elite?: boolean;
  team?: "enemy" | "neutral";
  /** Only spawn once this flag is set. */
  ifFlag?: string;
  /** Set this flag when spawned. */
  setFlag?: string;
  /** Only spawn when the flag is NOT set. */
  unlessFlag?: string;
  /** Facing. */
  facing?: number;
  /** Patrol route for neutral NPCs. */
  wander?: boolean;
  /** Dialogue override. */
  dialogue?: string;
}

export interface ObjectDef {
  id: string;
  kind: "door" | "chest" | "container" | "lever" | "trap" | "stairs" | "decor";
  x: number;
  y: number;
  name: string;
  locked?: number;
  trap?: { damage: string; save: "breath" | "spell" | "paralyzation" | "rod" | "petrification"; disarmed?: boolean };
  contents?: string[];
  gold?: number;
  to?: { map: string; x: number; y: number };
  variant?: string;
  /** Horizontal span of the object (doors in walls). */
  w?: number;
  h?: number;
  /** Requires a flag before it works. */
  needsFlag?: string;
  setsFlag?: string;
}

export interface TriggerDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  /** Only fires when every condition matches. */
  ifFlags?: string[];
  unlessFlags?: string[];
  /** Journal entry added when fired. */
  journal?: { title: string; text: string; quest: string; stage: number };
  /** Dialogue to open. */
  dialogue?: string;
  /** Text to log. */
  text?: string;
  /** Spawn these when fired. */
  spawn?: SpawnDef[];
  /** One-shot by default. */
  once?: boolean;
  /** Sets a flag when fired. */
  setFlag?: string;
  /** Party must have this member for the trigger. */
  requiresMember?: string;
  /** Play a vignette. */
  chapter?: { title: string; subtitle: string };
}

export interface MapDef {
  id: string;
  name: string;
  /** Whether the area is outdoors (affects lighting / sky). */
  outdoor: boolean;
  /** Map rows; x goes right, y goes down. */
  rows: string[];
  /** Ambient light colour (hex) for twilight / torchlit rooms. */
  ambient: string;
  sun?: { color: string; intensity: number; angle: number };
  fog?: { color: string; near: number; far: number };
  spawns: SpawnDef[];
  objects: ObjectDef[];
  triggers: TriggerDef[];
  /** Default entry point. */
  entry: { x: number; y: number };
  /** Music track id. */
  music: string;
  /** Where the map sits on the world map. */
  worldPos: { x: number; y: number };
  /** Neighbours for the travel screen. */
  exits?: Array<{ to: string; x: number; y: number; label: string }>;
}

/* -------------------------------------------------------------------------- */
/*                          1. THE DROWNED LAMP INN                           */
/* -------------------------------------------------------------------------- */
const innRows = [
  "############################",
  "#....w....c.......#....m...#",
  "#....w....c.......#....m...#",
  "#....w....c.......#....m...#",
  "#....w....c.......D....m...#",
  "#....w....c.......#....m...#",
  "#....w...........,#....m...#",
  "#....w............#....m...#",
  "#....w............#....m...#",
  "#....w.....,,,....#....m...#",
  "#....w............#....m...#",
  "#....w............#....m...#",
  "#....w............#....m...#",
  "#....w............#....m...#",
  "#....w............#....m...#",
  "#....w............#....m...#",
  "#####+######################",
  "#..........................#",
  "#..........................#",
  "#..........................#",
  "############################",
];

const inn: MapDef = {
  id: "inn",
  name: "The Drowned Lamp",
  outdoor: false,
  rows: innRows,
  ambient: "#3a2e26",
  fog: { color: "#120d0a", near: 10, far: 34 },
  music: "tavern",
  worldPos: { x: 0.5, y: 0.3 },
  entry: { x: 5, y: 18 },
  spawns: [
    { id: "marla", x: 8, y: 8, team: "neutral" },
    { id: "merchant", x: 15, y: 10, team: "neutral" },
    { id: "brother_oswin", x: 22, y: 5, team: "neutral" },
    { id: "patron_drunk", x: 12, y: 18, team: "neutral", name: "Drunken Patron" },
    { id: "patron_hooded", x: 18, y: 18, team: "neutral", name: "Hooded Stranger" },
  ],
  objects: [
    { id: "inn_door", kind: "door", x: 5, y: 16, name: "Street Door", to: { map: "saltgate_square", x: 14, y: 3 }, variant: "wood" },
    { id: "inn_chest", kind: "chest", x: 2, y: 2, name: "Strongbox", locked: 12, contents: ["gold:2d10"], variant: "chest" },
    { id: "inn_barrel1", kind: "decor", x: 22, y: 4, name: "Ale Barrel", variant: "barrel" },
    { id: "inn_barrel2", kind: "decor", x: 22, y: 7, name: "Ale Barrel", variant: "barrel" },
    { id: "inn_stairs", kind: "stairs", x: 18, y: 4, name: "Upstairs", to: { map: "inn_upstairs", x: 4, y: 14 } },
    { id: "inn_hearth", kind: "decor", x: 10, y: 1, name: "Hearth", variant: "hearth" },
    { id: "inn_table1", kind: "decor", x: 13, y: 11, name: "Table", variant: "table" },
    { id: "inn_table2", kind: "decor", x: 17, y: 12, name: "Table", variant: "table" },
  ],
  triggers: [
    {
      id: "inn_open",
      x: 5,
      y: 18,
      radius: 3,
      unlessFlags: ["visited_inn"],
      setFlag: "visited_inn",
      text: "Warm lamplight, wet wool, and the smell of fish stew. The Drowned Lamp is busy for a drowning town.",
    },
    {
      id: "inn_stranger",
      x: 18,
      y: 15,
      radius: 2.2,
      unlessFlags: ["met_stranger"],
      setFlag: "met_stranger",
      dialogue: "stranger",
    },
  ],
};

/* -------------------------------------------------------------------------- */
/*                       1b. THE DROWNED LAMP, UPSTAIRS                        */
/* -------------------------------------------------------------------------- */
const innUpRows = [
  "##################",
  "#....###....##...#",
  "#....###....##...#",
  "#....###....##...#",
  "#................#",
  "#................#",
  "#....###....##...#",
  "#....###....##...#",
  "#................#",
  "#................#",
  "#....###....##...#",
  "#.....##....##...#",
  "#####.############",
  "#................#",
  "#................#",
  "##################",
];

const innUpstairs: MapDef = {
  id: "inn_upstairs",
  name: "The Drowned Lamp — Upstairs",
  outdoor: false,
  rows: innUpRows,
  ambient: "#33281f",
  music: "tavern",
  worldPos: { x: 0.5, y: 0.3 },
  entry: { x: 4, y: 14 },
  spawns: [{ id: "thessaly", x: 8, y: 8, team: "neutral" }],
  objects: [
    { id: "inn_up_stairs", kind: "stairs", x: 5, y: 12, name: "Downstairs", to: { map: "inn", x: 18, y: 6 } },
    { id: "inn_room_chest", kind: "chest", x: 14, y: 2, name: "Traveller's Chest", contents: ["potion_heal", "gold:1d20"], variant: "chest" },
  ],
  triggers: [
    {
      id: "inn_up_intro",
      x: 4,
      y: 14,
      radius: 3,
      unlessFlags: ["saw_upstairs"],
      setFlag: "saw_upstairs",
      text: "The floorboards remember every footfall. Half the rooms are rented to people who never came back down.",
    },
  ],
};

/* -------------------------------------------------------------------------- */
/*                          2. SALTGATE SQUARE (TOWN)                         */
/* -------------------------------------------------------------------------- */
const squareRows = [
  "################################",
  "#......gg......##......gg......#",
  "#......gg......##......gg......#",
  "#..............................#",
  "#....##........##........##....#",
  "#....##........##........##....#",
  "#..C...........................#",
  "#..............................#",
  "#..............mm..............#",
  "#..............mm..............#",
  "#..............mm..............#",
  "#..........................C...#",
  "#....##........##........##....#",
  "#....##........##........##....#",
  "#..............................#",
  "#......gg......##......gg......#",
  "#......gg......##........#.....#",
  "################################",
];

const saltgateSquare: MapDef = {
  id: "saltgate_square",
  name: "Saltgate — Market Square",
  outdoor: false,
  rows: squareRows,
  ambient: "#1c1c24",
  sun: { color: "#9fb6e8", intensity: 1.35, angle: 0.6 },
  fog: { color: "#0c1016", near: 14, far: 44 },
  music: "town",
  worldPos: { x: 0.5, y: 0.45 },
  entry: { x: 14, y: 9 },
  spawns: [
    { id: "hollen", x: 7, y: 14, team: "neutral" },
    { id: "garrick", x: 24, y: 15, team: "neutral" },
    { id: "civilian_a", x: 11, y: 6, team: "neutral", name: "Fishwife" },
    { id: "civilian_b", x: 20, y: 12, team: "neutral", name: "Watchman" },
  ],
  objects: [
    { id: "square_well", kind: "decor", x: 15, y: 9, name: "The Salt Well", variant: "well" },
    { id: "square_fountain", kind: "decor", x: 16, y: 10, name: "Fountain", variant: "fountain" },
    { id: "inn_entrance", kind: "door", x: 14, y: 2, name: "The Drowned Lamp", to: { map: "inn", x: 5, y: 18 }, variant: "wood" },
    { id: "temple_door", kind: "door", x: 22, y: 9, name: "Temple of the Salt Mother", to: { map: "temple", x: 8, y: 16 }, variant: "stone" },
    { id: "gate_exit", kind: "door", x: 26, y: 16, name: "The Hollow Gate Road", to: { map: "marsh_road", x: 2, y: 9 }, variant: "iron" },
    { id: "harbor_exit", kind: "door", x: 2, y: 15, name: "Harbour Steps", to: { map: "harbor", x: 24, y: 8 }, variant: "stone" },
    { id: "square_stall1", kind: "decor", x: 4, y: 8, name: "Fish Stall", variant: "stall" },
    { id: "square_stall2", kind: "decor", x: 6, y: 3, name: "Cloth Stall", variant: "stall" },
    { id: "square_barrels", kind: "decor", x: 28, y: 4, name: "Cargo", variant: "barrel" },
  ],
  triggers: [
    {
      id: "square_intro",
      x: 14,
      y: 9,
      radius: 3,
      unlessFlags: ["visited_square"],
      setFlag: "visited_square",
      text: "Saltgate. Forty years ago it was a trade town of three thousand souls. Now the sea has eaten the piers and the fog comes in like a curtain, and nobody can agree on what is out there.",
      journal: {
        title: "The Drowned Town",
        quest: "the_hollow_gate",
        stage: 1,
        text: "Saltgate is dying. The tide comes in wrong, and something is moving beyond the Hollow Gate. Speak to Watch-Captain Hollen in the market square.",
      },
    },
    {
      id: "square_hollen",
      x: 7,
      y: 14,
      radius: 2.4,
      unlessFlags: ["met_hollen"],
      setFlag: "met_hollen",
      dialogue: "hollen",
    },
  ],
};

/* -------------------------------------------------------------------------- */
/*                              3. THE TEMPLE                                */
/* -------------------------------------------------------------------------- */
const templeRows = [
  "######################",
  "#mmmmmmmmmmmmmmmmmmmm#",
  "#m..................m#",
  "#m..##..........##..m#",
  "#m..##..........##..m#",
  "#m..................m#",
  "#m....c........c....m#",
  "#m....c...====...c..m#",
  "#m....c........c....m#",
  "#m..................m#",
  "#m..##..........##..m#",
  "#m..##..........##..m#",
  "#m..................m#",
  "#m..................m#",
  "#m..................m#",
  "#mmmmmmmmmmmmmmmmmmmm#",
  "#####+################",
  "#....................#",
  "#..........~~........#",
  "######################",
];

const temple: MapDef = {
  id: "temple",
  name: "Temple of the Salt Mother",
  outdoor: false,
  rows: templeRows,
  ambient: "#3a2a1c",
  fog: { color: "#0a0b10", near: 12, far: 36 },
  music: "temple",
  worldPos: { x: 0.62, y: 0.45 },
  entry: { x: 8, y: 17 },
  spawns: [
    { id: "brother_oswin", x: 10, y: 6, team: "neutral", dialogue: "oswin" },
    { id: "acolyte", x: 13, y: 11, team: "neutral", name: "Acolyte Pella" },
    { id: "wick", x: 6, y: 11, team: "neutral", dialogue: "wick" },
  ],
  objects: [
    { id: "temple_exit", kind: "door", x: 5, y: 16, name: "Out to the Square", to: { map: "saltgate_square", x: 22, y: 10 }, variant: "stone" },
    { id: "temple_altar", kind: "decor", x: 11, y: 2, name: "Altar of Salt", variant: "altar" },
    { id: "temple_reliquary", kind: "chest", x: 19, y: 2, name: "Reliquary", locked: 15, contents: ["potion_heal_major", "ring_prot"], variant: "reliquary" },
    { id: "temple_niche", kind: "decor", x: 3, y: 5, name: "Niche of Bones", variant: "niche" },
    { id: "temple_lectern", kind: "decor", x: 15, y: 9, name: "Reading Lectern", variant: "lectern" },
    { id: "temple_candle_a", kind: "decor", x: 8, y: 9, name: "Candle Stand", variant: "candle" },
    { id: "temple_candle_b", kind: "decor", x: 15, y: 2, name: "Candle Stand", variant: "candle" },
    { id: "temple_font", kind: "decor", x: 18, y: 13, name: "Font of Salt Water", variant: "fountain" },
    { id: "temple_banner", kind: "decor", x: 4, y: 13, name: "Salt Mother Banner", variant: "banner" },
    { id: "temple_pillar1", kind: "decor", x: 7, y: 5, name: "Column", variant: "pillar" },
    { id: "temple_pillar2", kind: "decor", x: 16, y: 5, name: "Column", variant: "pillar" },
    { id: "temple_pillar3", kind: "decor", x: 7, y: 12, name: "Column", variant: "pillar" },
    { id: "temple_pillar4", kind: "decor", x: 16, y: 12, name: "Column", variant: "pillar" },
    { id: "temple_brazier", kind: "decor", x: 12, y: 4, name: "Brazier", variant: "brazier" },
    { id: "temple_brazier2", kind: "decor", x: 10, y: 12, name: "Brazier", variant: "brazier" },
    { id: "temple_pews", kind: "decor", x: 12, y: 11, name: "Pew Row", variant: "pews" },
    { id: "temple_stairs_down", kind: "stairs", x: 11, y: 8, name: "Stair to the Undercroft", to: { map: "undercroft", x: 14, y: 13 }, needsFlag: "has_undercroft_key" },
  ],
  triggers: [
    {
      id: "temple_intro",
      x: 8,
      y: 16,
      radius: 3,
      unlessFlags: ["saw_temple"],
      setFlag: "saw_temple",
      text: "The temple smells of brine and beeswax. Six hundred names are carved into the wall of the nave. There is room for more.",
    },
    {
      id: "temple_knocking",
      x: 11,
      y: 9,
      radius: 2,
      unlessFlags: ["heard_knocking"],
      setFlag: "heard_knocking",
      text: "Three knocks, from under the floor. Slow, patient, evenly spaced — like something counting.",
    },
    {
      id: "temple_undercroft",
      x: 11,
      y: 8,
      radius: 2.5,
      unlessFlags: ["saw_undercroft"],
      setFlag: "saw_undercroft",
      text: "Behind the altar a stair spirals down into the dark. Cold air rises from it, and the sound of water moving where no water should be.",
      journal: {
        title: "Under the Temple",
        quest: "under_temple",
        stage: 1,
        text: "There is a way down beneath the temple. Oswin pretends there is not.",
      },
    },
  ],
};

/* -------------------------------------------------------------------------- */
/*                               4. THE HARBOUR                              */
/* -------------------------------------------------------------------------- */
const harborRows = [
  "################################",
  "#~~~~~~~~~~~~~~~.......#######.#",
  "#~~~~~~~~~~~~~~=.......#######.#",
  "#~~~~~~~~~~~~~~=.......#######.#",
  "#~~~~~~~~~~~~~~~...............#",
  "#~~~~wwwwwwwwwwww..............#",
  "#~~~~wwwwwwwwwww...............#",
  "#~~~~~~~~~~~~~~=...............#",
  "#~~~~~~~~~~~~~~=...............#",
  "#~~~~~~~wwwwwwwww..............#",
  "#~~~~~~~wwwwwwww______.........#",
  "#~~~~~~~~~~~~~~=______...#####.#",
  "#~~~~~~~~~~~~~~=______...#####.#",
  "#~~~~~~~~~~~~~~=______...#####.#",
  "#~~~~~~~~~~~~~~~~~~~~~##########",
  "################################",
];

const harbor: MapDef = {
  id: "harbor",
  name: "The Weeping Harbour",
  outdoor: true,
  rows: harborRows,
  ambient: "#16202c",
  sun: { color: "#a8b8d8", intensity: 0.9, angle: 0.3 },
  fog: { color: "#0d1520", near: 12, far: 40 },
  music: "harbor",
  worldPos: { x: 0.36, y: 0.52 },
  entry: { x: 24, y: 8 },
  spawns: [
    { id: "garrick", x: 26, y: 6, team: "neutral" },
    // rats swarm the fish sheds; the drowned dead come up the slipway
    { id: "salt_rat", x: 20, y: 12, team: "enemy" },
    { id: "salt_rat", x: 21, y: 13, team: "enemy" },
    { id: "salt_rat", x: 18, y: 12, team: "enemy" },
    { id: "zombie", x: 24, y: 12, name: "Drowned Stevedore", team: "enemy" },
    { id: "zombie", x: 19, y: 11, name: "Drowned Stevedore", team: "enemy" },
    { id: "ghoul", x: 26, y: 8, name: "Tide Ghoul", team: "enemy", ifFlag: "harbor_ghoul" },
    // a second wave that climbs out along the north pier
    { id: "ghoul", x: 8, y: 6, name: "Tide Ghoul", team: "enemy", ifFlag: "harbor_ghoul" },
  ],
  objects: [
    { id: "harbor_exit", kind: "door", x: 27, y: 9, name: "Back to the Square", to: { map: "saltgate_square", x: 3, y: 15 }, variant: "stone" },
    { id: "harbor_crate1", kind: "container", x: 22, y: 4, name: "Crate", contents: ["rope", "torch"], variant: "crate" },
    { id: "harbor_crate2", kind: "container", x: 24, y: 4, name: "Crate", contents: ["gold:1d20"], variant: "crate" },
    { id: "harbor_crate3", kind: "container", x: 27, y: 5, name: "Waterlogged Crate", contents: ["potion_heal"], variant: "crate" },
    { id: "harbor_barrel", kind: "decor", x: 21, y: 7, name: "Barrel", variant: "barrel" },
    { id: "harbor_net", kind: "decor", x: 18, y: 11, name: "Rotten Netting", variant: "netting" },
    { id: "harbor_bell", kind: "decor", x: 26, y: 10, name: "Drowned Bell", variant: "bell" },
    { id: "harbor_lamp", kind: "decor", x: 20, y: 6, name: "Harbour Lamp", variant: "torch" },
    { id: "harbor_lamp2", kind: "decor", x: 20, y: 11, name: "Harbour Lamp", variant: "torch" },
    { id: "harbor_boat", kind: "decor", x: 24, y: 10, name: "The Listing Hulk", variant: "boat" },
    { id: "harbor_rope", kind: "decor", x: 6, y: 6, name: "Coiled Hawser", variant: "rope_coil" },
    { id: "harbor_pot1", kind: "decor", x: 9, y: 10, name: "Brine Jar", variant: "pot" },
    { id: "harbor_crate4", kind: "container", x: 10, y: 10, name: "Rotten Crate", contents: ["gold:2d10"], variant: "crate" },
    { id: "harbor_spike", kind: "decor", x: 21, y: 5, name: "Mooring Spikes", variant: "spike_trap" },
  ],
  triggers: [
    {
      id: "harbor_intro",
      x: 24,
      y: 8,
      radius: 3,
      unlessFlags: ["saw_harbor"],
      setFlag: "saw_harbor",
      text: "The harbour is empty except for one listing hulk, its hull painted with a sigil nobody in town admits to knowing.",
    },
    {
      id: "harbor_drowned",
      x: 20,
      y: 11,
      radius: 3.5,
      unlessFlags: ["harbor_drowned_done"],
      setFlag: "harbor_drowned_done",
      text: "Something drags itself up the slipway and stands. It is wearing a stevedore\'s apron, still wet from the bottom.",
      journal: {
        title: "The Weeping Harbour",
        quest: "harbour_light",
        stage: 2,
        text: "The drowned are walking the harbour. Put them back in the water.",
      },
    },
  ],
};

/* -------------------------------------------------------------------------- */
/*                             5. THE MARSH ROAD                             */
/* -------------------------------------------------------------------------- */
const marshRows = [
  "##############################",
  "#gggxxggg~~~~~~~~gggxxggggg..#",
  "#gggxxggg~~~~~~~~gggxxggggg..#",
  "#gg..ggg..~~~~~~~~gggxxxxgg..#",
  "#gg..ggg..~~~~~~~~gggxxxxgg..#",
  "#.......==========.......ggg.#",
  "#....._,,_,,,,,,_,,__....gg..#",
  "#.==.._,,_,,,,,,_,,__..==....#",
  "#.==.._,,_,,,,,,_,,__..==....#",
  "#.==.._,,_,,,,,,_,,__..==....#",
  "#....._,,_,,,,,,_,,__...==...#",
  "#....._,,_,,,,,,_,,__...==...#",
  "#gg..ggg..~~~~~~~~gggxxxxgg..#",
  "#gg..ggg..~~~~~~~~gggxxxxgg..#",
  "#gggxxggg~~~~~~~~gggxxggggg..#",
  "##############################",
];

const marshRoad: MapDef = {
  id: "marsh_road",
  name: "The Marsh Road",
  outdoor: true,
  rows: marshRows,
  ambient: "#1a2224",
  sun: { color: "#8fa6b8", intensity: 1.0, angle: 0.4 },
  fog: { color: "#0d1414", near: 14, far: 42 },
  music: "marsh",
  worldPos: { x: 0.7, y: 0.4 },
  entry: { x: 2, y: 6 },
  spawns: [
    // the gnoll pack holds the dry causeway in the middle
    { id: "gnoll", x: 14, y: 7, team: "enemy" },
    { id: "gnoll", x: 17, y: 10, team: "enemy" },
    { id: "gnoll", x: 11, y: 9, team: "enemy" },
    // and their archers sit behind the standing stones
    { id: "bandit_archer", x: 20, y: 6, name: "Gnoll Skirmisher", team: "enemy" },
    { id: "salt_rat", x: 8, y: 6, team: "enemy" },
    { id: "salt_rat", x: 8, y: 7, team: "enemy" },
    { id: "salt_rat", x: 9, y: 6, team: "enemy" },
    { id: "salt_troll", x: 25, y: 8, name: "Marsh Troll", team: "enemy", ifFlag: "marsh_troll" },
  ],
  objects: [
    { id: "marsh_exit_town", kind: "door", x: 1, y: 6, name: "Back to Saltgate", to: { map: "saltgate_square", x: 25, y: 16 }, variant: "iron" },
    { id: "marsh_exit_gate", kind: "door", x: 28, y: 6, name: "The Hollow Gate", to: { map: "gate_approach", x: 20, y: 10 }, variant: "iron" },
    { id: "marsh_body", kind: "container", x: 6, y: 3, name: "Dead Courier", contents: ["potion_heal", "gold:2d6"], variant: "body" },
    { id: "marsh_shrine", kind: "decor", x: 3, y: 11, name: "Roadside Shrine", variant: "shrine" },
    { id: "marsh_stone_a", kind: "decor", x: 22, y: 5, name: "Standing Stone", variant: "menhir" },
    { id: "marsh_stone_b", kind: "decor", x: 26, y: 10, name: "Standing Stone", variant: "menhir" },
    { id: "marsh_reed_a", kind: "decor", x: 7, y: 5, name: "Reed Bed", variant: "reeds" },
    { id: "marsh_reed_b", kind: "decor", x: 19, y: 12, name: "Reed Bed", variant: "reeds" },
    { id: "marsh_log", kind: "decor", x: 11, y: 10, name: "Fallen Log", variant: "log" },
    { id: "marsh_torch", kind: "decor", x: 18, y: 14, name: "Ferryman's Lantern", variant: "torch" },
  ],
  triggers: [
    {
      id: "marsh_ambush",
      x: 20,
      y: 9,
      radius: 5,
      unlessFlags: ["marsh_ambush_done"],
      setFlag: "marsh_ambush_done",
      text: "A gnoll horn sounds, wet and flat over the reeds. They were waiting for you.",
      spawn: [
        { id: "gnoll", x: 23, y: 6, team: "enemy" },
        { id: "gnoll", x: 24, y: 9, team: "enemy" },
      ],
    },
    {
      id: "marsh_intro",
      x: 25,
      y: 12,
      radius: 3,
      unlessFlags: ["saw_marsh"],
      setFlag: "saw_marsh",
      text: "The salt marsh breathes. Reeds bend where there is no wind, and the causeway is the only dry ground for a mile.",
    },
    {
      id: "marsh_quest_update",
      x: 3,
      y: 9,
      radius: 3,
      unlessFlags: ["gate_seen"],
      setFlag: "gate_seen",
      journal: {
        title: "The Hollow Gate",
        quest: "the_hollow_gate",
        stage: 2,
        text: "The road ends at the Hollow Gate, and the Gate is open.",
      },
      text: "The Gate stands open. Two hundred years of salt and iron, and someone has opened it.",
    },
  ],
};

/* -------------------------------------------------------------------------- */
/*                             6. GATE APPROACH                              */
/* -------------------------------------------------------------------------- */
const gateRows = [
  "######################",
  "#........,,,,........#",
  "#..==....,,,,....==..#",
  "#..==....,,,,....==..#",
  "#....----------------#",
  "#....----------------#",
  "#..==....,,,,....==..#",
  "#..==....,,,,....==..#",
  "#........,,,,........#",
  "#........,,,,........#",
  "#....................#",
  "######################",
];

const gateApproach: MapDef = {
  id: "gate_approach",
  name: "The Hollow Gate",
  outdoor: true,
  rows: gateRows,
  ambient: "#221a26",
  sun: { color: "#c0a0d0", intensity: 0.8, angle: 0.2 },
  fog: { color: "#160f1c", near: 10, far: 34 },
  music: "gate",
  worldPos: { x: 0.82, y: 0.4 },
  entry: { x: 20, y: 10 },
  spawns: [
    // two ranks: cultists in the middle, gargoyles on the flanks, skeletons as a screen
    { id: "cultist", x: 9, y: 4, team: "enemy" },
    { id: "cultist", x: 13, y: 5, team: "enemy" },
    { id: "cultist", x: 11, y: 6, name: "Cultist of the Deep", team: "enemy" },
    { id: "gargoyle", x: 6, y: 2, team: "enemy" },
    { id: "gargoyle", x: 6, y: 9, team: "enemy" },
    { id: "skeleton", x: 16, y: 4, team: "enemy" },
    { id: "skeleton", x: 17, y: 5, team: "enemy" },
    { id: "skeleton", x: 15, y: 9, team: "enemy" },
    { id: "tide_priest", x: 8, y: 7, team: "enemy", name: "Drowned Celebrant" },
  ],
  objects: [
    { id: "gate_back", kind: "door", x: 1, y: 10, name: "Back to the Marsh", to: { map: "marsh_road", x: 27, y: 6 }, variant: "iron" },
    { id: "gate_stairs", kind: "door", x: 19, y: 5, name: "Into the Hollow", to: { map: "hollow_approach", x: 4, y: 9 }, variant: "stone", needsFlag: "gate_unsealed", setsFlag: "entered_hollow" },
    { id: "gate_altar", kind: "decor", x: 17, y: 8, name: "The Sealing Stone", variant: "stone_altar" },
    { id: "gate_corpse", kind: "container", x: 4, y: 9, name: "Slain Watchman", contents: ["long_sword", "gold:2d10"], variant: "body" },
    { id: "gate_brazier_a", kind: "decor", x: 14, y: 4, name: "Brazier", variant: "brazier" },
    { id: "gate_brazier_b", kind: "decor", x: 14, y: 7, name: "Brazier", variant: "brazier" },
    { id: "gate_banner", kind: "decor", x: 18, y: 9, name: "Torn Banner", variant: "banner" },
    { id: "gate_chains", kind: "decor", x: 19, y: 8, name: "Hanging Chains", variant: "chains" },
  ],
  triggers: [
    {
      id: "gate_intro",
      x: 19,
      y: 9,
      radius: 3,
      unlessFlags: ["saw_gate"],
      setFlag: "saw_gate",
      text: "The Gate is a mouth of black stone twenty feet high. The runes on it are not a warning. They are a receipt.",
    },
    {
      id: "gate_boss_intro",
      x: 15,
      y: 6,
      radius: 3,
      unlessFlags: ["gate_boss_seen"],
      setFlag: "gate_boss_seen",
      spawn: [
        { id: "warlock_hollow", x: 18, y: 5, name: "The Hollow Warden", team: "enemy" },
        { id: "skeleton_captain", x: 19, y: 4, name: "Warden's Herald", team: "enemy" },
      ],
      text: "Something steps out of the Gate wearing the armour of the watch. It has been waiting a very long time.",
      journal: {
        title: "The Hollow Gate",
        quest: "the_hollow_gate",
        stage: 3,
        text: "The Hollow Warden guards the Gate. Kill it, or seal the Gate with the Sealing Stone.",
      },
    },
  ],
};

/* -------------------------------------------------------------------------- */
/*                          7. THE HOLLOW — APPROACH                         */
/* -------------------------------------------------------------------------- */
const hollowRows = [
  "########################",
  "#,,,..,,,,..,..........#",
  "#.F..,F..####..........#",
  "#..F...F.####..mmmmmm..#",
  "#.==F==.=####.=mmmmmm=.#",
  "#F...F..._.._..mmmmmm..#",
  "#.F:..F.._~~_..........#",
  "#==F==._=_~~_....=.....#",
  "#...F...F_.._..........#",
  "#F...F=..####.._______.#",
  "#.==.=:.=####.._~~~~~_.#",
  "#..F...F,####.._~~~~~_.#",
  "#::......####.,.......,#",
  "########################",
];

const hollowApproach: MapDef = {
  id: "hollow_approach",
  name: "Beyond the Gate",
  outdoor: false,
  rows: hollowRows,
  ambient: "#1b2230",
  fog: { color: "#08060c", near: 8, far: 26 },
  music: "hollow",
  worldPos: { x: 0.9, y: 0.4 },
  entry: { x: 4, y: 9 },
  spawns: [
    // the ossuary: bones behind every coffin, waiting in the aisles
    { id: "skeleton", x: 4, y: 5, team: "enemy" },
    { id: "skeleton", x: 1, y: 8, team: "enemy" },
    { id: "ghoul", x: 6, y: 8, team: "enemy" },
    { id: "zombie", x: 7, y: 12, name: "Drowned Acolyte", team: "enemy" },
    // the shrine hall: a wraith on the dais and a ghoul in the brine
    { id: "brine_wraith", x: 17, y: 4, team: "enemy" },
    { id: "ghoul", x: 20, y: 8, team: "enemy" },
  ],
  objects: [
    { id: "hollow_back", kind: "door", x: 2, y: 9, name: "Back to the Gate", to: { map: "gate_approach", x: 18, y: 5 }, variant: "stone" },
    { id: "hollow_crypt", kind: "chest", x: 8, y: 5, name: "Sealed Crypt", locked: 18, trap: { damage: "2d6", save: "spell" }, contents: ["potion_heal_major", "gold:3d20"], variant: "tomb" },
    { id: "hollow_shrine", kind: "decor", x: 18, y: 4, name: "Shrine of the Deep", variant: "shrine" },
    { id: "hollow_bier", kind: "decor", x: 15, y: 9, name: "Drowned Bier", variant: "tomb" },
    { id: "hollow_candles", kind: "decor", x: 21, y: 3, name: "Guttering Candles", variant: "candle" },
    { id: "hollow_chains", kind: "decor", x: 13, y: 2, name: "Rusted Chains", variant: "chains" },
  ],
  triggers: [
    {
      id: "hollow_intro",
      x: 3,
      y: 9,
      radius: 3,
      unlessFlags: ["saw_hollow"],
      setFlag: "saw_hollow",
      text: "Beyond the Gate there is no sky. The air tastes of copper and old rain, and somewhere below, something breathes in time with the tide.",
    },
  ],
};

/* -------------------------------------------------------------------------- */
/*                       8. THE UNDERCROFT (UNDER THE TEMPLE)                 */
/* -------------------------------------------------------------------------- */
const cryptRows = [
  "##############################",
  "#............................#",
  "#..====....,,,,....====......#",
  "#..====....,,,,....====......#",
  "#.......==,,,,,,,,==.........#",
  "#.......==,,,,,,,,==.........#",
  "#............................#",
  "#..##....##########....##....#",
  "#..##....##########....##....#",
  "#............................#",
  "#..====....,,,,....====......#",
  "#..====....,,,,....====......#",
  "#.........~~~~~~.............#",
  "#.........~~~~~~.............#",
  "#............................#",
  "##############################",
];

const undercroft: MapDef = {
  id: "undercroft",
  name: "The Undercroft",
  outdoor: false,
  rows: cryptRows,
  ambient: "#171a20",
  fog: { color: "#07080b", near: 7, far: 22 },
  music: "hollow",
  worldPos: { x: 0.63, y: 0.52 },
  entry: { x: 14, y: 14 },
  spawns: [
    { id: "skeleton", x: 8, y: 3, team: "enemy" },
    { id: "skeleton", x: 10, y: 6, team: "enemy" },
    { id: "skeleton", x: 7, y: 7, team: "enemy" },
    { id: "zombie", x: 20, y: 4, team: "enemy", name: "Drowned Acolyte" },
    { id: "ghoul", x: 18, y: 9, team: "enemy" },
    { id: "ghoul", x: 22, y: 9, team: "enemy" },
    { id: "tide_priest", x: 12, y: 9, name: "The Sexton" , team: "enemy" },
    { id: "brine_wraith", x: 14, y: 2, name: "Wraith of the Font", team: "enemy" },
  ],
  objects: [
    { id: "crypt_up", kind: "stairs", x: 14, y: 14, name: "Up to the Temple", to: { map: "temple", x: 11, y: 8 } },
    { id: "crypt_tomb1", kind: "chest", x: 4, y: 1, name: "Bone Shelf", contents: ["gold:2d10"], variant: "tomb" },
    { id: "crypt_tomb2", kind: "chest", x: 25, y: 1, name: "Sealed Cist", locked: 16, trap: { damage: "2d6", save: "breath" }, contents: ["ring_prot", "potion_heal_major"], variant: "tomb" },
    { id: "crypt_tomb3", kind: "chest", x: 4, y: 14, name: "Silted Grave", contents: ["scroll_identify"], variant: "tomb" },
    { id: "crypt_altar", kind: "decor", x: 14, y: 5, name: "Altar of the Drowned", variant: "stone_altar" },
    { id: "crypt_bowl", kind: "decor", x: 9, y: 12, name: "Basin of Standing Water", variant: "fountain" },
    { id: "crypt_candle1", kind: "decor", x: 10, y: 4, name: "Guttering Candle", variant: "candle" },
    { id: "crypt_candle2", kind: "decor", x: 19, y: 6, name: "Guttering Candle", variant: "candle" },
    { id: "crypt_brazier", kind: "decor", x: 14, y: 10, name: "Cold Brazier", variant: "brazier" },
    { id: "crypt_chains", kind: "decor", x: 24, y: 13, name: "Penance Chains", variant: "chains" },
    { id: "crypt_body", kind: "container", x: 6, y: 9, name: "Dead Priest", contents: ["holy_symbol", "gold:1d12"], variant: "body" },
  ],
  triggers: [
    {
      id: "crypt_intro",
      x: 14,
      y: 13,
      radius: 3,
      unlessFlags: ["saw_crypt"],
      setFlag: "saw_crypt",
      text: "The air down here is colder than the sea. Water has got into the graves and the graves have got into the water.",
      journal: {
        title: "Under the Temple",
        quest: "under_temple",
        stage: 2,
        text: "The undercroft is full of the drowned dead. Something at the altar is holding them here.",
      },
    },
    {
      id: "crypt_guardian",
      x: 14,
      y: 8,
      radius: 3,
      unlessFlags: ["crypt_guardian_seen"],
      setFlag: "crypt_guardian_seen",
      spawn: [{ id: "skeleton_captain", x: 14, y: 6, name: "The First Sexton", team: "enemy" }],
      text: "The bones at the altar assemble themselves with the sound of a door being unlocked.",
    },
  ],
};

export const MAPS: Record<string, MapDef> = {
  inn,
  inn_upstairs: innUpstairs,
  saltgate_square: saltgateSquare,
  temple,
  harbor,
  marsh_road: marshRoad,
  gate_approach: gateApproach,
  hollow_approach: hollowApproach,
  undercroft,
};

export const MAP_ORDER = [
  "inn",
  "inn_upstairs",
  "saltgate_square",
  "temple",
  "undercroft",
  "harbor",
  "marsh_road",
  "gate_approach",
  "hollow_approach",
];

/** Which map is the "home" for resting / level-up. */
export const HOME_MAP = "inn";

/** Difficulty presets for encounters. */
export const ENCOUNTER_SCALE: Record<string, number> = {
  story: 0.7,
  normal: 1,
  hard: 1.35,
};

export type { EnemyAiProfile };
