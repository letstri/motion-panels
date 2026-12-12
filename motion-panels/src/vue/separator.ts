import type { PropType, SlotsType, VNode } from 'vue'
import { defineComponent, h, onBeforeUnmount, onMounted, shallowRef } from 'vue'

import type { PanelController } from '../core'
import { attachSeparator } from '../core'
import { useGroup } from './internal'

const grip = (own: boolean) =>
  defineComponent({
    name: own ? 'MotionPanelsEdge' : 'MotionPanelsSeparator',
    inheritAttrs: false,
    props: {
      end: { type: Boolean, default: undefined },
      own: { type: Object as PropType<PanelController>, default: undefined },
    },
    slots: Object as SlotsType<{ default?: () => VNode[] }>,
    setup(props, { attrs, slots }) {
      const { group } = useGroup()
      const { axes } = group
      const element = shallowRef<HTMLElement>()
      let detach: (() => void) | undefined

      onMounted(() => {
        if (element.value) {
          detach = attachSeparator(element.value, group, props.own)
        }
      })
      onBeforeUnmount(() => detach?.())

      return () => {
        const node = h(
          'div',
          {
            'aria-label': 'Resize panel',
            tabindex: 0,
            ...attrs,
            ref: element,
            role: 'separator',
            'aria-orientation': axes.separator,
            style: [
              { cursor: axes.cursor, flexShrink: 0, touchAction: 'none' },
              attrs.style,
            ],
          },
          slots.default?.()
        )
        const slot = {
          display: 'flex',
          flexDirection: axes.direction,
          justifyContent: 'center',
          [axes.extent]: 0,
        }

        return own
          ? h(
              'div',
              {
                style: {
                  ...slot,
                  position: 'absolute',
                  [`inset${axes.axis}${props.end ? 'End' : 'Start'}`]: 0,
                  [`inset${axes.crossAxis}`]: 0,
                },
              },
              [node]
            )
          : h(
              'div',
              {
                'data-motion-panels-separator': '',
                style: { ...slot, flex: 'none' },
              },
              [node]
            )
      }
    },
  })

/**
 * The grip between two panels. Attributes reach the grip element; it resizes
 * the sized panel beside it and keeps its aria-value attributes current.
 */
export const Separator = grip(false)

/** The drag area a panel with no separator beside it puts on its own edge. */
export const Edge = grip(true)
