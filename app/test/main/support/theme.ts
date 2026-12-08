import type { ThemeApplier } from '../../../src/main/usecase/theme/set'

/** A suite that does not assert on `nativeTheme` passes this; the app always passes the real one. */
export const ignoreTheme: ThemeApplier = () => {}
