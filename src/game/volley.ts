import { hitsDot, shotEndpoint, type Vector } from "./arena";

export type Fighter = {
  id: number;
  name: string;
  position: Vector;
  aim: number | null;
  alive: boolean;
};

export type Shot = { shooterId: number; from: Vector; to: Vector };

export type Volley = {
  shots: Shot[];
  eliminated: Set<number>;
  outcome: { kind: "win"; winnerId: number; reason?: "forfeit" } | { kind: "draw" } | { kind: "continue" };
};

export function resolveVolley(fighters: readonly Fighter[]): Volley {
  const active = fighters.filter(fighter => fighter.alive);
  const shots: Shot[] = [];
  const eliminated = new Set<number>();

  for (const shooter of active) {
    if (shooter.aim === null) continue;

    const from = { ...shooter.position };
    const to = shotEndpoint(from, shooter.aim);
    shots.push({ shooterId: shooter.id, from, to });

    for (const target of active) {
      if (target.id !== shooter.id && hitsDot(from, to, target.position)) eliminated.add(target.id);
    }
  }

  const survivors = active.filter(fighter => !eliminated.has(fighter.id));
  if (survivors.length === 0) return { shots, eliminated, outcome: { kind: "draw" } };
  if (survivors.length === 1) return { shots, eliminated, outcome: { kind: "win", winnerId: survivors[0].id } };
  return { shots, eliminated, outcome: { kind: "continue" } };
}
