import type { JSX } from '@solidjs/web'
import type { Transition } from 'motion'
import { animate } from 'motion'
import type { Accessor } from 'solid-js'
import {
  createEffect,
  createMemo,
  createSignal,
  omit,
  onSettled,
  Show,
  untrack,
  useContext,
} from 'solid-js'

import type { PanelController, PanelOptions, Size } from '../core'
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
import { GripContext, PinContext, px, useGroup, useStore } from './internal'
import { Edge } from './separator'

export type { Pose } from '../core/pose'

type DivProps = Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  'children' | 'style'
> & {
  children?: JSX.Element
  style?: JSX.CSSProperties
}

/**
 * `S` follows the size given: a number reports numbers, a percent string
 * reports percent strings.
 */
export type SizedPanelProps<S extends Size = number> = DivProps & {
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
  onCollapsedChange?: (collapsed: boolean) => void
  onFoldEnd?: () => void
  onSizeChange?: (size: S) => void
  overshoot?: boolean | number
  pin?: boolean
  size: S
  transition?: Transition
  value?: unknown
}

export type FillPanelProps = DivProps & {
  pin?: boolean
  size?: undefined
  value?: unknown
}

export type PanelProps<S extends Size = number> =
  | FillPanelProps
  | SizedPanelProps<S>

export type AnyPanelProps =
  | FillPanelProps
  | SizedPanelProps
  | SizedPanelProps<`${number}%`>

const callRef = (ref: unknown, node: HTMLDivElement) => {
  if (typeof ref === 'function') {
    ;(ref as (node: HTMLDivElement) => void)(node)
  }
}

/** Hands a Handle inside the panel what to carry, and registers the panel as a movable entry of the group order. */
const useItem = (
  element: Accessor<HTMLElement | undefined>,
  value: () => unknown
) => {
  const grip = { item: () => element() ?? null, value }
  createEffect(
    () => [element(), value() !== undefined] as const,
    ([node, movable]) =>
      node && movable ? registerItem(node, value) : undefined
  )

  return grip
}

const FillPanel = (props: FillPanelProps) => {
  const { group } = useGroup()
  const {
    axes: { cross, direction, extent },
    fill,
  } = group
  const rest = omit(props, 'children', 'pin', 'ref', 'style', 'value')
  const sources = [...useContext(PinContext), pinSource.fill(group)]
  const [slot, setSlot] = createSignal<HTMLDivElement>()
  const grip = useItem(slot, () => props.value)
  let inner: HTMLDivElement | undefined

  const overflow = () => (fill.size.get() === '100%' ? 'visible' : 'clip')

  // Each branch of the pin builds its own slot: follow the one in the page.
  const follow = (node: HTMLDivElement) => {
    const stops = [
      group.attachFill(node),
      fill.anchor.on('change', (anchor) => {
        if (props.pin) {
          node.style.justifyContent = anchor
        }
      }),
      fill.size.on('change', (room) => {
        if (props.pin && inner) {
          node.style.overflow = overflow()
          inner.style[extent] = px(room)
        }
      }),
    ]

    return () => {
      for (const stop of stops) {
        stop()
      }
    }
  }
  createEffect(slot, (node) => (node ? follow(node) : undefined))

  const box = { flex: '1', 'min-height': '0', 'min-width': '0' }
  const content = () => (
    <GripContext value={grip}>
      <PinContext value={sources}>{props.children}</PinContext>
    </GripContext>
  )

  return (
    <Show
      when={props.pin}
      fallback={
        <div
          {...rest}
          data-motion-panels-fill=""
          ref={(node: HTMLDivElement) => {
            setSlot(node)
            callRef(props.ref, node)
          }}
          style={{ ...box, ...props.style }}
        >
          {content()}
        </div>
      }
    >
      <div
        data-motion-panels-fill=""
        ref={(node: HTMLDivElement) => setSlot(node)}
        style={{
          ...box,
          display: 'flex',
          'flex-direction': direction,
          'justify-content': fill.anchor.get(),
          overflow: overflow(),
        }}
      >
        <div
          {...rest}
          ref={(node: HTMLDivElement) => {
            inner = node
            callRef(props.ref, node)
          }}
          style={{
            ...props.style,
            'flex-shrink': '0',
            [cross]: '100%',
            [extent]: px(fill.size.get()),
          }}
        >
          {content()}
        </div>
      </div>
    </Show>
  )
}

