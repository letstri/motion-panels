import type { JSX } from '@solidjs/web'
import { render } from '@solidjs/web'
import type * as Motion from 'motion'
import { animate, isMotionValue } from 'motion'
import { createSignal, Errored, flush, For } from 'solid-js'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { VEIL_ATTRIBUTE } from '../core/dom'
import { all, FILL, key, pointer, query, layOut } from '../core/test-layout'
import { noop } from '../core/utils'
import type { Size } from './index'
import { Group, Handle, Panel, Pin, Separator } from './index'

vi.mock('motion', async (original) => {
  const motion = await original<typeof Motion>()

  return { ...motion, animate: vi.fn(motion.animate) }
})

layOut()

const roots: (() => void)[] = []

/** Applies the queued writes and lets the components settle. */
const settle = async () => {
  flush()
  await Promise.resolve()
  flush()
  await Promise.resolve()
  flush()
}

const mount = async (app: () => JSX.Element) => {
  const container = document.createElement('div')
  document.body.append(container)
  const dispose = render(app, container)
  roots.push(() => {
    dispose()
    container.remove()
  })
  await settle()

  return container
}

afterEach(() => {
  for (const cleanup of roots.splice(0)) {
    cleanup()
  }
  vi.restoreAllMocks()
  vi.mocked(animate).mockClear()
})

const veil = () => document.querySelector(`[${VEIL_ATTRIBUTE}]`)

/** A split: a sized panel, a separator, and the filling panel. */
const split = async (
  setup: {
    onFoldEnd?: () => void
    panel?: Record<string, unknown>
    separator?: boolean
  } = {}
) => {
  const [size, setSize] = createSignal<Size>(
    (setup.panel?.size as Size | undefined) ?? 200
  )
  const [collapsed, setCollapsed] = createSignal(
    Boolean(setup.panel?.collapsed)
  )
  const onSize = vi.fn((next: Size) => setSize(next))
  const onCollapsed = vi.fn((next: boolean) => setCollapsed(next))
  const container = await mount(() => (
    <Group data-group="">
      <Panel
        class="sized"
        onFoldEnd={setup.onFoldEnd}
        {...setup.panel}
        collapsed={collapsed()}
        size={size()}
        onCollapsedChange={onCollapsed}
        onSizeChange={onSize}
      >
        <span class="body">files</span>
      </Panel>
      {setup.separator === false ? undefined : <Separator class="grip" />}
      <Panel class="fill" style={{ width: `${FILL}px` }}>
        editor
      </Panel>
    </Group>
  ))

  return {
    container,
    content: () => query(container, '.sized'),
    grip: () => query(container, '[role=separator]'),
    onCollapsed,
    onSize,
    setCollapsed: async (next: boolean) => {
      setCollapsed(next)
      await settle()
    },
    slot: () => query(container, '.sized').parentElement!,
  }
}

describe('Group', () => {
  it('lays the panels out along its axis and clips only at the top', async () => {
    const container = await mount(() => (
      <Group class="outer" orientation="vertical">
        <Panel>
          <Group class="inner">
            <Panel />
          </Group>
        </Panel>
      </Group>
    ))
    const outer = query(container, '.outer')
    const inner = query(container, '.inner')

    expect(outer.style.display).toBe('flex')
    expect(outer.style.flexDirection).toBe('column')
    expect(outer.style.overflow).toBe('clip')
    expect(inner.style.flexDirection).toBe('row')
    expect(inner.style.overflow).toBe('')
  })

  it('warns when the order comes without its listener', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(noop)
    await mount(() => <Group order={['a']} />)

    expect(
      warn.mock.calls.some(([message]) =>
        String(message).includes('onOrderChange')
      )
    ).toBe(true)
  })

  it('throws for a panel outside a group', async () => {
    const container = await mount(() => (
      <Errored fallback={(error) => <p class="error">{String(error())}</p>}>
        <Panel />
      </Errored>
    ))

    expect(query(container, '.error').textContent).toContain(
      'must be inside a Group'
    )
  })
})

