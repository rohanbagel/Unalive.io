import { clamp, court, shotEndpoint, type Vector } from "./arena";
import type { MatchView } from "./match-view";

export const colors = {
  green: "#173D37", ink: "#192822", paper: "#FFF5D6", chalk: "#85A69B", hit: "#FF9F85",
  players: ["#FAD65F", "#91E1BA", "#FF9D83", "#A9D5FF", "#F5A9D6", "#D2E78A", "#E5CBFF", "#F8EBD1"],
};

function stroke(context: CanvasRenderingContext2D, from: Vector, to: Vector, color: string, width: number) {
  context.beginPath();
  context.moveTo(from.x, from.y);
  context.lineTo(to.x, to.y);
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
}

function circle(context: CanvasRenderingContext2D, position: Vector, radius: number) {
  context.beginPath();
  context.arc(position.x, position.y, radius, 0, Math.PI * 2);
}

function drawMarkings(context: CanvasRenderingContext2D) {
  const { width, height } = court;
  context.strokeStyle = colors.chalk;
  context.lineWidth = 3;
  context.beginPath();
  for (const x of [12, width - 12]) {
    for (const y of [12, height - 12]) {
      const dx = x === 12 ? 1 : -1;
      const dy = y === 12 ? 1 : -1;
      context.moveTo(x + 20 * dx, y);
      context.lineTo(x, y);
      context.lineTo(x, y + 20 * dy);
    }
  }
  context.stroke();
}

export function drawCourt(context: CanvasRenderingContext2D, match: MatchView, playerId: number | null, aim: number | null) {
  context.fillStyle = colors.green;
  context.fillRect(0, 0, court.width, court.height);
  drawMarkings(context);

  const local = match.fighters.find(fighter => fighter.id === playerId);
  if ((match.phase === "aiming" || match.phase === "locked") && local?.alive && local.position && aim !== null) {
    const end = shotEndpoint(local.position, aim);
    context.setLineDash([10, 8]);
    stroke(context, local.position, end, colors.ink, 7);
    stroke(context, local.position, end, colors.paper, 3);
    context.setLineDash([]);
  }

  if (match.phase === "reveal" && match.volley) {
    for (const shot of match.volley.shots) stroke(context, shot.from, shot.to, colors.ink, 9);
    for (const shot of match.volley.shots) stroke(context, shot.from, shot.to, colors.paper, 6);
    for (const shot of match.volley.shots) stroke(context, shot.from, shot.to, colors.players[shot.shooterId], 3);
  }

  context.font = "700 21px 'Atkinson Hyperlegible Next Variable', sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  for (const fighter of match.fighters) {
    if (!fighter.position) continue;
    const isHit = match.volley?.eliminated.includes(fighter.id);
    if (!fighter.alive && !isHit) continue;
    const { x, y } = fighter.position;
    if (fighter.id === playerId && fighter.alive) {
      circle(context, fighter.position, court.radius + 6);
      context.strokeStyle = colors.ink;
      context.lineWidth = 8;
      context.stroke();
      context.strokeStyle = colors.paper;
      context.lineWidth = 3;
      context.stroke();
    }

    circle(context, fighter.position, court.radius);
    context.fillStyle = fighter.alive ? colors.players[fighter.id] : colors.green;
    context.fill();
    context.lineWidth = 3;
    context.strokeStyle = fighter.alive ? colors.ink : colors.hit;
    context.stroke();

    if (isHit) {
      stroke(context, { x: x - 7, y: y - 7 }, { x: x + 7, y: y + 7 }, colors.paper, 4);
      stroke(context, { x: x + 7, y: y - 7 }, { x: x - 7, y: y + 7 }, colors.paper, 4);
    }

    const labelY = y < 42 ? y + 34 : y - 34;
    context.fillStyle = colors.paper;
    context.strokeStyle = colors.green;
    context.lineWidth = 5;
    context.lineJoin = "round";
    const label = fighter.id === playerId ? "You" : String(fighter.id + 1);
    context.strokeText(label, clamp(x, 24, court.width - 24), labelY);
    context.fillText(label, clamp(x, 24, court.width - 24), labelY);
  }
}
