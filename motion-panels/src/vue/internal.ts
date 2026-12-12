import type { InjectionKey, ShallowRef } from 'vue'
import { inject, onScopeDispose, shallowRef } from 'vue'

import type { PanelGroup, PinSource, Sorting } from '../core'

export interface GroupContext {
  group: PanelGroup
  // Fires after the group rendered its children, which may have moved a panel across the filling one.
  onRelayout: (listener: () => void) => () => void
  sorting: () => (Sorting & { carry: (carrying: boolean) => void }) | null
}

export interface Grip {
  item: () => HTMLElement | null
  value: () => unknown
}

export const GroupKey: InjectionKey<GroupContext> = Symbol(
  'motion-panels:group'
)
export const GripKey: InjectionKey<Grip | null> = Symbol('motion-panels:grip')
export const PinKey: InjectionKey<PinSource[]> = Symbol('motion-panels:pin')

export const useGroup = () => {
  const context = inject(GroupKey, null)
  if (!context) {
    throw new Error('Motion Panels: Panel and Separator must be inside a Group')
  }

  return context
}

/** An external store as a shallow ref, released with the component. */
export const useStore = <T>(
  subscribe: (listener: () => void) => () => void,
  get: () => T
): Readonly<ShallowRef<T>> => {
  const value = shallowRef(get())
  onScopeDispose(
    subscribe(() => {
      value.value = get()
    })
  )

  return value
}

export const px = (value: number | string) =>
  typeof value === 'number' ? `${value}px` : value