describe('Panel', () => {
  it('sizes its box and its content, and marks the filling panel', async () => {
    const { container, content, slot } = await split()

    expect(slot().style.width).toBe('200px')
    expect(slot().style.flexShrink).toBe('0')
    expect(content().style.width).toBe('200px')
    expect(content().style.height).toBe('100%')
    expect(
      query(container, '.fill').dataset.motionPanelsFill !== undefined
    ).toBe(true)
    expect(query(container, '.body').textContent).toBe('files')
  })

  it('puts a drag edge on a panel with no separator beside it', async () => {
    const bare = await split({ separator: false })
    const edge = bare.grip()

    expect(edge).not.toBeNull()
    expect(edge.style.width).toBe('8px')
    expect(edge.parentElement?.style.position).toBe('absolute')
    expect(edge.parentElement?.style.insetInlineEnd).toMatch(/^0(?:px)?$/u)

    const framed = await split()
    expect(all(framed.container, '[role=separator]')).toHaveLength(1)
    expect(
      framed.grip().parentElement?.dataset.motionPanelsSeparator !== undefined
    ).toBe(true)
  })

  it('resizes by key and follows the size it is handed back', async () => {
    const onFoldEnd = vi.fn()
    const { grip, onSize, slot } = await split({ onFoldEnd })

    const event = key(grip(), 'ArrowRight')
    expect(event.defaultPrevented).toBe(true)
    expect(onSize).toHaveBeenLastCalledWith(210)
    await settle()
    key(grip(), 'ArrowLeft', { shiftKey: true })
    expect(onSize).toHaveBeenLastCalledWith(160)
    await settle()

    await vi.waitFor(() => expect(onFoldEnd).toHaveBeenCalled())
    expect(slot().style.width).toBe('160px')
    expect(grip().getAttribute('aria-valuenow')).toBe('160')
  })

  it('drags through the separator and reports the clamped size once', async () => {
    const { grip, onSize, slot } = await split({ panel: { maxSize: 400 } })

    grip().dispatchEvent(pointer('pointerdown', 0))
    grip().dispatchEvent(pointer('pointermove', 100))
    await settle()
    expect(slot().style.width).toBe('300px')
    expect(slot().style.overflow).toBe('clip')
    expect(grip().dataset.resizing !== undefined).toBe(true)

    grip().dispatchEvent(pointer('pointermove', 600))
    grip().dispatchEvent(pointer('pointerup', 600))
    await settle()

    expect(onSize).toHaveBeenCalledTimes(1)
    expect(onSize).toHaveBeenCalledWith(400)
    expect(grip().getAttribute('aria-valuemax')).toBe('400')
    expect(grip().dataset.resizing !== undefined).toBe(false)
  })

  it('reports a percentage for a percentage size', async () => {
    const { content, grip, onSize, slot } = await split({
      panel: { size: '20%' },
    })

    expect(slot().style.width).toBe('200px')
    expect(content().style.width).toBe('200px')
    key(grip(), 'ArrowRight')
    expect(onSize).toHaveBeenLastCalledWith('21%')
  })

  it('collapses with Enter and by dragging below half its minimum', async () => {
    const { grip, onCollapsed, slot } = await split({
      panel: { minSize: 120, transition: { duration: 0.01 } },
    })

    key(grip(), 'Enter')
    expect(onCollapsed).toHaveBeenLastCalledWith(true)
    await settle()
    await vi.waitFor(() => expect(slot().style.width).toBe('0px'))
    key(grip(), 'Enter')
    expect(onCollapsed).toHaveBeenLastCalledWith(false)
    await settle()

    grip().dispatchEvent(pointer('pointerdown', 0))
    grip().dispatchEvent(pointer('pointermove', -150))
    expect(onCollapsed).toHaveBeenLastCalledWith(true)
    grip().dispatchEvent(pointer('pointerup', -150))
  })

  it('leaves Enter alone without onCollapsedChange', async () => {
    const container = await mount(() => (
      <Group data-group="">
        <Panel size={200} />
        <Separator />
        <Panel style={{ width: `${FILL}px` }} />
      </Group>
    ))

    expect(
      key(query(container, '[role=separator]'), 'Enter').defaultPrevented
    ).toBe(false)
  })

  it('mounts nothing until first open, then keeps the content mounted', async () => {
    const { container, content, setCollapsed } = await split({
      panel: {
        animate: { opacity: 1 },
        collapsed: true,
        initial: { opacity: 0 },
      },
    })
    expect(content()).toBeNull()

    await setCollapsed(false)
    expect(content()).not.toBeNull()
    expect(animate).toHaveBeenCalledWith(
      content(),
      { opacity: [0, 1] },
      expect.anything()
    )

    await setCollapsed(true)
    expect(query(container, '.body')).not.toBeNull()
    expect(animate).toHaveBeenLastCalledWith(
      content(),
      { opacity: 0 },
      expect.anything()
    )
  })

  it('skips the entrance of a panel that mounts open', async () => {
    const { content } = await split({
      panel: { animate: { opacity: 1 }, initial: { opacity: 0 } },
    })

    expect(animate).toHaveBeenCalledWith(
      content(),
      { opacity: 1 },
      { duration: 0 }
    )
  })

  it('unmounts on every close without keepMounted', async () => {
    const { content, setCollapsed } = await split({
      panel: {
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        keepMounted: false,
        transition: { duration: 0.01 },
      },
    })
    const open = content()
    expect(open).not.toBeNull()

    await setCollapsed(true)
    // The same node stays and plays its exit pose, instead of mounting anew.
    expect(content()).toBe(open)
    expect(animate).toHaveBeenCalledWith(
      open,
      { opacity: 0 },
      expect.anything()
    )
    expect(content()).not.toBeNull()
    await vi.waitFor(async () => {
      await settle()
      expect(content()).toBeNull()
    })

    await setCollapsed(false)
    expect(content()).not.toBeNull()
  })

  it('mounts fresh content on a reopen in the middle of an exit', async () => {
    const { content, setCollapsed } = await split({
      panel: {
        exit: { opacity: 0 },
        keepMounted: false,
        transition: { duration: 0.2 },
      },
    })
    const open = content()

    await setCollapsed(true)
    expect(content()).toBe(open)
    await setCollapsed(false)

    // Without an open pose to go back to, the half-faded node makes way for a fresh one.
    expect(content()).not.toBeNull()
    expect(content()).not.toBe(open)
    expect(content()?.style.opacity).toBe('')
  })

  it('keeps a rail of content collapsed to a size of its own', async () => {
    const { content, setCollapsed, slot } = await split({
      panel: { collapsedSize: 48, transition: { duration: 0.01 } },
    })
    await setCollapsed(true)

    await vi.waitFor(() => expect(slot().style.width).toBe('48px'))
    await vi.waitFor(() => expect(content().style.width).toBe('48px'))
  })

  it('pins the filling panel at the room it had while a panel drags', async () => {
    const container = await mount(() => (
      <Group data-group="">
        <Panel size={200} onSizeChange={vi.fn()} />
        <Separator />
        <Panel class="fill" pin>
          editor
        </Panel>
      </Group>
    ))
    const inner = query(container, '.fill')
    const outer = inner.parentElement!
    expect(outer.dataset.motionPanelsFill !== undefined).toBe(true)
    expect(inner.style.width).toBe('100%')

    outer.style.width = `${FILL}px`
    const grip = query(container, '[role=separator]')
    grip.dispatchEvent(pointer('pointerdown', 0))
    grip.dispatchEvent(pointer('pointermove', 50))

    expect(inner.style.width).toBe(`${FILL}px`)
    expect(outer.style.overflow).toBe('clip')
    grip.dispatchEvent(pointer('pointerup', 50))
    // The size was not taken, so the panel folds back first.
    await vi.waitFor(() => expect(inner.style.width).toBe('100%'))
    expect(outer.style.overflow).toBe('visible')
  })

  it('pins the filling panel once pin turns on after mount', async () => {
    const [pinned, setPinned] = createSignal(false)
    const container = await mount(() => (
      <Group data-group="">
        <Panel size={200} onSizeChange={vi.fn()} />
        <Separator />
        <Panel class="fill" pin={pinned()}>
          editor
        </Panel>
      </Group>
    ))
    setPinned(true)
    await settle()
    const inner = query(container, '.fill')
    const outer = inner.parentElement!
    expect(outer.dataset.motionPanelsFill !== undefined).toBe(true)

    outer.style.width = `${FILL}px`
    const grip = query(container, '[role=separator]')
    grip.dispatchEvent(pointer('pointerdown', 0))
    grip.dispatchEvent(pointer('pointermove', 50))

    expect(inner.style.width).toBe(`${FILL}px`)
    expect(outer.style.overflow).toBe('clip')
    grip.dispatchEvent(pointer('pointerup', 50))
    await vi.waitFor(() => expect(inner.style.width).toBe('100%'))
  })

  it('releases everything on unmount', async () => {
    const { grip } = await split()
    grip().dispatchEvent(pointer('pointerdown', 0))
    grip().dispatchEvent(pointer('pointermove', 50))
    expect(veil()).not.toBeNull()

    for (const cleanup of roots.splice(0)) {
      cleanup()
    }

    expect(veil()).toBeNull()
  })
})

