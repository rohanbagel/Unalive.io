import { angleBetween, court, type Vector } from "./arena";
import type { Fighter } from "./volley";

export type Bot = {
  id: number;
  nextDecision: number;
  direction: Vector;
  aim: number | null;
};

export function decideBot(bot: Bot, fighter: Fighter, visibleFighters: readonly Fighter[] | null, elapsed: number, random: () => number) {
  if (elapsed < bot.nextDecision) return;

  const target = visibleFighters?.reduce<Fighter | undefined>((nearest, candidate) => {
    if (!candidate.alive || candidate.id === fighter.id) return nearest;
    const distance = (other: Fighter) => Math.hypot(other.position.x - fighter.position.x, other.position.y - fighter.position.y);
    return !nearest || distance(candidate) < distance(nearest) ? candidate : nearest;
  }, undefined);
  if (visibleFighters && !target) return;

  const center = { x: court.width / 2, y: court.height / 2 };
  const swing = (random() - 0.5) * 2.2;
  const close = target && Math.hypot(target.position.x - fighter.position.x, target.position.y - fighter.position.y) < 125;
  const destination = close ? target.position : center;
  const heading = angleBetween(fighter.position, destination) + swing + (close ? Math.PI : 0);
  const aim = angleBetween(fighter.position, target?.position ?? center);
  const error = (random() - 0.5) * (target ? 0.21 : Math.PI);

  bot.aim = aim + error;
  bot.direction = { x: Math.cos(heading) * 0.58, y: Math.sin(heading) * 0.58 };
  bot.nextDecision = elapsed + 0.18 + random() * 0.28;
}
