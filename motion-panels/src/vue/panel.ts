import type { Transition } from 'motion'
import { animate } from 'motion'
import type {
  AllowedComponentProps,
  PropType,
  SlotsType,
  VNode,
  VNodeProps,
} from 'vue'
import {
  computed,
  defineComponent,
  h,
  inject,
  onBeforeUnmount,
  onMounted,
  onScopeDispose,
  onUpdated,
  provide,
  shallowRef,
  Transition as Presence,
  watch,
} from 'vue'

import type { PanelOptions, Size } from '../core'
import {
  coarsePointer,
  createPanel,
  edgeSize,
  pinSource,
  registerItem,
  timing,
} from '../core'
import type { Pose } from '../core/pose'
import { fromTo, showsContent } from '../core/pose'
import { GripKey, PinKey, px, useGroup, useStore } from './internal'
import { Edge } from './separator'

export type { Pose } from '../core/pose'

/**
 * `S` follows the size given: a number reports numbers, a percent string
 * reports percent strings, through `v-model:size` too.
 */
export interface SizedPanelProps<S extends Size = number> {
  /** The pose the content takes while the panel is open. */
  animate?: Pose
  collapsed?: boolean
  collapsedSize?: Size
  defaultSize?: S
  /** The pose the content leaves for as the panel collapses, `initial` by default. */
  exit?: Pose
  /** The pose the content enters from as the panel opens. */
  initial?: Pose | false
  keepMounted?: boolean
  maxSize?: Size
  minSize?: Size
  onFoldEnd?: () => void
  'onUpdate:collapsed'?: (collapsed: boolean) => void
  // oxlint-disable-next-line typescript/method-signature-style -- bivariant on purpose, as onUpdate:order
  'onUpdate:size'?(size: S): void
  overshoot?: boolean | number
  pin?: boolean
  size: S
  transition?: Transition
  value?: unknown
}

export interface FillPanelProps {
  pin?: boolean
  size?: undefined
  value?: unknown
}

export type PanelProps<S extends Size = number> =
  | FillPanelProps
  | SizedPanelProps<S>

const sizeType = [Number, String] as PropType<Size>
const poseType = Object as PropType<Pose>

const panelProps = {
  animate: poseType,
  collapsed: { type: Boolean, default: undefined },
  collapsedSize: sizeType,
  defaultSize: sizeType,
  exit: poseType,
  initial: { type: [Object, Boolean] as PropType<Pose | false> },
  keepMounted: { type: Boolean, default: true },
  maxSize: sizeType,
  minSize: sizeType,
  onFoldEnd: Function as PropType<() => void>,
  'onUpdate:collapsed': Function as PropType<(collapsed: boolean) => void>,
  'onUpdate:size': Function as PropType<(size: Size) => void>,
  overshoot: {
    type: [Boolean, Number] as PropType<boolean | number>,
    default: undefined,
  },
  pin: Boolean,
  size: sizeType,
  transition: Object as PropType<Transition>,
  // oxlint-disable-next-line unicorn/no-null -- null is how Vue takes a prop of any type
  value: { type: null as unknown as PropType<unknown>, default: undefined },
}

type Slots = SlotsType<{ default?: () => VNode[] }>

/** Registers the panel as a movable entry of the group order, and hands a Handle inside it what to carry. */
const useItem = (
  element: () => HTMLElement | undefined,
  value: () => unknown
) => {
  provide(GripKey, { item: () => element() ?? null, value })
  watch(
    [element, () => value() !== undefined],
    ([node, movable], _previous, onCleanup) => {
      if (node && movable) {
        onCleanup(registerItem(node, value))
      }
    },
    { flush: 'post', immediate: true }
  )
}

