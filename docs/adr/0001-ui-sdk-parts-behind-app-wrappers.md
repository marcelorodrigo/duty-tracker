# UI building blocks are `@ui-sdk/vue` parts behind renderer-local `App*` wrappers

The renderer is built from `@ui-sdk/vue` headless parts composed behind a renderer-local `App*` wrapper
layer over Tailwind, and a gap is filled from `@ui-sdk/core` rather than from a second component
library. The parts ship behaviour — focus trap, inert background, keyboard and disabled semantics —
but no look, so one wrapper layer is the only place a component class is written and the only place a
prop can become a colour. A gap is filled from `@ui-sdk/core` rather than from a second UI library,
because two libraries would mean two focus behaviours, two sets of disabled semantics and two more
places a colour can enter.
