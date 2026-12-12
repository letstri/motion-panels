import { Code } from '@/components/docs/code'
import { ASIDE, CHIP } from '@/components/docs/prose'
import { Section, Subheading } from '@/components/docs/section'

export const Frameworks = () => (
  <Section
    id="vue-solid"
    title="Vue and Solid"
    lead="The same components on the same engine: Group, Panel, Separator, Handle and Pin, with the same props. Only the shape of state changes — Vue binds a size, a collapse and an order with v-model, Solid takes a value and a callback as the React adapter does. Neither needs motion's components: sizes are written straight to the DOM, and a panel's initial, animate and exit poses are plain motion keyframes."
  >
    <Subheading>Vue</Subheading>
    <Code lang="sh" code="pnpm add motion-panels motion vue" />
    <Code
      lang="vue"
      code={`<script setup lang="ts">
import { Group, Handle, Panel, Separator } from 'motion-panels/vue'
import { ref } from 'vue'

const order = ref(['files', 'outline'])
const sizes = ref<Record<string, number>>({ files: 240, outline: 200 })
const collapsed = ref(false)
</script>

<template>
  <Group v-model:order="order">
    <Panel
      :key="order[0]"
      :value="order[0]"
      v-model:size="sizes[order[0]]"
      v-model:collapsed="collapsed"
      :min-size="160"
      max-size="40%"
      :initial="{ opacity: 0 }"
      :animate="{ opacity: 1 }"
    >
      <Handle>⋮⋮</Handle>
    </Panel>
    <Separator key="seam-a" />
    <Panel key="editor"><Editor /></Panel>
    <Separator key="seam-b" />
    <Panel :key="order[1]" :value="order[1]" v-model:size="sizes[order[1]]">
      <Handle>⋮⋮</Handle>
    </Panel>
  </Group>
</template>`}
    />
    <p className={ASIDE}>
      Leave out <code className={CHIP}>v-model:collapsed</code> and dragging
      past the minimum stops at it instead of collapsing — the same rule as an
      absent <code className={CHIP}>onCollapsedChange</code>. Attributes reach
      the content, as props do in React, and keyed children rendered in a new
      order travel there.
    </p>

    <Subheading>Solid</Subheading>
    <Code
      lang="sh"
      code="pnpm add motion-panels motion solid-js @solidjs/web"
    />
    <Code
      twoslash={false}
      code={`import { Group, Handle, Panel, Separator } from 'motion-panels/solid'
import { createSignal, For } from 'solid-js'

export function Workspace() {
  const [sizes, setSizes] = createSignal<Record<string, number>>({ files: 240, outline: 200 })
  const [order, setOrder] = createSignal(['files', 'outline'])

  return (
    <Group order={order()} onOrderChange={setOrder}>
      <For each={[order()[0], 'seam-a', 'editor', 'seam-b', order()[1]]}>
        {(entry) =>
          entry === 'editor' ? (
            <Panel><Editor /></Panel>
          ) : entry.startsWith('seam') ? (
            <Separator />
          ) : (
            <Panel
              value={entry}
              size={sizes()[entry]}
              onSizeChange={(size) => setSizes((all) => ({ ...all, [entry]: size }))}
              minSize={160}
            >
              <Handle>⋮⋮</Handle>
            </Panel>
          )
        }
      </For>
    </Group>
  )
}`}
    />
    <p className={ASIDE}>
      Built for Solid 2. A panel moves when its node does, so render the movable
      ones through <code className={CHIP}>For</code> (or any keyed list) rather
      than re-creating them in a new place. The package ships its JSX under the{' '}
      <code className={CHIP}>solid</code> export condition for your own
      compiler, beside compiled browser and server builds.
    </p>
  </Section>
)
