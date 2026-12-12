/**
 * Shared by the adapter suites: a row laid out by hand, since happy-dom does
 * no layout. Sized panels take their style width, the filling panel 800, a
 * separator slot nothing, inside a group 1000 wide marked data-group.
 */
import { afterAll, beforeAll, beforeEach, vi } from 'vitest'

export const GROUP = 1000
export const FILL = 800

/** Lays the group children out in a row: sized panels at their width, the fill at 800, separators at 0. */
const widthOf = (element: Element) =>
  'motionPanelsFill' in (element as HTMLElement).dataset
    ? FILL
    : // oxlint-disable-next-line unicorn/prefer-number-coercion -- a style width carries its unit
      Number.parseFloat((element as HTMLElement).style.width) || 0

const leftOf = (element: Element) => {
  let left = 0
  let sibling = element.previousElementSibling
  while (sibling) {
    left += widthOf(sibling)
    sibling = sibling.previousElementSibling
  }

  return left
}

const marked = (element: Element | null) =>
  !!element && 'group' in (element as HTMLElement).dataset

const inGroup = (element: Element) => marked(element.parentElement)

export const layOut = () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(
      function clientWidth(this: HTMLElement) {
        return marked(this) ? GROUP : 0
      }
    )
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(
      function offsetLeft(this: HTMLElement) {
        return inGroup(this) ? leftOf(this) : 0
      }
    )
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
      function offsetWidth(this: HTMLElement) {
        return inGroup(this) ? widthOf(this) : 0
      }
    )
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function getBoundingClientRect(this: Element) {
        const left = inGroup(this) ? leftOf(this) : 0
        const width = inGroup(this) ? widthOf(this) : 0

        return DOMRect.fromRect({ height: 0, width, x: left, y: 0 })
      }
    )
    HTMLElement.prototype.setPointerCapture = vi.fn()
  })

  // happy-dom fires finish on a canceled animation, which motion's WAAPI path does not survive: tween on the main thread instead.
  const { animate: waapi } = Element.prototype
  beforeAll(() => {
    // oxlint-disable-next-line typescript/no-dynamic-delete -- removed so motion's feature check reads no WAAPI
    delete (Element.prototype as Partial<Element>).animate
  })
  afterAll(() => {
    Element.prototype.animate = waapi
  })
}

export const pointer = (
  type: string,
  clientX: number,
  init: PointerEventInit = {}
) =>
  new PointerEvent(type, {
    bubbles: true,
    button: 0,
    clientX,
    clientY: 0,
    pointerId: 1,
    ...init,
  })

export const key = (
  target: Element,
  name: string,
  init: KeyboardEventInit = {}
) => {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    key: name,
    ...init,
  })
  target.dispatchEvent(event)

  return event
}

export const query = (root: Element, selector: string) =>
  root.querySelector<HTMLElement>(selector)!

export const all = (root: Element, selector: string) => [
  ...root.querySelectorAll<HTMLElement>(selector),
]
