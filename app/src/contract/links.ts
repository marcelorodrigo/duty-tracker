/**
 * The two addresses the app sends a browser to (#511), in one place because more than one surface
 * uses each: the Help menu links both, the first-run wizard links the guide, and two spellings of one
 * address is how a link rots on one screen and not the other.
 *
 * Both point at `master`, which is a trade the app cannot avoid. A tag's copy would be the guide as it
 * read when that build shipped, but a released app cannot name its own tag without guessing at the
 * version string, and a correction to a published tag is not a correction. The cost is that an older
 * app links a guide describing the current one, so the guide stays additive: it describes screens that
 * still exist, and a change to one of them is a change to the guide in the same pull request.
 */
/** The project itself, for a user who wants to read the source or open an issue. */
export const REPOSITORY_URL = 'https://github.com/marcelorodrigo/duty-tracker'

/** Moving a `java-1.0.0` history into this app, including what to do when an import is refused. */
export const MIGRATION_GUIDE_URL = `${REPOSITORY_URL}/blob/master/docs/migration/docker-to-desktop.md`
