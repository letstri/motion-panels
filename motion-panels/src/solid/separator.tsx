/* oxlint-disable jsx-a11y/prefer-tag-over-role -- hr is void: cannot be focused or hold the grip line */
/* oxlint-disable jsx-a11y/no-noninteractive-tabindex -- a focusable separator is a widget: the arrow keys resize it */
import type { JSX } from '@solidjs/web'
import { omit, onSettled } from 'solid-js'

import type { PanelController } from '../core'
import { attachSeparator } from '../core'
import { kebab, useGroup } from './internal'

export type SeparatorProps = Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  'style'
> & {
  style?: JSX.CSSProperties
}

type GripProps = SeparatorProps & { end?: boolean; own?: PanelController }

const Grip = (props: GripProps) => {
  const { group } = useGroup()
  const { axes } = group
  const rest = omit(props, 'end', 'own', 'ref', 'style')
  let element: HTMLDivElement | undefined

  onSettled(() =>
    element ? attachSeparator(element, group, props.own) : undefined
  )

  const slot = {
    display: 'flex',
    'flex-direction': axes.direction,
    'justify-content': 'center',
    [axes.extent]: '0',
  }

  const grip = (
    <div
      aria-label="Resize panel"
      tabindex={0}
      {...rest}
      ref={(node: HTMLDivElement) => {
        element = node
        const { ref } = props
        if (typeof ref === 'function') {
          ;(ref as (node: HTMLDivElement) => void)(node)
        }
      }}
      role="separator"
      aria-orientation={axes.separator}
      style={{
        cursor: axes.cursor,
        'flex-shrink': '0',
        'touch-action': 'none',
        ...props.style,
      }}
    />
  )

  return props.own ? (
    <div
      style={{
        ...slot,
        position: 'absolute',
        [kebab(`inset${axes.axis}${props.end ? 'End' : 'Start'}`)]: '0',
        [kebab(`inset${axes.crossAxis}`)]: '0',
      }}
    >
      {grip}
    </div>
  ) : (
    <div data-motion-panels-separator="" style={{ ...slot, flex: 'none' }}>
      {grip}
    </div>
  )
}

/**
 * The grip between two panels. Props reach the grip element; it resizes the
 * sized panel beside it and keeps its aria-value attributes current.
 */
export const Separator = (props: SeparatorProps) => <Grip {...props} />

/** The drag area a panel with no separator beside it puts on its own edge. */
export const Edge = (props: GripProps) => <Grip {...props} />
