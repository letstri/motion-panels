import type { Transition } from 'motion'
import type {
  AllowedComponentProps,
  PropType,
  SlotsType,
  VNode,
  VNodeProps,
} from 'vue'
import {
  defineComponent,
  Fragment,
  h,
  inject,
  onUpdated,
  provide,
  shallowRef,
  watchEffect,
} from 'vue'

import type { Orientation } from '../core'
import { createPanelGroup, reorder } from '../core'
import { DEV } from '../core/env'
import { emitter } from '../core/utils'
import type { GroupContext } from './internal'
import { GripKey, GroupKey } from './internal'

export interface GroupProps<V = unknown> {
  // oxlint-disable-next-line typescript/method-signature-style -- bivariant on purpose: a handler typed for the value form still binds where V is not inferred
  'onUpdate:order'?(order: V[]): void
  order?: V[]
  orientation?: Orientation
  /** Pass false and reordered children jump to their new place instead of travelling. */
  reorder?: boolean
  transition?: Transition
}

// Kept as they are and compared by identity: a key may be a symbol, which no string takes.
const childKeys = (nodes: VNode[] | undefined): unknown[] => {
  const walk = (node: VNode): unknown[] =>
    node.type === Fragment && Array.isArray(node.children)
      ? (node.children as VNode[]).flatMap(walk)
      : [node.key]

  return (nodes ?? []).flatMap(walk)
}

const sameKeys = (a: unknown[], b: unknown[]) =>
  a.length === b.length && a.every((key, index) => key === b[index])

const GroupImpl = defineComponent({
  name: 'MotionPanelsGroup',
  inheritAttrs: false,
  props: {
    // Declared as a prop, not an emit, so the group can tell whether v-model:order is bound.
    // oxlint-disable-next-line vue/prop-name-casing, vue/require-default-prop -- the listener v-model:order binds, absent when unbound
    'onUpdate:order': Function as PropType<(order: unknown[]) => void>,
    order: { type: Array as PropType<unknown[]>, default: undefined },
    orientation: {
      type: String as PropType<Orientation>,
      default: 'horizontal',
    },
    reorder: { type: Boolean, default: true },
    // oxlint-disable-next-line vue/require-default-prop -- undefined is the house curve
    transition: Object as PropType<Transition>,
  },
  slots: Object as SlotsType<{ default?: () => VNode[] }>,
  setup(props, { attrs, slots }) {
    const parent = inject(GroupKey, null)
    const group = createPanelGroup(props.orientation)
    const { axes } = group
    const root = shallowRef<HTMLElement>()
    const carrying = shallowRef(false)
    const relayout = emitter()

    const sorting: GroupContext['sorting'] = () => {
      const { order } = props
      const onOrderChange = props['onUpdate:order']

      return order === undefined || onOrderChange === undefined
        ? null
        : {
            carry: (next: boolean) => {
              carrying.value = next
            },
            onOrderChange,
            order,
            transition: props.transition,
          }
    }

    provide(GroupKey, { group, onRelayout: relayout.subscribe, sorting })
    provide(GripKey, null)

    watchEffect(() => {
      if (
        DEV &&
        (props.order === undefined) !== (props['onUpdate:order'] === undefined)
      ) {
        console.warn(
          'Motion Panels: a group reorders only with both order and v-model:order (onUpdate:order) — one without the other moves nothing.'
        )
      }
    })

    let keys: unknown[] = []
    let before: Map<Element, number> | null = null

    onUpdated(() => {
      const boxes = before
      before = null
      if (boxes) {
        reorder.play(boxes, axes, props.transition)
      }
      // A panel carried across the filling one now resizes the other edge.
      relayout.emit()
    })

    return () => {
      const children = slots.default?.()
      const next = childKeys(children)
      // Read while the DOM still holds the old order, so the panels travel from where they were.
      if (!sameKeys(next, keys) && root.value && props.reorder) {
        before = reorder.measure(root.value, axes)
      }
      keys = next

      return h(
        'div',
        {
          ...attrs,
          ref: root,
          style: [
            {
              display: 'flex',
              flexDirection: axes.direction,
              height: '100%',
              overflow: parent ? undefined : 'clip',
              pointerEvents: carrying.value ? 'none' : undefined,
              width: '100%',
            },
            attrs.style,
          ],
        },
        children
      )
    }
  },
})

/**
 * Lays its panels out along one axis. Bind `v-model:order` to make the panels
 * that carry a value movable; reordered children travel to their new place.
 */
export const Group = GroupImpl as unknown as new <V = unknown>(
  props: GroupProps<V>
) => {
  $props: GroupProps<V> & AllowedComponentProps & VNodeProps
  $slots: { default?: () => VNode[] }
}
