import type { Accessor } from 'solid-js'
import { createContext, createSignal, onSettled, useContext } from 'solid-js'

import type { PanelGroup, PinSource, Sorting } from '../core'

export interface GroupContextValue {
  group: PanelGroup
  // Fires after the group placed its children, which may have moved a panel across the filling one.
  onRelayout: (listener: () => void) => () => void
  sorting: () => (Sorting & { carry: (carrying: boolean) => void }) | null
}

export interface Grip {
  item: () => HTMLElement | null
  value: () => unknown
}

// oxlint-disable-next-line unicorn/no-null -- null is the provided-but-empty value, undefined reads as no provider
export const GroupContext = createContext<GroupContextValue | null>(null)
// oxlint-disable-next-line unicorn/no-null -- as above
export const GripContext = createContext<Grip | null>(null)
export const PinContext = createContext<PinSource[]>([])

export const useGroup = () => {
  const context = useContext(GroupContext)
  if (!context) {
    throw new Error('Motion Panels: Panel and Separator must be inside a Group')
  }

  return context
}

/** An external store as a signal, subscribed once the component settles. */
export const useStore = <T>(
  subscribe: (listener: () => void) => () => void,
  get: () => T
): Accessor<T> => {
  // The function form reads the store once; a write from the subscription replaces it.
  const [value, setValue] = createSignal<T>(() => get(), { ownedWrite: true })
  const update = () => setValue(() => get())
  onSettled(() => {
    update()

    return subscribe(update)
  })

  return value
}

export const px = (value: number | string) =>
  typeof value === 'number' ? `${value}px` : value

/** `insetInlineEnd` → `inset-inline-end`: Solid writes style keys as CSS property names. */
export const kebab = (name: string) =>
  name.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)
