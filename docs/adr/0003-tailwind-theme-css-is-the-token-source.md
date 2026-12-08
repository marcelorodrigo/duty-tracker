# `@theme` CSS is the only source of design tokens

`app/src/renderer/src/assets/css/tokens.css` is the machine truth for colours, the type ramp, radii and
fonts, exported to screens as Tailwind utilities through `@theme inline`, and prose carries only the
rules a token cannot express. There is no design-token JSON and no design-tool round-trip, so a token
cannot exist in two places and drift: the compiler and a guard test reject a primitive reached for
directly or a colour written where it was convenient.
