import type { SlotsType, VNode } from 'vue'
import {
  defineComponent,
  h,
  inject,
  onBeforeUnmount,
  onMounted,
  shallowRef,
} from 'vue'

import { attachPin } from '../core'
import { PinKey } from './internal'

/**
 * A div that holds still while a panel around it drags or folds, so what it
 * wraps lays out at the start and end of the motion instead of on every frame.
 */
export const Pin = defineComponent({
  name: 'MotionPanelsPin',
  slots: Object as SlotsType<{ default?: () => VNode[] }>,
  setup(_, { slots }) {
    const sources = inject(PinKey, [])
    const element = shallowRef<HTMLElement>()
    let detach: (() => void) | undefined

    onMounted(() => {
      if (element.value) {
        detach = attachPin(element.value, sources)
      }
    })
    onBeforeUnmount(() => detach?.())

    return () => h('div', { ref: element }, slots.default?.())
  },
})
