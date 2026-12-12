import type * as Motion from 'motion'
import { animate, motionValue } from 'motion'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { VEIL_ATTRIBUTE } from './dom'
import { createPanelGroup } from './group'
import type { PanelController } from './panel'
import { createPanel } from './panel'
import { noop } from './utils'

vi.mock('motion', async (original) => {
  const motion = await original<typeof Motion>()

  return { ...motion, animate: vi.fn(motion.animate) }
})

const PARENT_SIZE = 1000

const veil = () => document.querySelector<HTMLElement>(`[${VEIL_ATTRIBUTE}]`)

const key = (name: string, shiftKey = false) => ({
  key: name,
  preventDefault: noop,
  shiftKey,
})

const mount = (options?: { fillFirst?: boolean; fillSize?: number }) => {
  document.body.innerHTML = ''
  const parent = document.createElement('div')
  const panel = document.createElement('div')
  const fill = document.createElement('div')
  fill.dataset.motionPanelsFill = ''
  if (options?.fillFirst) {
    parent.append(fill, panel)
  } else {
    parent.append(panel, fill)
  }
  document.body.append(parent)
  Object.defineProperty(parent, 'clientWidth', {
    configurable: true,
    value: PARENT_SIZE,
  })
  fill.style.width = `${options?.fillSize ?? PARENT_SIZE - 200}px`

  return panel
}

