export interface QuestStage {
  stage: number;
  text: string;
  /** Hide this stage's text once the next one is reached. */
  title?: string;
}

export interface QuestDef {
  id: string;
  title: string;
  /** Where it came from. */
  giver: string;
  /** XP awarded on completion. */
  reward: number;
  stages: QuestStage[];
  /** Journal category. */
  kind: "main" | "side";
  /** The stage at which the quest is considered finished. */
  completeStage: number;
}

export const QUESTS: QuestDef[] = [
  {
    id: "the_hollow_gate",
    title: "The Hollow Gate",
    giver: "Watch-Captain Hollen",
    reward: 1500,
    kind: "main",
    completeStage: 4,
    stages: [
      { stage: 1, text: "Something has opened the Hollow Gate out on the salt marsh. The town is frightened and the watch is stretched thin." },
      { stage: 2, text: "Hollen has hired us to deal with the Gate. The Sealing Stone is somewhere beneath the temple, and the Warden of the Gate stands in our way." },
      { stage: 3, text: "We have reached the Gate. The Warden is here, and it has been waiting for us." },
      { stage: 4, text: "The Gate is silent. Saltgate sleeps, and the sea keeps its dead." },
    ],
  },
  {
    id: "under_temple",
    title: "The Knocking Door",
    giver: "Brother Oswin",
    reward: 600,
    kind: "side",
    completeStage: 3,
    stages: [
      { stage: 1, text: "Marla says a door beneath the temple has been knocking at low tide." },
      { stage: 2, text: "Brother Oswin gave us the undercroft key. The Sealing Stone is below the temple, behind the door that breathes." },
      { stage: 3, text: "The knocking has stopped. Whatever was behind the door is quiet now." },
    ],
  },
  {
    id: "harbour_light",
    title: "The Light on the Water",
    giver: "Garrick",
    reward: 300,
    kind: "side",
    completeStage: 2,
    stages: [
      { stage: 1, text: "Garrick saw a light on a strange boat in the harbour, riding higher at every low tide. It bears the old Sea-Watch sigil." },
      { stage: 2, text: "The drowned bell has been silenced and the hulk is empty." },
    ],
  },
  {
    id: "the_drowned_bell",
    title: "The Drowned Bell",
    giver: "Garrick",
    reward: 250,
    kind: "side",
    completeStage: 2,
    stages: [
      { stage: 1, text: "The bell in the harbour rings itself at dawn. Nobody will go and look at it." },
      { stage: 2, text: "The bell has stopped. The harbour is quiet for the first time in months." },
    ],
  },
];

export const QUESTS_BY_ID: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]));

export interface JournalState {
  /** Quest id -> highest stage reached. */
  stages: Record<string, number>;
  /** Completed quest ids. */
  completed: string[];
  /** Freeform notes added by triggers. */
  notes: Array<{ title: string; text: string; time: number }>;
  /** Chapter heading shown at the top of the journal. */
  chapter: string;
}

export function emptyJournal(): JournalState {
  return {
    stages: {},
    completed: [],
    notes: [],
    chapter: "Chapter I — The Drowned Town",
  };
}

export function applyJournalEntry(
  state: JournalState,
  entry: { quest: string; stage: number; text?: string; title?: string },
): JournalState {
  const next: JournalState = {
    ...state,
    stages: { ...state.stages },
    completed: [...state.completed],
    notes: [...state.notes],
  };
  const prev = next.stages[entry.quest] ?? 0;
  if (entry.stage > prev) next.stages[entry.quest] = entry.stage;
  const quest = QUESTS_BY_ID[entry.quest];
  if (quest && next.stages[entry.quest] >= quest.completeStage && !next.completed.includes(entry.quest)) {
    next.completed.push(entry.quest);
  }
  return next;
}

export function activeQuests(state: JournalState): Array<{ quest: QuestDef; stage: QuestStage | undefined; done: boolean }> {
  return QUESTS.filter((q) => state.stages[q.id] !== undefined && state.stages[q.id] > 0).map((q) => {
    const stage = q.stages.find((s) => s.stage === state.stages[q.id]);
    return { quest: q, stage, done: state.completed.includes(q.id) };
  });
}
