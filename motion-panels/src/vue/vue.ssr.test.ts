import { describe, expect, it } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'

import { noop } from '../core/utils'
import { Group, Handle, Panel, Pin, Separator } from './index'

describe('server rendering', () => {
  it('renders the layout without a DOM', async () => {
    expect(typeof document).toBe('undefined')
    const html = await renderToString(
      createSSRApp({
        render: () =>
          h(Group, { order: ['files'], 'onUpdate:order': noop }, () => [
            h(
              Panel,
              { size: 240, value: 'files', 'onUpdate:size': noop },
              () => [h(Handle, null, () => 'grip'), h(Pin, null, () => 'tree')]
            ),
            h(Separator, { 'aria-label': 'Resize files' }),
            h(Panel, { pin: true }, () => 'editor'),
            h(Panel, { collapsed: true, size: 120 }, () => 'hidden'),
          ]),
      })
    )

    expect(html).toContain('width:240px')
    expect(html).toContain('role="separator"')
    expect(html).toContain('aria-label="Resize files"')
    expect(html).toContain('data-motion-panels-fill')
    expect(html).toContain('aria-label="Move files"')
    expect(html).toContain('tree')
    expect(html).toContain('editor')
    // A panel that mounts collapsed renders no content until it first opens.
    expect(html).not.toContain('hidden')
  })
})
