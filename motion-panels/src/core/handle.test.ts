import type * as Motion from 'motion'
import { styleEffect } from 'motion'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AXES } from './axes'
import { VEIL_ATTRIBUTE } from './dom'
import type { Sorting } from './handle'
import { attachHandle, carriedItem, registerItem } from './handle'
import { reorder } from './reorder'
import { key, pointer, layOut } from './test-layout'

vi.mock('motion', async (original) => {
  const motion = await original<typeof Motion>()

  return { ...motion, styleEffect: vi.fn(motion.styleEffect) }
})

layOut()

const veil = () => document.querySelector(`[${VEIL_ATTRIBUTE}]`)

const frame = async () => {
  // oxlint-disable-next-line promise/avoid-new -- a frame comes with no promise of its own
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => resolve())
  })
}

/** Plain DOM: files (100) · fill (800) · outline (150), each movable panel with a handle. */
const mount = (sorting: () => Sorting | null) => {
  document.body.innerHTML = ''
  const root = document.createElement('div')
  root.dataset.group = ''
  const panels = new Map<string, HTMLElement>()
  const fill = document.createElement('div')
  fill.dataset.motionPanelsFill = ''
  const stops: (() => void)[] = []
  for (const [value, width] of [
    ['files', 100],
    ['outline', 150],
  ] as const) {
    const panel = document.createElement('div')
    panel.style.width = `${width}px`
    const handle = document.createElement('button')
    panel.append(handle)
    panels.set(value, panel)
    stops.push(
      registerItem(panel, () => value),
      attachHandle(handle, {
        axes: AXES.horizontal,
        item: () => panel,
        sorting,
        value: () => value,
      })
    )
  }
  const place = (order: string[]) => {
    const [first, last] = order.map((value) => panels.get(value)!)
    root.replaceChildren(first!, fill, last!)
  }
  place(['files', 'outline'])
  document.body.append(root)
  const handle = (value: string) => panels.get(value)!.querySelector('button')!

  return { fill, handle, panels, place, stops }
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('attachHandle', () => {
  it('does nothing without a group order', () => {
    const { handle } = mount(() => null)

    expect(key(handle('files'), 'ArrowRight').defaultPrevented).toBe(false)
    handle('files').dispatchEvent(pointer('pointerdown', 50))
    dispatchEvent(pointer('pointermove', 900))
    expect(veil()).toBeNull()
  })

  it('moves by key along the vertical axis too', () => {
    const onOrderChange = vi.fn()
    document.body.innerHTML = ''
    const handle = document.createElement('button')
    document.body.append(handle)
    attachHandle(handle, {
      axes: AXES.vertical,
      item: () => null,
      sorting: () => ({ onOrderChange, order: ['a', 'b', 'c'] }),
      value: () => 'b',
    })

    key(handle, 'ArrowRight')
    expect(onOrderChange).not.toHaveBeenCalled()
    key(handle, 'ArrowDown')
    expect(onOrderChange).toHaveBeenLastCalledWith(['a', 'c', 'b'])
    key(handle, 'ArrowUp')
    expect(onOrderChange).toHaveBeenLastCalledWith(['b', 'a', 'c'])
  })

  it('keeps the focus on the handle a framework blurs as it moves the panel', async () => {
    document.body.innerHTML = ''
    const handle = document.createElement('button')
    const other = document.createElement('button')
    document.body.append(handle, other)
    const onOrderChange = vi.fn(() => handle.blur())
    attachHandle(handle, {
      axes: AXES.horizontal,
      item: () => null,
      sorting: () => ({ onOrderChange, order: ['a', 'b'] }),
      value: () => 'a',
    })

    handle.focus()
    key(handle, 'ArrowRight')
    expect(document.activeElement).not.toBe(handle)
    await Promise.resolve()
    expect(document.activeElement).toBe(handle)

    // Focus the user moved elsewhere stays there.
    handle.focus()
    onOrderChange.mockImplementation(() => other.focus())
    key(handle, 'ArrowRight')
    expect(onOrderChange).toHaveBeenCalledTimes(2)
    await Promise.resolve()
    expect(document.activeElement).toBe(other)
  })

  it('keeps the carried panel under the pointer through a reorder trip', () => {
    let order = ['files', 'outline']
    const { handle, panels, place } = mount(() => ({
      onOrderChange: (next) => {
        order = next as string[]
      },
      order,
    }))
    const files = panels.get('files')!

    handle('files').dispatchEvent(pointer('pointerdown', 50))
    dispatchEvent(pointer('pointermove', 60))
    expect(carriedItem()?.element).toBe(files)
    expect(veil()).not.toBeNull()

    dispatchEvent(pointer('pointermove', 930))
    expect(order).toEqual(['outline', 'files'])

    // What an adapter does on the new order: measure, place, play.
    const before = reorder.measure(files.parentElement!, AXES.horizontal)
    place(order)
    const follow = vi.spyOn(carriedItem()!, 'follow')
    reorder.play(before, AXES.horizontal)
    expect(follow).toHaveBeenCalledTimes(1)

    dispatchEvent(pointer('pointerup', 930))
    expect(carriedItem()).toBeNull()
    expect(veil()).toBeNull()
  })

  it('lands an instant settle before a carry takes the panel up again', async () => {
    const order = ['files', 'outline']
    const sorting = () => ({
      onOrderChange: vi.fn(),
      order,
      transition: { duration: 0 },
    })
    const { handle, panels } = mount(sorting)
    const files = panels.get('files')!
    const carry = (to: number) => {
      handle('files').dispatchEvent(pointer('pointerdown', 50))
      dispatchEvent(pointer('pointermove', to))
    }
    carry(80)
    dispatchEvent(pointer('pointerup', 80))
    expect(files.style.zIndex).toBe('')

    carry(70)
    // Anything queued for the next frames has landed by now.
    await frame()
    await frame()
    // The carry still holds the panel: nothing queued lowered it or let go of its offset.
    expect(files.style.zIndex).toBe('1')
    dispatchEvent(pointer('pointerup', 70))
  })

  it('carries along the vertical axis', () => {
    document.body.innerHTML = ''
    const panel = document.createElement('div')
    const handle = document.createElement('button')
    panel.append(handle)
    document.body.append(panel)
    const stops = [
      registerItem(panel, () => 'a'),
      attachHandle(handle, {
        axes: AXES.vertical,
        item: () => panel,
        sorting: () => ({ onOrderChange: vi.fn(), order: ['a'] }),
        value: () => 'a',
      }),
    ]
    handle.dispatchEvent(pointer('pointerdown', 0, { clientY: 10 }))
    dispatchEvent(pointer('pointermove', 0, { clientY: 50 }))

    expect(styleEffect).toHaveBeenCalledWith(panel, { y: expect.anything() })
    dispatchEvent(pointer('pointerup', 0, { clientY: 50 }))
    for (const stop of stops) {
      stop()
    }
  })

  it('forgets a panel once it is unregistered and the handle detached', () => {
    const onOrderChange = vi.fn()
    const { handle, stops } = mount(() => ({
      onOrderChange,
      order: ['files', 'outline'],
    }))
    for (const stop of stops) {
      stop()
    }

    key(handle('files'), 'ArrowRight')
    handle('files').dispatchEvent(pointer('pointerdown', 50))
    dispatchEvent(pointer('pointermove', 990))
    expect(onOrderChange).not.toHaveBeenCalled()
    expect(veil()).toBeNull()
  })
})
