import { z } from 'zod';

const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const axis = z.enum(['x', 'y', 'z']);

/** Where the assistant says a size is: over the whole of a body or scan along an axis, or between two places on its surface. */
export const placeWishSchema = z.union([z.object({ of: z.string().trim().min(1).max(200), axis }).strict(), z.object({ of: z.string().trim().min(1).max(200), from: vec3, to: vec3 }).strict()]);
export type PlaceWishOf = z.infer<typeof placeWishSchema>;

/** Where the view found it on the surface (geometry's measurePlace.ts): the two points and the direction it is taken along. */
export const measurePlaceSchema = z
  .object({
    /** The name of the body, or the id of the scan. */
    on: z.string().max(200),
    scan: z.literal(true).optional(),
    from: vec3,
    to: vec3,
    along: vec3,
    /** Over the whole thing, so it ends with a change of its size. */
    axis: axis.optional(),
  })
  .strict();
export type MeasurePlaceOn = z.infer<typeof measurePlaceSchema>;