const FillPanel = defineComponent({
  name: 'MotionPanelsFill',
  inheritAttrs: false,
  props: panelProps,
  slots: Object as Slots,
  setup(props, { attrs, slots }) {
    const { group } = useGroup()
    const {
      axes: { cross, direction, extent },
      fill,
    } = group
    const slot = shallowRef<HTMLElement>()
    const inner = shallowRef<HTMLElement>()
    provide(PinKey, [...inject(PinKey, []), pinSource.fill(group)])
    useItem(
      () => slot.value,
      () => props.value
    )

    let detach: (() => void) | undefined
    onMounted(() => {
      if (slot.value) {
        detach = group.attachFill(slot.value)
      }
    })
    onBeforeUnmount(() => detach?.())

    const overflow = () => (fill.size.get() === '100%' ? 'visible' : 'clip')
    const stops = [
      fill.anchor.on('change', (anchor) => {
        if (props.pin && slot.value) {
          slot.value.style.justifyContent = anchor
        }
      }),
      fill.size.on('change', (room) => {
        if (props.pin && slot.value && inner.value) {
          slot.value.style.overflow = overflow()
          inner.value.style[extent] = px(room)
        }
      }),
    ]
    onScopeDispose(() => {
      for (const stop of stops) {
        stop()
      }
    })

    const box = { flex: 1, minHeight: 0, minWidth: 0 }

    return () =>
      props.pin
        ? h(
            'div',
            {
              'data-motion-panels-fill': '',
              ref: slot,
              style: {
                ...box,
                display: 'flex',
                flexDirection: direction,
                justifyContent: fill.anchor.get(),
                overflow: overflow(),
              },
            },
            [
              h(
                'div',
                {
                  ...attrs,
                  ref: inner,
                  style: [
                    attrs.style,
                    {
                      flexShrink: 0,
                      [cross]: '100%',
                      [extent]: px(fill.size.get()),
                    },
                  ],
                },
                slots.default?.()
              ),
            ]
          )
        : h(
            'div',
            {
              ...attrs,
              'data-motion-panels-fill': '',
              ref: slot,
              style: [box, attrs.style],
            },
            slots.default?.()
          )
  },
})

