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

/**
 * Whether a body's outline on screen (its projected points, null for one behind the camera) is taken by the frame: a
 * body reaching behind the camera is never wholly inside.
 * shortcut: the outline is the box around the projected points, so a crossing frame may take an L-shaped body in its
 * empty corner; testing the frame against the triangles would be exact if that is ever asked for.
 */
export function inFrame(frame: Frame, projected: readonly (Point | null)[]): boolean {
  const corners = projected.filter((corner): corner is Point => corner !== null);
  if (corners.length === 0 || (!frame.crossing && corners.length < projected.length)) return false;
  const xs = corners.map((corner) => corner.x);
  const ys = corners.map((corner) => corner.y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return frame.crossing
    ? left <= frame.right && right >= frame.left && top <= frame.bottom && bottom >= frame.top
    : left >= frame.left && right <= frame.right && top >= frame.top && bottom <= frame.bottom;
}
