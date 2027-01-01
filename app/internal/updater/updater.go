// Package updater holds the pure updater policy shared by the shell wiring: the manifest
// endpoint, the embedded trust root, the obsolete-cache and stale update staging cleanup, and the
// numeric version comparison that classifies stale staged copies. Signature verification and the
// swap stay in Wails' own updater; nothing here imports the Wails packages or the application
// shell.
package updater

import (
	_ "embed"
	"errors"
	"os"
	"path/filepath"
)

// ManifestURL is the pure Wails Update Manifest published with every release. The package task
// replaces it with the repository variable WAILS_STATIC_MANIFEST_URL when that is set, as the
// fallback for an endpoint that drops the updater's query parameters.
var ManifestURL = "https://github.com/marcelorodrigo/duty-tracker/releases/latest/download/latest.json"

// BundleID is the app's bundle identifier, shared with the installed app. macOS also names the
// per-bundle cache directory after it.
const BundleID = "com.marcelorodrigo.dutytracker"

const obsoleteUpdaterDirectory = "updater"

// updaterPublicKey is the PKIX PEM public key generated once with `wails3 updater genkey`. The
// matching private key is a release secret outside the repository.
//
//go:embed updater.pub.pem
var updaterPublicKey []byte

// PublicKey returns the compiled-in trust root as PKIX PEM bytes for updater.Config.PublicKey.
func PublicKey() []byte {
	return append([]byte(nil), updaterPublicKey...)
}

// CleanupObsoleteUpdaterCache removes an old pending-update cache left under the bundle-id cache
// directory. It deletes only the updater/ subtree and leaves every sibling cache (including
// WKWebView's) untouched. Running it on later launches is a no-op.
func CleanupObsoleteUpdaterCache(cacheHome string) error {
	if cacheHome == "" {
		return errors.New("updater: cache home is empty")
	}

	obsolete := filepath.Join(cacheHome, BundleID, obsoleteUpdaterDirectory)

	return os.RemoveAll(obsolete)
}
