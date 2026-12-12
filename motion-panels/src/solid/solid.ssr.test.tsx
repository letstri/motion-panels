import { renderToString } from '@solidjs/web'
import { describe, expect, it } from 'vitest'

import { noop } from '../core/utils'
import { Group, Handle, Panel, Pin, Separator } from './index'

describe('server rendering', () => {
  it('renders the layout without a DOM', () => {
    expect(typeof document).toBe('undefined')
    const html = renderToString(() => (
      <Group order={['files']} onOrderChange={noop}>
        <Panel size={240} value="files" onSizeChange={noop}>
          <Handle>grip</Handle>
          <Pin>tree</Pin>
        </Panel>
        <Separator aria-label="Resize files" />
        <Panel pin>editor</Panel>
        <Panel collapsed size={120}>
          hidden
        </Panel>
      </Group>
    ))

    expect(html).toMatch(/width:\s*240px/u)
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
