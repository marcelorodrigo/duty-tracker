/**
 * The two addresses the app sends a browser to (#511), in one place because more than one surface
 * uses each: the Help menu links both, the first-run wizard links the guide, and two spellings of one
 * address is how a link rots on one screen and not the other.
 *
 * They point at `master`, not at a tag: the guide is documentation about the app that is running, so
 * it is corrected in place, and a tag's copy would describe whatever the app was two releases ago.
 * Nothing else in `src/` names a GitHub URL — the updater's manifest URL is a file it verifies, not
 * documentation, and lives with the updater.
 */
/** The project itself, for a user who wants to read the source or open an issue. */
export const REPOSITORY_URL = 'https://github.com/marcelorodrigo/duty-tracker'

/** Moving a `java-1.0.0` history into this app, including what to do when an import is refused. */
export const MIGRATION_GUIDE_URL = `${REPOSITORY_URL}/blob/master/docs/migration/docker-to-desktop.md`
