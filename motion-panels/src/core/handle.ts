import type { MotionValue, Transition } from 'motion'
import { animate, motionValue, styleEffect } from 'motion'

import type { Axes } from './axes'
import { lockBody } from './dom'
import { timing } from './transition'
import { noop } from './utils'

const CARRY_THRESHOLD = 3

export interface Sorting {
  // oxlint-disable-next-line typescript/method-signature-style -- bivariant on purpose: a group of one value form still hands its order over
  onOrderChange(order: unknown[]): void
  order: unknown[]
  transition?: Transition
}

export interface HandleOptions {
  axes: Axes
  /** The panel element the handle carries. */
  item: () => HTMLElement | null
  /** Called as a carry starts and ends, so the group can take no pointer events meanwhile. */
  onCarry?: (carrying: boolean) => void
  /** The group order as the gesture reads it, null where the group has none. */
  sorting: () => Sorting | null
  /** The panel entry in the order. */
  value: () => unknown
}

// The movable panels of every group, so a carry can tell its neighbours apart from the filling panel and the separators.
const items = new WeakMap<Element, () => unknown>()

interface Lift {
  /** The settle under way, which a carry or a slide taking the lift over disowns. */
  settling?: object
  unbind: () => void
  x: MotionValue<number>
  zIndex: string
}

// The offset each lifted panel stands at, kept until it settles so a carry or a slide in flight picks up where it is.
const lifts = new WeakMap<HTMLElement, Lift>()

let carried: { element: HTMLElement; follow: () => void } | null = null

/** The panel under the pointer, which a reorder trip leaves to follow the pointer instead of sliding. */
export const carriedItem = () => carried

export const registerItem = (element: HTMLElement, value: () => unknown) => {
  items.set(element, value)

  return () => {
    if (items.get(element) === value) {
      items.delete(element)
    }
  }
}

// Raises the panel above its siblings and binds its offset along the axis, or takes over the lift a settle or a slide in flight left on it.
const lift = (element: HTMLElement, axes: Axes) => {
  let current = lifts.get(element)
  if (!current) {
    const x = motionValue(0)
    current = {
      unbind: styleEffect(element, { [axes.point]: x }),
      x,
      zIndex: element.style.zIndex,
    }
    lifts.set(element, current)
    element.style.zIndex = '1'
  }
  current.x.stop()
  current.settling = undefined

  return current.x
}

// Brings the offset back to rest, then lowers the panel and lets go of its style, unless a carry or a slide took the lift over meanwhile.
const settle = (element: HTMLElement, transition?: Transition) => {
  const current = lifts.get(element)
  if (!current) {
    return
  }
  const land = () => {
    current.unbind()
    element.style.zIndex = current.zIndex
    lifts.delete(element)
  }
  const timed = timing(transition)
  // An instant settle lands now: queued for the next frame, it would still land after a carry took the lift over.
  if (timed.duration === 0) {
    current.x.jump(0)
    land()

    return
  }
  const settling = {}
  current.settling = settling
  animate(current.x, 0, {
    ...timed,
    onComplete: () => {
      if (current.settling === settling) {
        land()
      }
    },
  })
}

/**
 * Slides a movable panel back to its place from `delta` away, through the
 * offset a carry moves it by, so grabbing it mid-slide takes it from where it
 * stands. False for an element that is not a movable panel.
 */
export const slideItem = (
  element: HTMLElement,
  delta: number,
  axes: Axes,
  transition?: Transition
) => {
  if (!items.has(element)) {
    return false
  }
  const x = lift(element, axes)
  x.jump(x.get() + delta)
  settle(element, transition)

  return true
}

// Layout positions, transforms left out: a neighbour mid-trip still sits where it is going.
const lead = (element: HTMLElement, axes: Axes) =>
  axes.point === 'x' ? element.offsetLeft : element.offsetTop

const length = (element: HTMLElement, axes: Axes) =>
  axes.point === 'x' ? element.offsetWidth : element.offsetHeight

const swap = (order: unknown[], a: unknown, b: unknown) => {
  const from = order.indexOf(a)
  const to = order.indexOf(b)
  if (from === -1 || to === -1) {
    return null
  }
  const next = [...order]
  next[from] = b
  next[to] = a

  return next
}

/**
 * Wires the grip that moves a panel: a pointer carries it along the group
 * axis, swapping it with the movable panel it passes the middle of, and the
 * arrow keys along the axis move it a place at a time. The order only ever
 * changes through `onOrderChange`: render the panels in the order it hands
 * back and a reorder trip slides the rest while the carried one stays under
 * the pointer. Returns the detach.
 */
