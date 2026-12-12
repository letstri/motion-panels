import type { JSX } from '@solidjs/web'
import { omit, onSettled, Show, useContext } from 'solid-js'

import { attachHandle } from '../core'
import type { Grip } from './internal'
import { GripContext, useGroup } from './internal'

export type HandleProps = Omit<
  JSX.ButtonHTMLAttributes<HTMLButtonElement>,
  'style'
> & {
  style?: JSX.CSSProperties
}

const Button = (props: HandleProps & { grip: Grip }) => {
  const { group, sorting } = useGroup()
  const rest = omit(props, 'grip', 'ref', 'style')
  let element: HTMLButtonElement | undefined
  // The group a carry began in is the one to hand back its pointer events, even if it has stopped sorting since.
  let carrying: ((carrying: boolean) => void) | undefined
  const onCarry = (next: boolean) => {
    if (next) {
      carrying = sorting()?.carry
    }
    carrying?.(next)
    if (!next) {
      carrying = undefined
    }
  }

  onSettled(() =>
    element
      ? attachHandle(element, {
          axes: group.axes,
          item: props.grip.item,
          onCarry,
          sorting,
          value: props.grip.value,
        })
      : undefined
  )

  const named = () => {
    const value = props.grip.value()

    return typeof value === 'string' || typeof value === 'number'
      ? `Move ${value}`
      : 'Move panel'
  }

  return (
    <button
      aria-label={named()}
      type="button"
      {...rest}
      ref={(node: HTMLButtonElement) => {
        element = node
        const { ref } = props
        if (typeof ref === 'function') {
          ;(ref as (node: HTMLButtonElement) => void)(node)
        }
      }}
      style={{ cursor: 'grab', 'touch-action': 'none', ...props.style }}
    />
  )
}

/**
 * The grip that moves a panel. Inside a panel that carries a value, in a group
 * with an order, pressing it carries the panel along the axis and the arrow
 * keys move it a place at a time. Anywhere else it renders nothing.
 */
export const Handle = (props: HandleProps) => {
  const { sorting } = useGroup()
  const grip = useContext(GripContext)

  return (
    <Show when={grip && grip.value() !== undefined && sorting() !== null}>
      <Button {...props} grip={grip!} />
    </Show>
  )
}
