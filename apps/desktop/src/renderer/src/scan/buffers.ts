import type { ScanMesh } from '@partbuddy/geometry';

/** What a mesh is sent with to or from a worker, so it is not copied. */
export const buffersOf = ({ positions, index, colors }: ScanMesh): ArrayBuffer[] => [positions, index, ...(colors ? [colors] : [])].map(({ buffer }) => buffer as ArrayBuffer);
