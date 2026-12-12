import type { Transition } from 'motion'
import { animate } from 'motion'

import type { Axes } from './axes'
import { FILL_ATTRIBUTE, SEPARATOR_ATTRIBUTE } from './dom'
import { carriedItem, slideItem } from './handle'
import { timing } from './transition'

export const reorder = {
  measure: (root: HTMLElement, axes: Axes) =>
    new Map(
      [...root.children].map(
        (child) => [child, child.getBoundingClientRect()[axes.edge]] as const
      )
    ),
  play: (before: Map<Element, number>, axes: Axes, transition?: Transition) => {
    const carried = carriedItem()
    for (const [child, from] of before) {
      if (!(child instanceof HTMLElement) || !child.isConnected) {
        continue
      }
      // The panel under the pointer stays there instead of sliding.
      if (child === carried?.element) {
        carried.follow()
        continue
      }
      const delta = from - child.getBoundingClientRect()[axes.edge]
      if (delta === 0 || slideItem(child, delta, axes, transition)) {
        continue
      }
      const lift =
        !child.hasAttribute(FILL_ATTRIBUTE) &&
        !child.hasAttribute(SEPARATOR_ATTRIBUTE)
      if (lift) {
        child.style.zIndex = '1'
      }
      animate(
        child,
        { [axes.point]: [delta, 0] },
        {
          ...timing(transition),
          onComplete: () => {
            if (lift) {
              child.style.zIndex = ''
            }
          },
        }
      )
    }
  },
}
