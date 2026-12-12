import type { SlotsType, VNode } from 'vue'
import { defineComponent, h, inject, shallowRef, watch } from 'vue'

import { attachHandle } from '../core'
import { GripKey, useGroup } from './internal'

/**
 * The grip that moves a panel. Inside a panel that carries a value, in a group
 * with an order, pressing it carries the panel along the axis and the arrow
 * keys move it a place at a time. Anywhere else it renders nothing.
 */
export const Handle = defineComponent({
  name: 'MotionPanelsHandle',
  inheritAttrs: false,
  slots: Object as SlotsType<{ default?: () => VNode[] }>,
  setup(_, { attrs, slots }) {
    const { group, sorting } = useGroup()
    const grip = inject(GripKey, null)
    const element = shallowRef<HTMLElement>()
    // The group a carry began in is the one to hand back its pointer events, even if it has stopped sorting since.
    let carrying: ((carrying: boolean) => void) | undefined
    const onCarry = (next: boolean) => {
      if (next) {
        carrying = sorting()?.carry
      }
      carrying?.(next)
      if (!next) {
        carrying = undefined
      }
    }

    watch(
      element,
      (node, _previous, onCleanup) => {
        if (node && grip) {
          onCleanup(
            attachHandle(node, {
              axes: group.axes,
              item: grip.item,
              onCarry,
              sorting,
              value: grip.value,
            })
          )
        }
      },
      { flush: 'post' }
    )

    return () => {
      const value = grip?.value()
      if (value === undefined || !sorting()) {
        return null
      }
      const named =
        typeof value === 'string' || typeof value === 'number'
          ? `Move ${value}`
          : 'Move panel'

      return h(
        'button',
        {
          'aria-label': named,
          type: 'button',
          ...attrs,
          ref: element,
          style: [{ cursor: 'grab', touchAction: 'none' }, attrs.style],
        },
        slots.default?.()
      )
    }
  },
})
