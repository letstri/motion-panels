import type { JSX } from '@solidjs/web'
import type { Transition } from 'motion'
import {
  children,
  createEffect,
  createSignal,
  omit,
  useContext,
} from 'solid-js'

import type { Orientation } from '../core'
import { createPanelGroup, reorder } from '../core'
import { DEV } from '../core/env'
import { emitter } from '../core/utils'
import type { GroupContextValue } from './internal'
import { GripContext, GroupContext } from './internal'

export type GroupProps<V = unknown> = Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  'children' | 'style'
> & {
  children?: JSX.Element
  onOrderChange?: (order: V[]) => void
  order?: V[]
  orientation?: Orientation
  /** Pass false and reordered children jump to their new place instead of travelling. */
  reorder?: boolean
  style?: JSX.CSSProperties
  transition?: Transition
}

const sameOrder = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((node, index) => node === b[index])

/**
 * Lays its panels out along one axis. Give it `order` and `onOrderChange` to
 * make the panels that carry a value movable; children placed in a new order
 * travel there.
 */
export const Group = <V,>(props: GroupProps<V>) => {
  const parent = useContext(GroupContext)
  // oxlint-disable-next-line solid/reactivity -- the orientation is read once: the axes never change under a mounted group
  const group = createPanelGroup(props.orientation)
  const { axes } = group
  const rest = omit(
    props,
    'children',
    'onOrderChange',
    'order',
    'orientation',
    'ref',
    'reorder',
    'style',
    'transition'
  )
  const [carrying, setCarrying] = createSignal(false, { ownedWrite: true })
  const relayout = emitter()
  let root: HTMLDivElement | undefined

  const sorting: GroupContextValue['sorting'] = () => {
    const { onOrderChange, order } = props

    return order === undefined || onOrderChange === undefined
      ? null
      : {
          carry: setCarrying,
          onOrderChange,
          order,
          transition: props.transition,
        }
  }

  createEffect(
    () => (props.order === undefined) !== (props.onOrderChange === undefined),
    (lopsided) => {
      if (DEV && lopsided) {
        console.warn(
          'Motion Panels: a group reorders only with both order and onOrderChange — one without the other moves nothing.'
        )
      }
    }
  )

  const context: GroupContextValue = {
    group,
    onRelayout: relayout.subscribe,
    sorting,
  }
  const resolved = children(() => (
    <GroupContext value={context}>
      <GripContext value={null}>{props.children}</GripContext>
    </GroupContext>
  ))

  let placed: unknown[] = []
  createEffect(
    () => {
      const nodes = resolved.toArray()
      if (sameOrder(nodes, placed)) {
        return null
      }
      const first = placed.length === 0
      placed = nodes
      // Compute runs before the children are placed: measure where they still are, so they travel from there.
      return !first && root && props.reorder !== false
        ? reorder.measure(root, axes)
        : new Map<Element, number>()
    },
    (before) => {
      if (before === null) {
        return
      }
      reorder.play(before, axes, props.transition)
      relayout.emit()
    }
  )

  return (
    <div
      {...rest}
      ref={(node: HTMLDivElement) => {
        root = node
        const { ref } = props
        if (typeof ref === 'function') {
          ;(ref as (node: HTMLDivElement) => void)(node)
        }
      }}
      style={{
        display: 'flex',
        'flex-direction': axes.direction,
        height: '100%',
        overflow: parent ? undefined : 'clip',
        'pointer-events': carrying() ? 'none' : undefined,
        width: '100%',
        ...props.style,
      }}
    >
      {resolved()}
    </div>
  )
}
