# The theme preference is app state in SQLite

The `system` | `light` | `dark` preference is stored as TEXT in the SQLite settings table and read
through the IPC spine, and main applies it with `nativeTheme.themeSource` before the window exists.
The store is the app's memory: a presentation preference kept only in the renderer would be reset by a
cache cleanup and would leave the native chrome and the page disagreeing for a frame, so it is written
where every other setting is and mirrored outward from there in one direction only.
