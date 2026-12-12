export const API: {
  name: string
  note?: string
  props: [string, string, string][]
}[] = [
  {
    name: 'Group',
    props: [
      [
        'orientation',
        `'horizontal' | 'vertical'`,
        'Axis the panels split on. Groups nest.',
      ],
      [
        'transition',
        'Transition',
        'Timing of the reorder trip: keyed children rendered in a new order travel there. Defaults to the house curve.',
      ],
      [
        'reorder',
        'boolean (default true)',
        'Pass false and reordered children jump to their new place instead of travelling, with nothing measured on the way.',
      ],
      [
        'order',
        'V[]',
        'The order the movable panels read in, one entry per panel that may move. A panel left out of it stays where it is, which is how the filling panel keeps its place.',
      ],
      [
        'onOrderChange',
        '(order: V[]) => void',
        'The new order, after a drag or an arrow key carried a panel past its neighbour. Hand it straight to your setState: render the panels in that order and they travel there. With an order set, the group hands the trip to motion and leaves its own alone.',
      ],
    ],
  },
  {
    name: 'Panel',
    props: [
      [
        'size',
        'number | string',
        'Current size, in pixels or as a percentage of the group extent. A percentage follows the group as it resizes. Omit it and the panel fills what is left.',
      ],
      [
        'onFoldEnd',
        '() => void',
        'The panel finished travelling to its size — a fold, an unfold, or the settle after a drag. Sequence work on it instead of guessing at a duration: wait for the fold before reordering, and nothing moves while a panel is still closing.',
      ],
      [
        'onSizeChange',
        '(size: number | string) => void',
        'Called with the new size as a drag or key press lands, in the form size was given: a number reports pixels, a percent string reports a percentage. A wrapper component reading ComponentProps sees the pixel form; one that forwards percentages takes PanelProps<Size>.',
      ],
      [
        'defaultSize',
        'number | string',
        'Size a double-click on the separator resets to. Defaults to the size the panel mounted with.',
      ],
      [
        'minSize / maxSize',
        'number | string',
        'Drag and keyboard bounds, in pixels or as a percentage of the group extent. Both clamp to the room the other panels leave, and max defaults to all of it.',
      ],
      [
        'overshoot',
        'boolean | number (default 22)',
        'A drag that reaches minSize or maxSize keeps stretching a little past it, then springs back on release, so the edge shows it has run out rather than looking stuck. A number sets how far that stretch reaches, in pixels; false or 0 stops the drag dead at the bound.',
      ],
      [
        'collapsed',
        'boolean',
        'Folds the panel to zero, or to collapsedSize. Dragging below half of minSize (half the way down to collapsedSize) sets it too, once onCollapsedChange is there to hear it.',
      ],
      [
        'collapsedSize',
        'number | string (default 0)',
        'What collapsed folds the panel to, in pixels or as a percentage of the group: a rail of icons instead of nothing. Above zero the content stays mounted and follows the size through the fold, so it lays itself out anew as it narrows instead of being clipped at the open size.',
      ],
      [
        'onCollapsedChange',
        '(collapsed: boolean) => void',
        'Required for drag-to-collapse and Enter-to-toggle.',
      ],
      [
        'keepMounted',
        'boolean (default true)',
        'Keeps the content mounted once the panel has been open, clipped at zero while collapsed, so reopening costs no mount: the fold animates it between initial (or exit) and animate. A panel that has never been open mounts nothing, and one that mounts open skips its entrance. Pass false to unmount on every close instead.',
      ],
      [
        'transition',
        'Transition',
        'Timing of the fold. Defaults to the house curve.',
      ],
      [
        'initial / animate / exit',
        'motion props',
        'Applied to the content while the panel folds.',
      ],
      [
        'value',
        'unknown',
        'This panel entry in the group order. Given one, the panel becomes a motion reorder item that a Handle inside it can carry. Without one it never moves.',
      ],
      [
        'pin',
        'boolean',
        'Holds the whole content still instead of laying it out on every frame, with the panel edge clipping it: a fold lays it out once at the size it ends with (filling panels), a drag holds it at the size it began with and lays it out again when it ends (filling and sized panels). For a framed panel, put a Pin around the heavy part instead.',
      ],
    ],
  },
  {
    name: 'Handle',
    note: "The grip that moves a panel. Renders a motion button, so anything inside it is yours, and aria-label defaults to the panel value — 'Move files' for a panel valued files — or to 'Move panel' where the value is not a string or a number. Put one anywhere inside a panel that carries a value: pressing it starts motion's reorder drag, and the arrow keys along the group axis move the panel a place at a time. Inside a panel with no value, or a group with no order, it renders nothing at all. While a panel is carried, its group takes no pointer events, so nothing lights up under it.",
    props: [],
  },
  {
    name: 'Pin',
    note: 'A div that holds still while any panel around it drags or folds, so what it wraps lays out at the start and end of the motion instead of on every frame. Place it around the expensive part of a panel (an editor, a virtualised list, a chart) and leave the frame, headers and toolbars outside it: they keep following the pointer. While held it keeps its start edge, its parent clips the far end, and once the motion pauses it lays out once at the size on screen. Outside a Group it is a plain div.',
    props: [],
  },
  {
    name: 'Separator',
    note: "No props of its own beyond transition; the rest reaches a motion div, and aria-label defaults to 'Resize panel'. Optional: rendered between two panels it resizes the sized one and sits over its edge without taking flow space, and a flex gap on the group opens on both sides of it, so the seam is twice the gap with the grip in its middle. It keeps aria-valuenow, aria-valuetext and aria-valuemin current, adds aria-valuemax once the panel has a maxSize, and marks itself with data-resizing and data-crossing.",
    props: [],
  },
  {
    name: 'motion-panels',
    note: 'The core, for an adapter or for plain DOM. Nothing here imports a framework.',
    props: [
      [
        'createPanelGroup',
        '(orientation?) => PanelGroup',
        'The shared registry: axes, the filling panel motion values, the sized panels by side.',
      ],
      [
        'createPanel',
        '(group, options) => PanelController',
        'One panel state machine: bounds, drag, keyboard, folds, collapse.',
      ],
      [
        'controller.attach',
        '(element) => () => void',
        'Reads the panel place in the group and registers it. Returns the detach.',
      ],
      [
        'controller.sync',
        '(options) => void',
        'Feeds new options in. Changing the target starts a fold.',
      ],
      [
        'controller.motion',
        '{ content, size }',
        'MotionValues for the panel and its content. Bind size to width or height.',
      ],
      [
        'controller.bounds',
        '() => { min, max }',
        'The bounds in pixels, percentages resolved and clamped to the room the other panels leave.',
      ],
      [
        'controller.target',
        'number',
        'The size the panel is settling on, collapsedSize (0 by default) while collapsed. What a separator reports as aria-valuenow.',
      ],
      [
        'controller.reset',
        '() => void',
        'Calls onSizeChange with defaultSize, or the size the panel mounted with. The double-click.',
      ],
      [
        'controller.reach',
        'number | null',
        'The largest size the drag or fold under way can take the panel to, null at rest.',
      ],
      [
        'controller.state',
        '{ bare, dragging, end, folding }',
        'Read it through subscribe. A frozen object, replaced only when it changes.',
      ],
      [
        'controller.subscribe',
        '(listener) => () => void',
        'Fires when the state or the target changes. This is the store useSyncExternalStore reads.',
      ],
      [
        'controller.destroy',
        '() => void',
        'Drops the listeners and any drag veil the panel still holds. Call it after the detach.',
      ],
      [
        'controller.drag',
        '{ start, move, end, cancel }',
        'Pointer drag, in the units your gesture layer reports.',
      ],
      [
        'controller.resizeByKey',
        '(event) => void',
        'Arrows, Shift, PageUp / PageDown, Home / End, Enter. Takes any KeyboardEvent.',
      ],
      [
        'attachSeparator',
        '(element, group, own?) => () => void',
        'Wires a separator element: pointer drags and crossings, keyboard, double-click reset, live aria-value and data attributes. Without own it resizes the panel its slot sits beside. Returns the detach.',
      ],
      [
        'attachHandle',
        '(handle, { axes, item, value, sorting, onCarry? }) => () => void',
        'Wires a Handle: a pointer carries the item along the axis and swaps it past the middle of the next movable panel, the arrow keys move it a place, and the focus stays on the handle as the panel moves. The order only changes through sorting().onOrderChange. How the Vue and Solid Handles work.',
      ],
      [
        'registerItem',
        '(element, value) => () => void',
        'Marks a panel as a movable entry of its group, the neighbours a carry can swap with. Returns the unregister.',
      ],
      [
        'reorder',
        '{ measure, play }',
        'The reorder trip for plain DOM: measure the group children before the order changes, play the slide after.',
      ],
      [
        'timing / TRANSITION',
        '(transition?) => Transition',
        'The house curve — 250ms on a custom ease — or instant under prefers-reduced-motion.',
      ],
      [
        'FILL_ATTRIBUTE / SEPARATOR_ATTRIBUTE',
        'string',
        'Mark the filling panel and a separator slot. Sized panels read the first one to find the edge they drag.',
      ],
      [
        'edgeSize',
        '() => number',
        'Thickness of the drag area a bare panel puts on its edge: 8px for a mouse, 20px for a finger.',
      ],
      [
        'coarsePointer / reducedMotion',
        '{ get, subscribe }',
        'The two media queries the panels watch, as stores you can read from a component.',
      ],
      [
        'grips',
        'registry',
        'Rect-cached hit testing behind crossings, used by attachSeparator: register, at, mark, partners, state, invalidate, subscribe.',
      ],
    ],
  },
]
