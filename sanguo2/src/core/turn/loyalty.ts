import { clamp } from '../balance';
import type { GameEvent } from '../events';
import { nextRandom } from '../rng';
import type { FactionId, GameState, General } from '../types';

export function affinityDiff(a: number, b: number): number {
  const raw = Math.abs(a - b);
  return Math.min(raw, 150 - raw);
}

export function affinityBonus(recruiter: General, target: General): number {
  const diff = affinityDiff(recruiter.affinity, target.affinity);
  return clamp(Math.round(20 - diff * 0.4), 0, 20);
}

export function relationBonus(recruiter: General, target: General): number {
  const rel = target.relations.find((r) => r.with === recruiter.id);
  if (!rel) return 0;
  if (rel.kind === 'family' || rel.kind === 'spouse') return 40;
  if (rel.kind === 'sworn') return 25;
  if (rel.kind === 'friend' || rel.kind === 'mentor') return 15;
  if (rel.kind === 'rival') return -15;
  return 0;
}

export function recruitmentScore(recruiter: General, target: General, gift: number): {
  score: number;
  odds: number;
  why: string[];
} {
  const aff = affinityBonus(recruiter, target);
  const rel = relationBonus(recruiter, target);
  const targetLoyaltyToLord = target.status === 'employed' ? target.loyalty : 0;

  const score =
    recruiter.stats.cha * 0.5 +
    aff +
    rel +
    gift / 10 -
    targetLoyaltyToLord * 0.7 -
    target.duty * 0.2;

  const odds = 1 / (1 + Math.exp(-(score - 50) / 12));
  const why = [
    `CHA ${recruiter.stats.cha} (+${(recruiter.stats.cha * 0.5).toFixed(1)})`,
    `Affinity +${aff}`,
    ...(rel !== 0 ? [`Relation ${rel >= 0 ? `+${rel}` : rel}`] : []),
    ...(gift > 0 ? [`Gift +${(gift / 10).toFixed(1)}`] : []),
    ...(targetLoyaltyToLord > 0 ? [`Loyalty -${(targetLoyaltyToLord * 0.7).toFixed(1)}`] : []),
    `Duty -${(target.duty * 0.2).toFixed(1)}`,
  ];

  return { score, odds, why };
}

export function runLoyaltyDriftPhase(s: GameState, ev: GameEvent[]): void {
  for (const g of s.generals) {
    if (g.status !== 'employed' || g.factionId === undefined) continue;
    const faction = s.factions[g.factionId];
    if (!faction || !faction.alive || faction.rulerId === g.id) continue;

    // Slight drift toward ruler affinity compatibility
    const ruler = s.generals[faction.rulerId];
    if (ruler) {
      const diff = affinityDiff(ruler.affinity, g.affinity);
      if (diff <= 15 && g.loyalty < 85) {
        g.loyalty = clamp(g.loyalty + 1, 0, 100);
      } else if (diff >= 55 && g.loyalty > 40) {
        g.loyalty = clamp(g.loyalty - 1, 0, 100);
      }
    }

    // Betrayal check when loyalty < 50
    if (g.loyalty < 50) {
      const pBetray = clamp(((50 - g.loyalty) / 200) * (g.ambition / 100), 0, 0.25);
      if (nextRandom(s) < pBetray) {
        const oldFactionId = g.factionId;
        // Defect to another alive faction if available, else become free
        const others = s.factions.filter((f) => f.alive && f.id !== oldFactionId);
        if (others.length > 0 && g.location.kind === 'city') {
          const targetFaction = others[Math.floor(nextRandom(s) * others.length)]!;
          g.factionId = targetFaction.id as FactionId;
          g.location = { kind: 'city', cityId: targetFaction.capitalId };
          g.loyalty = 65;
          ev.push({
            type: 'officerDefected',
            generalId: g.id,
            fromFactionId: oldFactionId,
            toFactionId: targetFaction.id,
          });
        } else {
          delete g.factionId;
          g.status = 'free';
        }
      }
    }
  }
}