describe('createPanel', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  it('detects the resizable edge from the fill panel', () => {
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, { size: 200 })
    panel.attach(mount())
    expect(panel.state.end).toBe(true)

    const other = createPanelGroup('horizontal')
    const trailing = createPanel(other, { size: 200 })
    trailing.attach(mount({ fillFirst: true }))
    expect(trailing.state.end).toBe(false)
  })

  it('follows the panel across the fill when the order changes', () => {
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, { size: 200 })
    const element = mount()
    panel.attach(element)
    expect(panel.state.end).toBe(true)
    expect(group.panels.get('start')).toBe(panel)

    element.parentElement?.append(element)
    panel.sync({ size: 200 })
    expect(panel.state.end).toBe(false)
    expect(group.panels.get('end')).toBe(panel)
    expect(group.panels.get('start')).toBeUndefined()
  })

  it('stretches past the bounds and reports the clamped size once', () => {
    const onSizeChange = vi.fn()
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, {
      maxSize: 400,
      minSize: 100,
      onSizeChange,
      size: 200,
    })
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: 50, y: 0 })
    expect(panel.motion.size.get()).toBe(250)
    panel.drag.move({ x: 5000, y: 0 })
    expect(panel.motion.size.get()).toBeGreaterThan(400)
    expect(panel.motion.size.get()).toBeLessThanOrEqual(422)
    panel.drag.move({ x: -5000, y: 0 })
    expect(panel.motion.size.get()).toBeLessThan(100)
    expect(panel.motion.size.get()).toBeGreaterThanOrEqual(78)
    panel.drag.end()

    expect(onSizeChange).toHaveBeenCalledTimes(1)
    expect(onSizeChange).toHaveBeenCalledWith(100)
  })

  it('stops dead at the bounds when overshoot is off', () => {
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, {
      maxSize: 400,
      minSize: 100,
      overshoot: false,
      size: 200,
    })
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: 5000, y: 0 })
    expect(panel.motion.size.get()).toBe(400)
    panel.drag.move({ x: -5000, y: 0 })
    expect(panel.motion.size.get()).toBe(100)
    panel.drag.end()
  })

  it('stretches only as far as the overshoot number allows', () => {
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, {
      maxSize: 400,
      minSize: 100,
      overshoot: 60,
      size: 200,
    })
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: 5000, y: 0 })
    expect(panel.motion.size.get()).toBeGreaterThan(432)
    expect(panel.motion.size.get()).toBeLessThanOrEqual(460)
    panel.drag.end()
  })

  it('stops dead at the bounds when overshoot is zero', () => {
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, {
      maxSize: 400,
      minSize: 100,
      overshoot: 0,
      size: 200,
    })
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: 5000, y: 0 })
    expect(panel.motion.size.get()).toBe(400)
    panel.drag.end()
  })

  it('keeps the dragged size once the host syncs it back', () => {
    const options = { onSizeChange: vi.fn(), size: 200 }
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, options)
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: 100, y: 0 })
    panel.drag.end()
    expect(panel.motion.size.isAnimating()).toBe(true)

    panel.sync({ ...options, size: 300 })

    expect(panel.motion.size.isAnimating()).toBe(false)
    expect(panel.motion.size.get()).toBe(300)
    expect(panel.state.folding).toBe(false)
  })

  it('reports the settle when the synced size needs no travel', () => {
    const options = { onFoldEnd: vi.fn(), onSizeChange: vi.fn(), size: 200 }
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, options)
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: 100, y: 0 })
    panel.drag.end()
    expect(options.onFoldEnd).not.toHaveBeenCalled()

    panel.sync({ ...options, size: 300 })

    expect(options.onFoldEnd).toHaveBeenCalledTimes(1)
  })

  it('caps the default max at the room its box and the fill box measure', () => {
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, { size: 200 })
    // 1000 wide group, 200 panel, 700 fill: the 100 left is gap or padding.
    panel.attach(mount({ fillSize: 700 }))

    expect(panel.bounds()).toEqual({ max: 900, min: 0 })
  })

  it('counts another panel mid-fold at the size it is heading to', () => {
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, { size: 200 })
    panel.attach(mount())
    group.panels.set('end', {
      motion: { size: motionValue(100) },
      target: 300,
    } as unknown as PanelController)

    expect(panel.bounds()).toEqual({ max: PARENT_SIZE - 200, min: 0 })
  })

  it('pins the fill at the width the fold ends with', () => {
    const options = { collapsed: false, onCollapsedChange: noop, size: 200 }
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, options)
    panel.attach(mount({ fillSize: 700 }))

    panel.sync({ ...options, collapsed: true })
    expect(group.fill.size.get()).toBe(900)
  })

  it('holds the fill where it stands while a drag lasts', () => {
    const options = { size: 200 }
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, options)
    panel.attach(mount())

    panel.drag.start()
    expect(group.fill.size.get()).toBe(PARENT_SIZE - 200)
    panel.drag.move({ x: 100, y: 0 })
    expect(group.fill.size.get()).toBe(PARENT_SIZE - 200)
    expect(group.fill.anchor.get()).toBe('flex-end')
    panel.drag.move({ x: -150, y: 0 })
    expect(group.fill.size.get()).toBe(PARENT_SIZE - 200)
    panel.drag.move({ x: 100, y: 0 })

    panel.drag.end()
    panel.sync({ ...options, size: 300 })
    expect(group.fill.size.get()).toBe('100%')
  })

  it('lays a pinned panel out once per drag', () => {
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, {
      maxSize: 400,
      overshoot: false,
      pin: true,
      size: 200,
    })
    panel.attach(mount())

    panel.drag.start()
    expect(panel.motion.content.get()).toBe(200)
    panel.drag.move({ x: -50, y: 0 })
    expect(panel.motion.content.get()).toBe(200)
    panel.drag.move({ x: 150, y: 0 })
    expect(panel.motion.content.get()).toBe(200)
    panel.drag.move({ x: -50, y: 0 })
    expect(panel.motion.content.get()).toBe(200)

    panel.drag.end()
    expect(panel.motion.content.get()).toBe(150)
  })

  it('frees the fill when a drag is cancelled', () => {
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, { pin: true, size: 200 })
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: 100, y: 0 })
    panel.drag.cancel()

    expect(group.fill.size.get()).toBe('100%')
    expect(panel.motion.content.get()).toBe(200)
  })

  it('resolves percentage bounds against the group extent', () => {
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, {
      maxSize: '50%',
      minSize: '10%',
      size: 200,
    })
    panel.attach(mount())

    expect(panel.bounds()).toEqual({
      max: PARENT_SIZE / 2,
      min: PARENT_SIZE / 10,
    })
  })

  it('releases a drag at a whole size inside fractional bounds', () => {
    const onSizeChange = vi.fn()
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, {
      maxSize: '45.26%',
      minSize: '18.24%',
      onSizeChange,
      overshoot: false,
      size: 300,
    })
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: -500, y: 0 })
    panel.drag.end()
    expect(onSizeChange).toHaveBeenLastCalledWith(183)

    panel.drag.start()
    panel.drag.move({ x: 500, y: 0 })
    panel.drag.end()
    expect(onSizeChange).toHaveBeenLastCalledWith(452)
  })

  it('resolves a percentage size on attach and reports a percentage', () => {
    const onSizeChange = vi.fn()
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, { onSizeChange, size: '20%' })
    panel.attach(mount())

    expect(panel.motion.size.get()).toBe(PARENT_SIZE / 5)
    expect(panel.motion.content.get()).toBe(PARENT_SIZE / 5)
    expect(panel.target).toBe(PARENT_SIZE / 5)

    panel.drag.start()
    panel.drag.move({ x: 53, y: 0 })
    panel.drag.end()
    expect(onSizeChange).toHaveBeenCalledWith('25.3%')

    panel.resizeByKey(key('ArrowRight'))
    expect(onSizeChange).toHaveBeenLastCalledWith('21%')

    panel.sync({ defaultSize: '10%', onSizeChange, size: '20%' })
    panel.reset()
    expect(onSizeChange).toHaveBeenLastCalledWith('10%')
  })

  it('follows the group when a percentage panel is resized', () => {
    let refit: ResizeObserverCallback = noop
    const observe = vi.fn()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        disconnect = noop
        observe = observe
        constructor(notify: ResizeObserverCallback) {
          refit = notify
        }
      }
    )
    const panel = createPanel(createPanelGroup('horizontal'), { size: '20%' })
    const element = mount()
    const parent = element.parentElement!
    panel.attach(element)
    expect(observe).toHaveBeenCalledWith(parent)
    vi.mocked(animate).mockClear()

    Object.defineProperty(parent, 'clientWidth', {
      configurable: true,
      value: 500,
    })
    refit([], {} as ResizeObserver)

    expect(panel.motion.size.get()).toBe(100)
    expect(panel.target).toBe(100)
    expect(animate).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('collapses past half the minimum and restores on cancel', () => {
    const onCollapsedChange = vi.fn()
    const onSizeChange = vi.fn()
    const group = createPanelGroup('horizontal')
    const panel = createPanel(group, {
      minSize: 100,
      onCollapsedChange,
      onSizeChange,
      size: 200,
    })
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: -160, y: 0 })
    expect(onCollapsedChange).toHaveBeenCalledWith(true)
    panel.drag.cancel()

    expect(onCollapsedChange).toHaveBeenLastCalledWith(false)
    expect(onSizeChange).not.toHaveBeenCalled()
    expect(panel.motion.size.get()).toBe(200)
  })

  it('collapses to collapsedSize, with the content following the size', () => {
    const options = {
      collapsedSize: 64,
      onCollapsedChange: noop,
      size: 240,
    }
    const panel = createPanel(createPanelGroup('horizontal'), options)
    panel.attach(mount())

    panel.sync({ ...options, collapsed: true })
    expect(panel.target).toBe(64)
    expect(vi.mocked(animate)).toHaveBeenCalledWith(
      panel.motion.content,
      64,
      expect.anything()
    )

    panel.motion.size.jump(64)
    panel.sync({ ...options, collapsed: false })
    expect(panel.target).toBe(240)
    expect(vi.mocked(animate)).toHaveBeenCalledWith(
      panel.motion.content,
      240,
      expect.anything()
    )
  })

  it('collapses to collapsedSize past half the way down to it', () => {
    const onCollapsedChange = vi.fn()
    const panel = createPanel(createPanelGroup('horizontal'), {
      collapsedSize: 60,
      minSize: 200,
      onCollapsedChange,
      size: 240,
    })
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: -100, y: 0 })
    expect(onCollapsedChange).not.toHaveBeenCalled()
    panel.drag.move({ x: -120, y: 0 })
    expect(onCollapsedChange).toHaveBeenCalledWith(true)
    expect(panel.motion.size.get()).toBe(60)
    expect(panel.motion.content.get()).toBe(60)
    panel.drag.end()
  })

  it('lays pinned content out at the rail a drag collapses to', () => {
    const panel = createPanel(createPanelGroup('horizontal'), {
      collapsedSize: 60,
      minSize: 200,
      onCollapsedChange: noop,
      pin: true,
      size: 240,
    })
    panel.attach(mount())

    panel.drag.start()
    panel.drag.move({ x: -150, y: 0 })
    panel.drag.end()
    expect(panel.motion.content.get()).toBe(60)
  })

  it('keeps a keyboard size whole when no whole pixel fits the bounds', () => {
    const onSizeChange = vi.fn()
    const panel = createPanel(createPanelGroup('horizontal'), {
      maxSize: '17.59%',
      minSize: '17.56%',
      onSizeChange,
      size: 176,
    })
    panel.attach(mount())

    panel.resizeByKey(key('End'))
    expect(onSizeChange).toHaveBeenLastCalledWith(176)
  })

  it('holds pinned content still when a drag interrupts a fold', () => {
    const options = { onCollapsedChange: noop, pin: true, size: 240 }
    const panel = createPanel(createPanelGroup('horizontal'), {
      ...options,
      collapsed: true,
      collapsedSize: 60,
    })
    panel.attach(mount())

    panel.sync({ ...options, collapsed: false, collapsedSize: 60 })
    panel.drag.start()
    const held = panel.motion.content.get()
    expect(panel.motion.content.isAnimating()).toBe(false)
    panel.drag.move({ x: 20, y: 0 })
    expect(panel.motion.content.get()).toBe(held)
    panel.drag.end()
  })

  it('mounts collapsed at a percentage collapsedSize of the group', () => {
    const panel = createPanel(createPanelGroup('horizontal'), {
      collapsed: true,
      collapsedSize: '5%',
      size: 240,
    })
    panel.attach(mount())

    expect(panel.target).toBe(50)
    expect(panel.motion.content.get()).toBe(50)
  })

  it('moves the keyboard step towards the panel edge', () => {
    const onSizeChange = vi.fn()
    const leading = createPanel(createPanelGroup('horizontal'), {
      onSizeChange,
      size: 200,
    })
    leading.attach(mount())
    leading.resizeByKey(key('ArrowRight'))
    expect(onSizeChange).toHaveBeenLastCalledWith(210)
    leading.resizeByKey(key('ArrowRight', true))
    expect(onSizeChange).toHaveBeenLastCalledWith(250)

    const trailing = createPanel(createPanelGroup('horizontal'), {
      onSizeChange,
      size: 200,
    })
    trailing.attach(mount({ fillFirst: true }))
    trailing.resizeByKey(key('ArrowRight'))
    expect(onSizeChange).toHaveBeenLastCalledWith(190)
  })

  it('keeps keyboard sizes whole inside percentage bounds', () => {
    const onSizeChange = vi.fn()
    const panel = createPanel(createPanelGroup('horizontal'), {
      maxSize: '48.29%',
      minSize: '17.56%',
      onSizeChange,
      size: 240,
    })
    panel.attach(mount())

    panel.resizeByKey(key('Home'))
    expect(onSizeChange).toHaveBeenLastCalledWith(176)
    panel.resizeByKey(key('End'))
    expect(onSizeChange).toHaveBeenLastCalledWith(482)
  })

  it('pages in the same direction as the arrows', () => {
    const onSizeChange = vi.fn()
    const leading = createPanel(createPanelGroup('horizontal'), {
      onSizeChange,
      size: 200,
    })
    leading.attach(mount())
    leading.resizeByKey(key('PageDown'))
    expect(onSizeChange).toHaveBeenLastCalledWith(250)

    const trailing = createPanel(createPanelGroup('horizontal'), {
      onSizeChange,
      size: 200,
    })
    trailing.attach(mount({ fillFirst: true }))
    trailing.resizeByKey(key('PageDown'))
    expect(onSizeChange).toHaveBeenLastCalledWith(150)
  })

  it('resets to the mounted size, or to defaultSize when given', () => {
    const onSizeChange = vi.fn()
    const panel = createPanel(createPanelGroup('horizontal'), {
      onSizeChange,
      size: 200,
    })
    panel.attach(mount())

    panel.sync({ onSizeChange, size: 320 })
    panel.reset()
    expect(onSizeChange).toHaveBeenLastCalledWith(200)

    panel.sync({ defaultSize: 90, onSizeChange, size: 320 })
    panel.reset()
    expect(onSizeChange).toHaveBeenLastCalledWith(90)
  })

  it('unfolds to a size that changed while it was collapsed', () => {
    const options = {
      collapsed: true,
      onCollapsedChange: noop,
      onSizeChange: noop,
      size: 280,
    }
    const panel = createPanel(createPanelGroup('horizontal'), options)
    panel.attach(mount())

    panel.sync({ ...options, size: 200 })
    expect(panel.motion.content.get()).toBe(200)

    panel.sync({ ...options, collapsed: false, size: 200 })
    expect(panel.motion.content.get()).toBe(200)
  })

  it('keeps the fold transition when reopened before the close settles', async () => {
    const transition = { type: 'spring' } as const
    const options = { onCollapsedChange: noop, size: 240, transition }
    const panel = createPanel(createPanelGroup('horizontal'), options)
    panel.attach(mount())

    panel.sync({ ...options, collapsed: true })
    panel.motion.size.jump(120)
    panel.sync({ ...options, collapsed: false })
    await Promise.resolve()

    expect(vi.mocked(animate).mock.lastCall?.[2]).toBe(transition)
  })

  it('warns when the group cannot place a sized panel', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(noop)

    createPanel(createPanelGroup('horizontal'), { size: 200 }).attach(mount())
    expect(warn).not.toHaveBeenCalled()

    document.body.innerHTML = ''
    const parent = document.createElement('div')
    const lone = document.createElement('div')
    parent.append(lone)
    document.body.append(parent)
    createPanel(createPanelGroup('horizontal'), { size: 200 }).attach(lone)
    expect(warn.mock.lastCall?.[0]).toContain('needs one filling panel')

    document.body.innerHTML = ''
    const crowd = document.createElement('div')
    const first = document.createElement('div')
    const second = document.createElement('div')
    const fill = document.createElement('div')
    fill.dataset.motionPanelsFill = ''
    crowd.append(first, second, fill)
    document.body.append(crowd)
    const group = createPanelGroup('horizontal')
    createPanel(group, { size: 200 }).attach(first)
    createPanel(group, { size: 200 }).attach(second)
    expect(warn.mock.lastCall?.[0]).toContain('sized panels sit on the "start"')

    warn.mockRestore()
  })

  it('lifts the drag veil only after two panels dragging together end', () => {
    const first = createPanel(createPanelGroup('horizontal'), { size: 200 })
    const second = createPanel(createPanelGroup('horizontal'), { size: 200 })
    first.attach(mount())
    second.attach(mount())

    first.drag.start('move')
    second.drag.start('move')
    expect(veil()?.style.cursor).toBe('move')

    first.drag.end()
    expect(veil()).not.toBeNull()
    second.drag.end()
    expect(veil()).toBeNull()
  })

  it('expands a collapsed panel from the keyboard', () => {
    const onCollapsedChange = vi.fn()
    const onSizeChange = vi.fn()
    const panel = createPanel(createPanelGroup('horizontal'), {
      collapsed: true,
      minSize: 120,
      onCollapsedChange,
      onSizeChange,
      size: 200,
    })
    panel.attach(mount())

    panel.resizeByKey(key('ArrowRight'))

    expect(onCollapsedChange).toHaveBeenCalledWith(false)
    expect(onSizeChange).toHaveBeenCalledWith(120)
  })
})