describe('Pin', () => {
  it('holds its box while a panel around it drags', async () => {
    const container = await mount(() => (
      <Group data-group="">
        <Panel size={200} onSizeChange={vi.fn()}>
          <Pin class="pinned">heavy</Pin>
        </Panel>
        <Separator />
        <Panel style={{ width: `${FILL}px` }} />
      </Group>
    ))
    const pinned = query(container, '.pinned')
    pinned.style.width = '200px'
    const grip = query(container, '[role=separator]')

    grip.dispatchEvent(pointer('pointerdown', 0))
    grip.dispatchEvent(pointer('pointermove', 50))
    expect(pinned.style.minWidth).not.toBe('')
    grip.dispatchEvent(pointer('pointerup', 50))
    await vi.waitFor(() => expect(pinned.style.minWidth).toBe(''))
  })
})

/** The reorder demo: two movable panels flanking the filling one, 100 and 150 wide. */
const SIDES: Record<string, number> = { files: 100, outline: 150 }

const sortable = async (
  setup: {
    onOrderChange?: (order: string[]) => void
    reorder?: boolean
    rtl?: boolean
  } = {}
) => {
  const [order, setOrder] = createSignal(['files', 'outline'])
  const [sorted, setSorted] = createSignal(true)
  const onOrderChange = vi.fn((next: string[]) => {
    setup.onOrderChange?.(next)
    setOrder(next)
  })
  // Each entry keeps its node as the order changes, so a panel moves instead of mounting anew.
  const layout = () => [order()[0], 'a', 'fill', 'b', order()[1]] as string[]
  const container = await mount(() => (
    <Group
      data-group=""
      order={sorted() ? order() : undefined}
      onOrderChange={sorted() ? onOrderChange : undefined}
      reorder={setup.reorder}
    >
      <For each={layout()}>
        {(entry) =>
          entry === 'fill' ? (
            <Panel class="fill" />
          ) : entry === 'a' || entry === 'b' ? (
            <Separator />
          ) : (
            <Panel
              class={entry}
              size={SIDES[entry] ?? 100}
              onSizeChange={vi.fn()}
              value={entry}
            >
              <Handle style={setup.rtl ? { direction: 'rtl' } : undefined}>
                {entry}
              </Handle>
            </Panel>
          )
        }
      </For>
    </Group>
  ))
  const handle = (value: string) =>
    query(container, `button[aria-label="Move ${value}"]`)
  const slot = (value: string) => query(container, `.${value}`).parentElement!

  return { container, handle, onOrderChange, order, setSorted, slot }
}

