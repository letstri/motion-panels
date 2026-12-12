import type { JSX } from '@solidjs/web'
import { omit, onSettled, useContext } from 'solid-js'

import { attachPin } from '../core'
import { PinContext } from './internal'

export type PinProps = JSX.HTMLAttributes<HTMLDivElement>

/**
 * A div that holds still while a panel around it drags or folds, so what it
 * wraps lays out at the start and end of the motion instead of on every frame.
 */
export const Pin = (props: PinProps) => {
  const sources = useContext(PinContext)
  const rest = omit(props, 'ref')
  let element: HTMLDivElement | undefined

  onSettled(() => (element ? attachPin(element, sources) : undefined))

  return (
    <div
      {...rest}
      ref={(node: HTMLDivElement) => {
        element = node
        const { ref } = props
        if (typeof ref === 'function') {
          ;(ref as (node: HTMLDivElement) => void)(node)
        }
      }}
    />
  )
}
