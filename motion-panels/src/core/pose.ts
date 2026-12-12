import type { DOMKeyframesDefinition } from 'motion'

import type { Size } from './panel'

/** What the content of a folding panel animates between, for the adapters without motion components. */
export type Pose = DOMKeyframesDefinition

/** A panel collapsed to a size of its own still shows its content there. */
export const showsContent = (collapsed?: boolean, collapsedSize?: Size) =>
  !collapsed ||
  (typeof collapsedSize === 'string'
    ? Number(collapsedSize.slice(0, -1)) > 0
    : (collapsedSize ?? 0) > 0)

/** Keyframes that start at `from` wherever it names a value, and end at `to`. */
export const fromTo = (from: Pose | undefined, to: Pose): Pose =>
  Object.fromEntries(
    Object.entries(to).map(([key, value]) => {
      const named = (from as Record<string, unknown> | undefined)?.[key]
      // Keyframes as a start begin from where they come to rest.
      const start = Array.isArray(named) ? named.at(-1) : named

      return [
        key,
        start === undefined || Array.isArray(value) ? value : [start, value],
      ]
    })
  ) as Pose
