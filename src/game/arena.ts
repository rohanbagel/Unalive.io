export const court = { width: 600, height: 800, radius: 18 };

export type Vector = { x: number; y: number };

export const zero: Vector = { x: 0, y: 0 };

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function limitVector(vector: Vector): Vector {
  const length = Math.hypot(vector.x, vector.y);
  return length > 1 ? { x: vector.x / length, y: vector.y / length } : vector;
}

export function angleBetween(from: Vector, to: Vector) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

export function shotEndpoint(from: Vector, angle: number): Vector {
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  const horizontal = x > 0 ? court.width - from.x : -from.x;
  const vertical = y > 0 ? court.height - from.y : -from.y;
  const distance = Math.min(x === 0 ? Infinity : horizontal / x, y === 0 ? Infinity : vertical / y);
  return { x: clamp(from.x + x * distance, 0, court.width), y: clamp(from.y + y * distance, 0, court.height) };
}

export function hitsDot(from: Vector, to: Vector, dot: Vector) {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const lengthSquared = x * x + y * y;
  if (lengthSquared === 0) return false;

  const progress = clamp(((dot.x - from.x) * x + (dot.y - from.y) * y) / lengthSquared, 0, 1);
  return Math.hypot(dot.x - from.x - x * progress, dot.y - from.y - y * progress) <= court.radius;
}
