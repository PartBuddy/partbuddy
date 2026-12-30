/**
 * Frame selection (UI 2027, B14): a left drag over the view in a navigation where the left button does not turn.
 * CAD convention (AutoCAD, SOLIDWORKS, Fusion): dragged to the right it is a window and takes what lies wholly
 * inside; dragged to the left it is a crossing and takes what it touches.
 */
export interface Point {
  x: number;
  y: number;
}

export interface Frame {
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Dragged from right to left: takes what it touches. */
  crossing: boolean;
}

export function frameOf(start: Point, end: Point): Frame {
  return { left: Math.min(start.x, end.x), top: Math.min(start.y, end.y), right: Math.max(start.x, end.x), bottom: Math.max(start.y, end.y), crossing: end.x < start.x };
}

/** Whether the triangle and the frame have a point in common: no axis of either separates them. */
function touches(frame: Frame, a: Point, b: Point, c: Point): boolean {
  if (Math.min(a.x, b.x, c.x) > frame.right || Math.max(a.x, b.x, c.x) < frame.left) return false;
  if (Math.min(a.y, b.y, c.y) > frame.bottom || Math.max(a.y, b.y, c.y) < frame.top) return false;
  const corners = [[frame.left, frame.top], [frame.right, frame.top], [frame.left, frame.bottom], [frame.right, frame.bottom]] as const;
  return ([[a, b, c], [b, c, a], [c, a, b]] as const).every(([p, q, r]) => {
    const side = (x: number, y: number) => (q.y - p.y) * (x - p.x) - (q.x - p.x) * (y - p.y);
    const inner = side(r.x, r.y);
    return corners.some(([x, y]) => side(x, y) * inner >= 0);
  });
}

/**
 * Whether the frame takes a body, from its points on screen (null for one behind the camera) and its triangles (three
 * indices each): a window takes one wholly inside, so never one reaching behind the camera; a crossing takes one that
 * has a triangle in common with it, so not an L-shaped part by its empty corner.
 */
export function inFrame(frame: Frame, points: readonly (Point | null)[], triangles: ArrayLike<number>): boolean {
  if (!frame.crossing) return points.length > 0 && points.every((p) => p !== null && p.x >= frame.left && p.x <= frame.right && p.y >= frame.top && p.y <= frame.bottom);
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = [points[triangles[i] ?? -1], points[triangles[i + 1] ?? -1], points[triangles[i + 2] ?? -1]];
    if (a && b && c && touches(frame, a, b, c)) return true;
  }
  return false;
}