export const attachHandle = (handle: HTMLElement, options: HandleOptions) => {
  const { axes } = options
  let press: { id: number; x: number; y: number } | null = null
  let stopCarry = noop
  let unwatch = noop

  const carry = (element: HTMLElement, sorting: Sorting, from: number) => {
    const x = lift(element, axes)
    const base = x.get()
    const start = lead(element, axes)
    let pointer = from
    let last = from
    let ended = false

    const follow = () => {
      x.jump(base + pointer - from - (lead(element, axes) - start))
    }

    const neighbour = (direction: number) => {
      const here = lead(element, axes)
      let best: HTMLElement | null = null
      for (const child of element.parentElement?.children ?? []) {
        if (
          child === element ||
          !(child instanceof HTMLElement) ||
          !items.has(child)
        ) {
          continue
        }
        const there = lead(child, axes)
        const ahead = direction > 0 ? there > here : there < here
        if (
          ahead &&
          (!best || Math.abs(there - here) < Math.abs(lead(best, axes) - here))
        ) {
          best = child
        }
      }

      return best
    }

    const reorder = (direction: number) => {
      const next = neighbour(direction)
      const value = next && items.get(next)
      if (!next || !value) {
        return
      }
      const min = lead(element, axes) + x.get()
      const max = min + length(element, axes)
      const middle = lead(next, axes) + length(next, axes) / 2
      if (direction > 0 ? max <= middle : min >= middle) {
        return
      }
      // Read afresh: the order the carry began with is stale after its first swap.
      const current = options.sorting()
      const order = current && swap(current.order, options.value(), value())
      if (current && order) {
        current.onOrderChange(order)
        // A framework that renders the new order in a microtask has the panel in its new place by now.
        queueMicrotask(() => carried?.element === element && follow())
      }
    }

    const end = () => {
      if (ended) {
        return
      }
      ended = true
      unlock()
      carried = null
      options.onCarry?.(false)
      settle(element, (options.sorting() ?? sorting).transition)
    }

    carried = { element, follow }
    const unlock = lockBody('grabbing', end)
    options.onCarry?.(true)

    return {
      end,
      move: (at: number) => {
        if (ended) {
          return
        }
        pointer = at
        follow()
        const direction = Math.sign(at - last)
        last = at
        if (direction !== 0) {
          reorder(direction)
        }
      },
    }
  }

  const release = () => {
    unwatch()
    unwatch = noop
    stopCarry()
    stopCarry = noop
    press = null
  }

  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || press || !options.sorting()) {
      return
    }
    press = { id: event.pointerId, x: event.clientX, y: event.clientY }
    let session: ReturnType<typeof carry> | null = null

    const onMove = (moved: PointerEvent) => {
      if (!press || moved.pointerId !== press.id) {
        return
      }
      if (!session) {
        const distance = Math.hypot(
          moved.clientX - press.x,
          moved.clientY - press.y
        )
        const element = options.item()
        const sorting = options.sorting()
        if (distance < CARRY_THRESHOLD || !element || !sorting) {
          return
        }
        session = carry(
          element,
          sorting,
          axes.point === 'x' ? press.x : press.y
        )
        stopCarry = session.end
      }
      session.move(axes.point === 'x' ? moved.clientX : moved.clientY)
    }
    const onUp = (ended: PointerEvent) => {
      if (press && ended.pointerId === press.id) {
        release()
      }
    }

    const watching = new AbortController()
    const { signal } = watching
    addEventListener('pointermove', onMove, { signal })
    addEventListener('pointerup', onUp, { signal })
    addEventListener('pointercancel', onUp, { signal })
    unwatch = () => watching.abort()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const sorting = options.sorting()
    const step =
      event.key === axes.grow ? 1 : event.key === axes.shrink ? -1 : 0
    if (!sorting || step === 0) {
      return
    }
    const rtl =
      axes.point === 'x' && getComputedStyle(handle).direction === 'rtl'
    const { order } = sorting
    const from = order.indexOf(options.value())
    const to = from + step * (rtl ? -1 : 1)
    if (from === -1 || to < 0 || to >= order.length) {
      return
    }
    event.preventDefault()
    const next = [...order]
    next.splice(to, 0, ...next.splice(from, 1))
    const focused = document.activeElement === handle
    sorting.onOrderChange(next)
    if (focused) {
      // Moving a node in the DOM blurs it, and only React puts the focus back: keep it on the handle so the next arrow carries on.
      const refocus = () => {
        const active = document.activeElement
        if (
          handle.isConnected &&
          active !== handle &&
          (active === null || active === document.body)
        ) {
          handle.focus({ preventScroll: true })
        }
      }
      queueMicrotask(refocus)
      requestAnimationFrame(refocus)
    }
  }

  handle.addEventListener('pointerdown', onPointerDown)
  handle.addEventListener('keydown', onKeyDown)

  return () => {
    handle.removeEventListener('pointerdown', onPointerDown)
    handle.removeEventListener('keydown', onKeyDown)
    release()
  }
}