const SizedPanel = defineComponent({
  name: 'MotionPanelsSized',
  inheritAttrs: false,
  props: panelProps,
  slots: Object as Slots,
  setup(props, { attrs, slots }) {
    const { group, onRelayout } = useGroup()
    const { axes } = group
    const element = shallowRef<HTMLElement>()
    const content = shallowRef<HTMLElement>()

    const options = (): PanelOptions => ({
      collapsed: props.collapsed,
      collapsedSize: props.collapsedSize,
      defaultSize: props.defaultSize,
      maxSize: props.maxSize,
      minSize: props.minSize,
      onCollapsedChange: props['onUpdate:collapsed'],
      onFoldEnd: props.onFoldEnd,
      onSizeChange: props['onUpdate:size'],
      overshoot: props.overshoot,
      pin: props.pin,
      size: props.size ?? 0,
      transition: props.transition,
    })
    const panel = createPanel(group, options())
    const state = useStore(panel.subscribe, () => panel.state)
    const edge = useStore(coarsePointer.subscribe, edgeSize)
    provide(PinKey, [...inject(PinKey, []), pinSource.sized(panel, axes)])
    useItem(
      () => element.value,
      () => props.value
    )

    const closedPose = () =>
      props.exit ?? (props.initial === false ? undefined : props.initial)
    const present = computed(
      () =>
        showsContent(props.collapsed, props.collapsedSize) ||
        state.value.dragging ||
        (closedPose() === undefined && state.value.folding)
    )
    const openAtMount = present.value
    // Once open, the content stays mounted (keepMounted) and folds between its poses.
    const shown = shallowRef(present.value)
    watch(
      present,
      (open) => {
        if (open) {
          shown.value = true
        }
      },
      { flush: 'sync' }
    )
    const mounted = () => (props.keepMounted ? shown.value : present.value)

    let wasMounted = false
    const sync = () => {
      const now = mounted()
      panel.sync(options(), now && !wasMounted)
      wasMounted = now
    }

    let detach: (() => void) | undefined
    const stops = [
      panel.motion.size.on('change', (value) => {
        if (element.value) {
          element.value.style[axes.extent] = px(Math.abs(value))
        }
      }),
      panel.motion.content.on('change', (value) => {
        if (content.value) {
          content.value.style[axes.extent] = px(value)
        }
      }),
      onRelayout(sync),
    ]
    onMounted(() => {
      sync()
      if (element.value) {
        detach = panel.attach(element.value)
      }
    })
    onUpdated(sync)
    onBeforeUnmount(() => {
      detach?.()
      for (const stop of stops) {
        stop()
      }
    })
    onScopeDispose(() => panel.destroy())

    const fold = () => timing(props.transition)

    // keepMounted: the content mounts once and travels between its poses as the panel folds.
    let entered = false
    watch(
      [content, present],
      ([node, open], [previousNode, wasOpen]) => {
        if (!node || !props.keepMounted) {
          return
        }
        if (node !== previousNode) {
          if (!entered && openAtMount) {
            if (props.animate) {
              animate(node, props.animate, { duration: 0 })
            }
          } else if (props.animate) {
            animate(
              node,
              props.initial
                ? fromTo(props.initial, props.animate)
                : props.animate,
              fold()
            )
          }
          entered = true

          return
        }
        if (open !== wasOpen) {
          const pose = open ? props.animate : closedPose()
          if (pose) {
            animate(node, pose, fold())
          }
        }
      },
      { flush: 'post' }
    )

    // Without keepMounted: the content mounts on every open and leaves through its exit pose.
    const onEnter = (node: Element, done: () => void) => {
      // Content that mounts open takes its pose at once, as with keepMounted.
      const first = !entered && openAtMount
      entered = true
      if (!props.animate) {
        done()
      } else if (first) {
        animate(node, props.animate, { duration: 0, onComplete: done })
      } else {
        animate(
          node,
          props.initial ? fromTo(props.initial, props.animate) : props.animate,
          { ...fold(), onComplete: done }
        )
      }
    }
    const onLeave = (node: Element, done: () => void) => {
      const pose = closedPose()
      if (pose) {
        animate(node, pose, { ...fold(), onComplete: done })
      } else {
        done()
      }
    }

    return () => {
      const { bare, dragging, end, folding } = state.value
      const renderContent = () =>
        h(
          'div',
          {
            ...attrs,
            key: 'content',
            ref: content,
            style: [
              attrs.style,
              {
                flexShrink: 0,
                [axes.cross]: '100%',
                [axes.extent]: px(panel.motion.content.get()),
              },
            ],
          },
          slots.default?.()
        )
      const clipping = !!props.collapsed || dragging || folding

      return h(
        'div',
        {
          ref: element,
          style: {
            display: 'flex',
            flexDirection: axes.direction,
            flexShrink: 0,
            justifyContent: end ? 'flex-start' : 'flex-end',
            overflow: clipping ? 'clip' : 'visible',
            position: 'relative',
            [axes.extent]: px(Math.abs(panel.motion.size.get())),
          },
        },
        [
          props.keepMounted
            ? mounted()
              ? renderContent()
              : null
            : h(Presence, { appear: true, css: false, onEnter, onLeave }, () =>
                present.value ? renderContent() : null
              ),
          bare
            ? h(Edge, {
                end,
                own: panel,
                style: { [axes.extent]: px(edge.value) },
              })
            : null,
        ]
      )
    }
  },
})

const PanelImpl = defineComponent({
  name: 'MotionPanelsPanel',
  inheritAttrs: false,
  props: panelProps,
  slots: Object as Slots,
  setup(props, { attrs, slots }) {
    return () =>
      h(
        props.size === undefined ? FillPanel : SizedPanel,
        { ...props, ...attrs },
        slots
      )
  },
})

/**
 * Omit `size` and the panel fills what the others leave; give it one and it
 * resizes, folds and collapses. Generic over the size so `v-model:size` hands
 * back the form it was given.
 */
export const Panel = PanelImpl as unknown as new <S extends Size = number>(
  props: PanelProps<S>
) => {
  $props: PanelProps<S> & AllowedComponentProps & VNodeProps
  $slots: { default?: () => VNode[] }
}