const SizedPanel = <S extends Size>(props: SizedPanelProps<S>) => {
  const { group, onRelayout } = useGroup()
  const { axes } = group
  const rest = omit(
    props,
    'animate',
    'children',
    'collapsed',
    'collapsedSize',
    'defaultSize',
    'exit',
    'initial',
    'keepMounted',
    'maxSize',
    'minSize',
    'onCollapsedChange',
    'onFoldEnd',
    'onSizeChange',
    'overshoot',
    'pin',
    'ref',
    'size',
    'style',
    'transition',
    'value'
  )

  const options = (): PanelOptions<S> => ({
    collapsed: props.collapsed,
    collapsedSize: props.collapsedSize,
    defaultSize: props.defaultSize,
    maxSize: props.maxSize,
    minSize: props.minSize,
    onCollapsedChange: props.onCollapsedChange,
    onFoldEnd: props.onFoldEnd,
    onSizeChange: props.onSizeChange,
    overshoot: props.overshoot,
    pin: props.pin,
    size: props.size,
    transition: props.transition,
  })
  // Seeds the controller; every later change of the options reaches it through sync.
  let latest = untrack(options)
  const panel: PanelController<S> = createPanel(group, latest)
  const state = useStore(panel.subscribe, () => panel.state)
  const edge = useStore(coarsePointer.subscribe, edgeSize)
  const sources = [...useContext(PinContext), pinSource.sized(panel, axes)]
  const [element, setElement] = createSignal<HTMLDivElement>()
  const grip = useItem(element, () => props.value)
  let content: HTMLDivElement | undefined

  const keepMounted = () => props.keepMounted ?? true
  const closedPose = () =>
    props.exit ?? (props.initial === false ? undefined : props.initial)
  const present = createMemo(
    () =>
      showsContent(props.collapsed, props.collapsedSize) ||
      state().dragging ||
      (closedPose() === undefined && state().folding)
  )
  const openAtMount = untrack(present)
  // Once open, the content stays mounted (keepMounted) and folds between its poses.
  const shown = createMemo<boolean>((was) => !!was || present())
  /**
   * Without keepMounted, a close with an exit pose keeps the content until
   * the pose lands. Derived in the same pass as `present`, or the content
   * would unmount before an effect could hold it.
   */
  const [exits, setExits] = createSignal(0, { ownedWrite: true })
  const leaving = createMemo<{ keep: boolean; since: number }>((was) => {
    const done = exits()
    if (present()) {
      return { keep: true, since: done }
    }

    return {
      keep: !!was?.keep && closedPose() !== undefined && done === was.since,
      since: was?.since ?? done,
    }
  })
  const mounted = () => (keepMounted() ? shown() : leaving().keep)
  /**
   * Without keepMounted, every open mounts content of its own, as in Vue: a
   * reopen in the middle of an exit swaps the node part way to its exit pose
   * for a fresh one, instead of leaving it there.
   */
  const entry = createMemo<{ count: number; open: boolean }>((was) => {
    const open = present()
    const count = was?.count ?? 1
    const reopened = open && was !== undefined && !was.open && !keepMounted()

    return { count: reopened ? count + 1 : count, open }
  })
  const entries = createMemo(() => entry().count)

  let wasMounted = false
  const sync = (next: PanelOptions<S>, now: boolean) => {
    latest = next
    panel.sync(next, now && !wasMounted)
    wasMounted = now
  }

  onSettled(() => {
    const node = element()
    // Listening before the attach: a percentage size first resolves there.
    const stops: ((() => void) | undefined)[] = [
      panel.motion.size.on('change', (value) => {
        if (node) {
          node.style[axes.extent] = px(Math.abs(value))
        }
      }),
      panel.motion.content.on('change', (value) => {
        if (content) {
          content.style[axes.extent] = px(value)
        }
      }),
      // A panel carried across the filling one now resizes the other edge.
      onRelayout(() => sync(latest, untrack(mounted))),
    ]
    sync(latest, untrack(mounted))
    stops.push(node ? panel.attach(node) : undefined)

    return () => {
      for (const stop of stops) {
        stop?.()
      }
      panel.destroy()
    }
  })

  createEffect(
    () => [options(), mounted()] as const,
    ([next, now]) => sync(next, now),
    { defer: true }
  )

  const fold = () => timing(untrack(() => props.transition))

  // The content enters from its initial pose, except the first time a panel mounts open.
  let entered = false
  let fresh = false
  const enter = (node: HTMLDivElement) => {
    content = node
    // The fold that mounted the content is this entrance, not a pose change to play again.
    fresh = true
    queueMicrotask(() => {
      fresh = false
    })
    const { animate: open, initial } = untrack(() => ({
      animate: props.animate,
      initial: props.initial,
    }))
    const first = !entered && openAtMount
    entered = true
    // A ref runs before the element is attached: animate once it is in the page.
    queueMicrotask(() => {
      if (!open) {
        return
      }
      if (first) {
        animate(node, open, { duration: 0 })
      } else {
        animate(node, initial ? fromTo(initial, open) : open, fold())
      }
    })
  }

  createEffect(
    () => present(),
    (open) => {
      const node = content
      if (fresh || !node) {
        return
      }
      if (open) {
        const pose = untrack(() => props.animate)
        if (pose) {
          animate(node, pose, fold())
        }

        return
      }
      const pose = untrack(closedPose)
      if (!pose) {
        return
      }
      const close = untrack(exits)
      animate(node, pose, {
        ...fold(),
        // Only the exit of the close still under way lets the content go.
        onComplete: () => {
          if (!untrack(present) && untrack(exits) === close) {
            setExits(close + 1)
          }
        },
      })
    },
    { defer: true }
  )

  const clipping = () =>
    !!props.collapsed || state().dragging || state().folding

  return (
    <div
      ref={(node: HTMLDivElement) => setElement(node)}
      style={{
        display: 'flex',
        'flex-direction': axes.direction,
        'flex-shrink': '0',
        'justify-content': state().end ? 'flex-start' : 'flex-end',
        overflow: clipping() ? 'clip' : 'visible',
        position: 'relative',
        [axes.extent]: px(Math.abs(panel.motion.size.get())),
      }}
    >
      <Show when={mounted() ? entries() : undefined} keyed>
        <div
          {...rest}
          ref={(node: HTMLDivElement) => {
            enter(node)
            callRef(props.ref, node)
          }}
          style={{
            ...props.style,
            'flex-shrink': '0',
            [axes.cross]: '100%',
            [axes.extent]: px(panel.motion.content.get()),
          }}
        >
          <GripContext value={grip}>
            <PinContext value={sources}>{props.children}</PinContext>
          </GripContext>
        </div>
      </Show>
      <Show when={state().bare}>
        <Edge
          end={state().end}
          own={panel}
          style={{ [axes.extent]: px(edge()) }}
        />
      </Show>
    </div>
  )
}

/**
 * Omit `size` and the panel fills what the others leave; give it one and it
 * resizes, folds and collapses. Overloads, as in the React adapter, so a
 * wrapper still reports the size form it was given.
 */
export const Panel = ((props: PanelProps<Size>) => (
  <Show
    when={props.size !== undefined}
    fallback={<FillPanel {...(props as FillPanelProps)} />}
  >
    <SizedPanel {...(props as SizedPanelProps<Size>)} />
  </Show>
)) as {
  <S extends Size>(props: SizedPanelProps<S>): JSX.Element
  (props: AnyPanelProps): JSX.Element
}
