import type * as Motion from 'motion'
import { animate, isMotionValue } from 'motion'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Component, VNode } from 'vue'
import { createApp, defineComponent, h, nextTick, ref } from 'vue'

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

const apps: (() => void)[] = []

const flush = async () => {
  await nextTick()
  await nextTick()
}

const mount = async (component: Component) => {
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(component)
  app.mount(container)
  apps.push(() => {
    app.unmount()
    container.remove()
  })
  await flush()

  return container
}

afterEach(() => {
  for (const cleanup of apps.splice(0)) {
    cleanup()
  }
  vi.restoreAllMocks()
  vi.mocked(animate).mockClear()
})

/** A split: a sized panel, a separator, and the filling panel. */
const split = async (
  setup: {
    onFoldEnd?: () => void
    panel?: Record<string, unknown>
    separator?: boolean
  } = {}
) => {
  const size = ref<Size>((setup.panel?.size as Size | undefined) ?? 200)
  const collapsed = ref(Boolean(setup.panel?.collapsed))
  const onSize = vi.fn((next: Size) => {
    size.value = next
  })
  const onCollapsed = vi.fn((next: boolean) => {
    collapsed.value = next
  })
  const container = await mount(
    defineComponent(
      () => () =>
        h(Group, { 'data-group': '' }, () => [
          h(
            Panel,
            {
              class: 'sized',
              onFoldEnd: setup.onFoldEnd,
              ...setup.panel,
              collapsed: collapsed.value,
              size: size.value,
              'onUpdate:collapsed': onCollapsed,
              'onUpdate:size': onSize,
            },
            () => h('span', { class: 'body' }, 'files')
          ),
          setup.separator === false ? null : h(Separator, { class: 'grip' }),
          h(
            Panel,
            { class: 'fill', style: { width: `${FILL}px` } },
            () => 'editor'
          ),
        ])
    )
  )

  return {
    collapsed,
    container,
    content: () => query(container, '.sized'),
    grip: () => query(container, '[role=separator]'),
    onCollapsed,
    onSize,
    size,
    slot: () => query(container, '.sized').parentElement!,
  }
}