describe('Handle', () => {
  it('renders nothing without a group order or a panel value', async () => {
    const container = await mount(() => (
      <Group>
        <Panel size={100} value="files">
          <Handle />
        </Panel>
        <Panel>
          <Handle />
        </Panel>
      </Group>
    ))

    expect(all(container, 'button')).toHaveLength(0)
  })

  it('labels itself with the panel value', async () => {
    const { container } = await sortable()

    expect(
      all(container, 'button').map((button) =>
        button.getAttribute('aria-label')
      )
    ).toEqual(['Move files', 'Move outline'])
    expect(container.querySelector('button')?.type).toBe('button')
  })

  it('carries a panel past its neighbour along the group axis', async () => {
    const { handle, onOrderChange, order } = await sortable()
    const event = key(handle('files'), 'ArrowRight')

    expect(onOrderChange).toHaveBeenCalledWith(['outline', 'files'])
    expect(event.defaultPrevented).toBe(true)
    await settle()
    expect(order()).toEqual(['outline', 'files'])
  })

  it('turns the keys round in an RTL row', async () => {
    const { handle, onOrderChange } = await sortable({ rtl: true })
    key(handle('outline'), 'ArrowRight')

    expect(onOrderChange).toHaveBeenCalledWith(['outline', 'files'])
  })

  it('stays put at the end of the order and off the axis', async () => {
    const { handle, onOrderChange } = await sortable()
    const edge = key(handle('outline'), 'ArrowRight')
    const across = key(handle('files'), 'ArrowDown')

    expect(onOrderChange).not.toHaveBeenCalled()
    expect(edge.defaultPrevented).toBe(false)
    expect(across.defaultPrevented).toBe(false)
  })

  it('moves the panel across the filling one and resizes the other edge', async () => {
    const { container, handle, slot } = await sortable()
    expect(slot('files').style.justifyContent).toBe('flex-start')

    handle('files').focus()
    key(handle('files'), 'ArrowRight')
    await settle()

    const children = [...query(container, '[data-group]').children]
    expect(children.indexOf(slot('files'))).toBe(4)
    expect(slot('files').style.justifyContent).toBe('flex-end')
    expect(slot('outline').style.justifyContent).toBe('flex-start')
    expect(document.activeElement).toBe(handle('files'))
    expect(
      all(container, '[role=separator]').map((grip) =>
        grip.getAttribute('aria-valuenow')
      )
    ).toEqual(['150', '100'])
  })

  it('slides the other children to their new place', async () => {
    const { container, handle } = await sortable()
    key(handle('files'), 'ArrowRight')
    await settle()

    // The filling panel went from 100 to 150, the files panel from 0 to 950.
    expect(animate).toHaveBeenCalledWith(
      query(container, '.fill'),
      { x: [-50, 0] },
      expect.anything()
    )
    // The moved panel slides through the offset a carry moves it by, lifted over the rest.
    expect(query(container, '.files').parentElement?.style.zIndex).toBe('1')
    expect(
      vi
        .mocked(animate)
        .mock.calls.some(
          ([target, to]) => isMotionValue(target) && (to as unknown) === 0
        )
    ).toBe(true)
  })

  it('jumps without travel when reorder is off', async () => {
    const { handle } = await sortable({ reorder: false })
    key(handle('files'), 'ArrowRight')
    await settle()

    expect(
      vi
        .mocked(animate)
        .mock.calls.some(
          ([, keyframes]) =>
            typeof keyframes === 'object' &&
            keyframes !== null &&
            'x' in keyframes
        )
    ).toBe(false)
    expect(
      vi.mocked(animate).mock.calls.some(([target]) => isMotionValue(target))
    ).toBe(false)
  })

  it('carries a panel under the pointer and swaps it past the middle of the next', async () => {
    const { container, handle, onOrderChange, slot } = await sortable()
    const group = query(container, '[data-group]')

    handle('files').dispatchEvent(pointer('pointerdown', 50))
    dispatchEvent(pointer('pointermove', 52))
    expect(veil()).toBeNull()

    dispatchEvent(pointer('pointermove', 60))
    await settle()
    expect(veil()).not.toBeNull()
    expect(group.style.pointerEvents).toBe('none')
    expect(slot('files').style.zIndex).toBe('1')

    // The leading edge has to pass 975, the middle of the outline panel.
    dispatchEvent(pointer('pointermove', 920))
    expect(onOrderChange).not.toHaveBeenCalled()
    dispatchEvent(pointer('pointermove', 930))
    expect(onOrderChange).toHaveBeenCalledTimes(1)
    expect(onOrderChange).toHaveBeenCalledWith(['outline', 'files'])
    await settle()

    // In its new place at 950 nothing lies ahead of it to swap with.
    dispatchEvent(pointer('pointermove', 940))
    expect(onOrderChange).toHaveBeenCalledTimes(1)
    expect(slot('files').style.justifyContent).toBe('flex-end')

    dispatchEvent(pointer('pointerup', 940))
    await settle()
    expect(veil()).toBeNull()
    expect(group.style.pointerEvents).toBe('')
  })

  it('carries back the other way and ignores other pointers and buttons', async () => {
    const { handle, onOrderChange } = await sortable()

    handle('outline').dispatchEvent(pointer('pointerdown', 950, { button: 2 }))
    dispatchEvent(pointer('pointermove', 0))
    expect(onOrderChange).not.toHaveBeenCalled()

    handle('outline').dispatchEvent(pointer('pointerdown', 950))
    dispatchEvent(pointer('pointermove', 0, { pointerId: 2 }))
    expect(onOrderChange).not.toHaveBeenCalled()

    dispatchEvent(pointer('pointermove', 940))
    dispatchEvent(pointer('pointermove', 0))
    expect(onOrderChange).toHaveBeenCalledWith(['outline', 'files'])
    dispatchEvent(pointer('pointerup', 0))
  })

  it('hands the group its pointer back when the order goes mid-carry', async () => {
    const { container, handle, setSorted } = await sortable()
    const group = query(container, '[data-group]')
    handle('files').dispatchEvent(pointer('pointerdown', 50))
    dispatchEvent(pointer('pointermove', 60))
    await settle()
    expect(group.style.pointerEvents).toBe('none')

    setSorted(false)
    await settle()
    expect(group.style.pointerEvents).toBe('')
    dispatchEvent(pointer('pointerup', 60))
  })

  it('lowers a panel grabbed again while it settles', async () => {
    const { handle, slot } = await sortable()
    const carry = (to: number) => {
      handle('files').dispatchEvent(pointer('pointerdown', 50))
      dispatchEvent(pointer('pointermove', to))
      dispatchEvent(pointer('pointerup', to))
    }
    carry(80)
    carry(70)
    expect(slot('files').style.zIndex).toBe('1')

    await vi.waitFor(() => expect(slot('files').style.zIndex).toBe(''), {
      timeout: 3000,
    })
  })

  it('stops carrying on Escape', async () => {
    const { handle, onOrderChange } = await sortable()
    handle('files').dispatchEvent(pointer('pointerdown', 50))
    dispatchEvent(pointer('pointermove', 60))
    expect(veil()).not.toBeNull()

    key(document.body, 'Escape')
    expect(veil()).toBeNull()
    dispatchEvent(pointer('pointermove', 990))
    expect(onOrderChange).not.toHaveBeenCalled()
    dispatchEvent(pointer('pointerup', 990))
  })
})