describe('Group', () => {
  it('lays the panels out along its axis and clips only at the top', async () => {
    const container = await mount(
      defineComponent(
        () => () =>
          h(Group, { class: 'outer', orientation: 'vertical' }, () => [
            h(Panel, null, () => h(Group, { class: 'inner' }, () => h(Panel))),
          ])
      )
    )
    const outer = query(container, '.outer')
    const inner = query(container, '.inner')

    expect(outer.style.display).toBe('flex')
    expect(outer.style.flexDirection).toBe('column')
    expect(outer.style.overflow).toBe('clip')
    expect(inner.style.flexDirection).toBe('row')
    expect(inner.style.overflow).toBe('')
  })

  it('takes children keyed by a symbol', async () => {
    const container = await mount(
      defineComponent(
        () => () =>
          h(Group, { class: 'keyed' }, () => [
            h(Panel, { key: Symbol('side'), size: 100 }),
            h(Panel, { key: Symbol('fill') }),
          ])
      )
    )

    expect(query(container, '.keyed').children).toHaveLength(2)
  })

  it('warns when the order comes without its listener', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(noop)
    await mount(defineComponent(() => () => h(Group, { order: ['a'] })))
    await nextTick()

    expect(warn.mock.lastCall?.[0]).toContain('v-model:order')
  })

  it('throws for a panel outside a group', async () => {
    const error = vi.spyOn(console, 'warn').mockImplementation(noop)
    await expect(mount(defineComponent(() => () => h(Panel)))).rejects.toThrow(
      'must be inside a Group'
    )
    error.mockRestore()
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
    await nextTick()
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
    await flush()
    key(grip(), 'ArrowLeft', { shiftKey: true })
    expect(onSize).toHaveBeenLastCalledWith(160)
    await nextTick()

    await vi.waitFor(() => expect(onFoldEnd).toHaveBeenCalled())
    expect(slot().style.width).toBe('160px')
    expect(grip().getAttribute('aria-valuenow')).toBe('160')
  })

  it('drags through the separator and reports the clamped size once', async () => {
    const { grip, onSize, slot } = await split({ panel: { maxSize: 400 } })

    grip().dispatchEvent(pointer('pointerdown', 0))
    grip().dispatchEvent(pointer('pointermove', 100))
    await nextTick()
    expect(slot().style.width).toBe('300px')
    expect(slot().style.overflow).toBe('clip')
    expect(grip().dataset.resizing !== undefined).toBe(true)

    grip().dispatchEvent(pointer('pointermove', 600))
    grip().dispatchEvent(pointer('pointerup', 600))
    await nextTick()

    expect(onSize).toHaveBeenCalledTimes(1)
    expect(onSize).toHaveBeenCalledWith(400)
    expect(grip().getAttribute('aria-valuemax')).toBe('400')
    expect(grip().dataset.resizing !== undefined).toBe(false)
  })

  it('reports a percentage for a percentage size', async () => {
    const { content, grip, onSize, slot } = await split({
      panel: { size: '20%' },
    })
    await nextTick()

    expect(slot().style.width).toBe('200px')
    expect(content().style.width).toBe('200px')
    key(grip(), 'ArrowRight')
    expect(onSize).toHaveBeenLastCalledWith('21%')
  })

  it('collapses with Enter and by dragging below half its minimum', async () => {
    const { collapsed, grip, onCollapsed } = await split({
      panel: { minSize: 120 },
    })

    key(grip(), 'Enter')
    expect(onCollapsed).toHaveBeenLastCalledWith(true)
    await nextTick()
    expect(collapsed.value).toBe(true)
    key(grip(), 'Enter')
    expect(onCollapsed).toHaveBeenLastCalledWith(false)
    await nextTick()

    grip().dispatchEvent(pointer('pointerdown', 0))
    grip().dispatchEvent(pointer('pointermove', -150))
    expect(onCollapsed).toHaveBeenLastCalledWith(true)
    grip().dispatchEvent(pointer('pointerup', -150))
  })

  it('leaves Enter alone without v-model:collapsed', async () => {
    const container = await mount(
      defineComponent(
        () => () =>
          h(Group, { 'data-group': '' }, () => [
            h(Panel, { size: 200 }),
            h(Separator),
            h(Panel, { style: { width: `${FILL}px` } }),
          ])
      )
    )

    expect(
      key(query(container, '[role=separator]'), 'Enter').defaultPrevented
    ).toBe(false)
  })

  it('mounts nothing until first open, then keeps the content mounted', async () => {
    const { collapsed, container, content } = await split({
      panel: {
        animate: { opacity: 1 },
        collapsed: true,
        initial: { opacity: 0 },
      },
    })
    expect(content()).toBeNull()

    collapsed.value = false
    await nextTick()
    await nextTick()
    expect(content()).not.toBeNull()
    expect(animate).toHaveBeenCalledWith(
      content(),
      { opacity: [0, 1] },
      expect.anything()
    )

    collapsed.value = true
    await nextTick()
    await nextTick()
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
    await nextTick()

    expect(animate).toHaveBeenCalledWith(
      content(),
      { opacity: 1 },
      { duration: 0 }
    )
  })

  it('unmounts on every close without keepMounted', async () => {
    const { collapsed, content } = await split({
      panel: {
        animate: { opacity: 1 },
        exit: { opacity: 0 },
        keepMounted: false,
        transition: { duration: 0.01 },
      },
    })
    const open = content()
    expect(open).not.toBeNull()

    collapsed.value = true
    await nextTick()
    // The same node stays and plays its exit pose, instead of mounting anew.
    expect(content()).toBe(open)
    expect(animate).toHaveBeenCalledWith(
      open,
      { opacity: 0 },
      expect.anything()
    )
    await vi.waitFor(() => expect(content()).toBeNull())

    collapsed.value = false
    await nextTick()
    expect(content()).not.toBeNull()
  })

  it('takes the open pose without keepMounted, at mount and on every open', async () => {
    const { collapsed, content } = await split({
      panel: {
        animate: { opacity: 0.6 },
        keepMounted: false,
        transition: { duration: 0.01 },
      },
    })
    expect(animate).toHaveBeenCalledWith(
      content(),
      { opacity: 0.6 },
      expect.objectContaining({ duration: 0 })
    )

    collapsed.value = true
    await vi.waitFor(() => expect(content()).toBeNull())
    vi.mocked(animate).mockClear()
    collapsed.value = false
    await flush()
    expect(animate).toHaveBeenCalledWith(
      content(),
      { opacity: 0.6 },
      expect.objectContaining({ duration: 0.01 })
    )
  })

  it('keeps a rail of content collapsed to a size of its own', async () => {
    const { collapsed, content, slot } = await split({
      panel: { collapsedSize: 48, transition: { duration: 0.01 } },
    })
    collapsed.value = true
    await nextTick()

    await vi.waitFor(() => expect(slot().style.width).toBe('48px'))
    // The content narrows with the panel on the house curve, laid out anew instead of clipped.
    await vi.waitFor(() => expect(content().style.width).toBe('48px'))
  })

  it('pins the filling panel at the room it had while a panel drags', async () => {
    const container = await mount(
      defineComponent(
        () => () =>
          h(Group, { 'data-group': '' }, () => [
            h(Panel, { size: 200, 'onUpdate:size': vi.fn() }),
            h(Separator),
            h(Panel, { class: 'fill', pin: true }, () => 'editor'),
          ])
      )
    )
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

  it('releases everything on unmount', async () => {
    const { grip } = await split()
    grip().dispatchEvent(pointer('pointerdown', 0))
    grip().dispatchEvent(pointer('pointermove', 50))
    expect(document.querySelector(`[${VEIL_ATTRIBUTE}]`)).not.toBeNull()

    for (const cleanup of apps.splice(0)) {
      cleanup()
    }

    expect(document.querySelector(`[${VEIL_ATTRIBUTE}]`)).toBeNull()
  })
})

describe('Pin', () => {
  it('holds its box while a panel around it drags', async () => {
    const container = await mount(
      defineComponent(
        () => () =>
          h(Group, { 'data-group': '' }, () => [
            h(Panel, { size: 200, 'onUpdate:size': vi.fn() }, () =>
              h(Pin, { class: 'pinned' }, () => 'heavy')
            ),
            h(Separator),
            h(Panel, { style: { width: `${FILL}px` } }),
          ])
      )
    )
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
  const order = ref(['files', 'outline'])
  const sorted = ref(true)
  const onOrderChange = vi.fn((next: string[]) => {
    setup.onOrderChange?.(next)
    order.value = next
  })
  const side = (value: string): VNode =>
    h(
      Panel,
      {
        key: value,
        class: value,
        size: SIDES[value] ?? 100,
        'onUpdate:size': vi.fn(),
        value,
      },
      () =>
        h(
          Handle,
          { style: setup.rtl ? { direction: 'rtl' } : undefined },
          () => value
        )
    )
  const container = await mount(
    defineComponent(
      () => () =>
        h(
          Group,
          {
            'data-group': '',
            order: sorted.value ? order.value : undefined,
            'onUpdate:order': sorted.value ? onOrderChange : undefined,
            reorder: setup.reorder,
          },
          () => [
            side(order.value[0]!),
            h(Separator, { key: 'a' }),
            h(Panel, { key: 'fill', class: 'fill' }),
            h(Separator, { key: 'b' }),
            side(order.value[1]!),
          ]
        )
    )
  )
  const handle = (value: string) =>
    query(container, `button[aria-label="Move ${value}"]`)
  const slot = (value: string) => query(container, `.${value}`).parentElement!

  return { container, handle, onOrderChange, order, slot, sorted }
}

describe('Handle', () => {
  it('renders nothing without a group order or a panel value', async () => {
    const container = await mount(
      defineComponent(
        () => () =>
          h(Group, null, () => [
            h(Panel, { size: 100, value: 'files' }, () => h(Handle)),
            h(Panel, null, () => h(Handle)),
          ])
      )
    )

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
    await nextTick()
    expect(order.value).toEqual(['outline', 'files'])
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
    await nextTick()
    await nextTick()

    const children = [
      ...(query(container, '[data-group]')
        .children as HTMLCollectionOf<HTMLElement>),
    ]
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
    await nextTick()
    await nextTick()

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
    await nextTick()
    await nextTick()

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
    expect(document.querySelector(`[${VEIL_ATTRIBUTE}]`)).toBeNull()

    dispatchEvent(pointer('pointermove', 60))
    await nextTick()
    expect(document.querySelector(`[${VEIL_ATTRIBUTE}]`)).not.toBeNull()
    expect(group.style.pointerEvents).toBe('none')
    expect(slot('files').style.zIndex).toBe('1')

    // The leading edge has to pass 975, the middle of the outline panel.
    dispatchEvent(pointer('pointermove', 920))
    expect(onOrderChange).not.toHaveBeenCalled()
    dispatchEvent(pointer('pointermove', 930))
    expect(onOrderChange).toHaveBeenCalledTimes(1)
    expect(onOrderChange).toHaveBeenCalledWith(['outline', 'files'])
    await nextTick()
    await nextTick()

    // In its new place at 950 nothing lies ahead of it to swap with.
    dispatchEvent(pointer('pointermove', 940))
    expect(onOrderChange).toHaveBeenCalledTimes(1)
    expect(slot('files').style.justifyContent).toBe('flex-end')

    dispatchEvent(pointer('pointerup', 940))
    await nextTick()
    expect(document.querySelector(`[${VEIL_ATTRIBUTE}]`)).toBeNull()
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
    const { container, handle, sorted } = await sortable()
    const group = query(container, '[data-group]')
    handle('files').dispatchEvent(pointer('pointerdown', 50))
    dispatchEvent(pointer('pointermove', 60))
    await nextTick()
    expect(group.style.pointerEvents).toBe('none')

    sorted.value = false
    await flush()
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
    expect(document.querySelector(`[${VEIL_ATTRIBUTE}]`)).not.toBeNull()

    key(document.body, 'Escape')
    expect(document.querySelector(`[${VEIL_ATTRIBUTE}]`)).toBeNull()
    dispatchEvent(pointer('pointermove', 990))
    expect(onOrderChange).not.toHaveBeenCalled()
    dispatchEvent(pointer('pointerup', 990))
  })
})

describe('hydration', () => {
  it('takes over server-rendered markup without a mismatch', async () => {
    const { renderToString } = await import('vue/server-renderer')
    const { createSSRApp } = await import('vue')
    const order = ref(['files', 'outline'])
    const app = () =>
      createSSRApp({
        render: () =>
          h(
            Group,
            {
              'data-group': '',
              order: order.value,
              'onUpdate:order': (next: string[]) => {
                order.value = next
              },
            },
            () => [
              h(
                Panel,
                {
                  key: 'files',
                  size: 120,
                  value: 'files',
                  'onUpdate:size': noop,
                },
                () => h(Handle, null, () => 'files')
              ),
              h(Separator, { key: 'a' }),
              h(Panel, { key: 'fill', pin: true }, () =>
                h(Pin, null, () => 'editor')
              ),
              h(Separator, { key: 'b' }),
              h(Panel, { key: 'outline', size: '15%', value: 'outline' }, () =>
                h(Handle, null, () => 'outline')
              ),
            ]
          ),
      })
    const container = document.createElement('div')
    container.innerHTML = await renderToString(app())
    document.body.append(container)
    const warn = vi.spyOn(console, 'warn').mockImplementation(noop)
    const error = vi.spyOn(console, 'error').mockImplementation(noop)

    const client = app()
    client.mount(container)
    apps.push(() => {
      client.unmount()
      container.remove()
    })
    await flush()

    const messages = [...warn.mock.calls, ...error.mock.calls].map(String)
    expect(messages.filter((message) => message.includes('Hydration'))).toEqual(
      []
    )
    // Hydrated, it works: the keys move a panel and the percentage resolves.
    const handle = query(container, 'button[aria-label="Move files"]')
    key(handle, 'ArrowRight')
    expect(order.value).toEqual(['outline', 'files'])
    expect(all(container, '[role=separator]')).toHaveLength(2)
  })
})
