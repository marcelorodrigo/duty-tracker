package updater

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func canonicalTempDir(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	resolved, err := filepath.EvalSymlinks(dir)
	if err != nil {
		t.Fatalf("resolve temp dir: %v", err)
	}

	return resolved
}

func writeTestBundle(t *testing.T, bundlePath, bundleID, version string) {
	t.Helper()
	contents := filepath.Join(bundlePath, "Contents")
	if err := os.MkdirAll(contents, 0o755); err != nil {
		t.Fatal(err)
	}
	plist := `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CFBundleIdentifier</key>
	<string>` + bundleID + `</string>
	<key>CFBundleShortVersionString</key>
	<string>` + version + `</string>
	<key>CFBundleVersion</key>
	<string>` + version + `</string>
</dict>
</plist>
`
	if err := os.WriteFile(filepath.Join(contents, "Info.plist"), []byte(plist), 0o644); err != nil {
		t.Fatal(err)
	}
}

func writeTestExecutable(t *testing.T, executablePath string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(executablePath), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(executablePath, []byte("binary"), 0o755); err != nil {
		t.Fatal(err)
	}
}

func writeTestCurrentApp(t *testing.T, version string) (string, string) {
	t.Helper()
	applications := filepath.Join(canonicalTempDir(t), "Applications")
	bundle := filepath.Join(applications, "Duty Tracker.app")
	executable := filepath.Join(bundle, "Contents", "MacOS", "Duty Tracker")
	writeTestBundle(t, bundle, BundleID, version)
	writeTestExecutable(t, executable)

	return applications, executable
}

func assertPathsExist(t *testing.T, paths ...string) {
	t.Helper()
	for _, path := range paths {
		if _, err := os.Stat(path); err != nil {
			t.Errorf("cleanup removed %s: %v", path, err)
		}
	}
}

func TestCleanupStaleUpdateStagingRemovesAnOlderStagedBundle(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	staleDir := filepath.Join(applications, "wails-update-123")
	writeTestBundle(t, filepath.Join(staleDir, "Duty Tracker.app"), BundleID, "0.6.1")
	unrelated := filepath.Join(applications, "keep.txt")
	if err := os.WriteFile(unrelated, []byte("keep"), 0o644); err != nil {
		t.Fatal(err)
	}

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if !reflect.DeepEqual(removed, []string{staleDir}) {
		t.Fatalf("removed = %v, want [%s]", removed, staleDir)
	}
	if _, err := os.Stat(staleDir); !os.IsNotExist(err) {
		t.Fatalf("stale staging dir still exists: err=%v", err)
	}
	assertPathsExist(t, filepath.Join(applications, "Duty Tracker.app"), unrelated)
}

func TestCleanupStaleUpdateStagingRemovesEqualAndOlderAndKeepsNewer(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	kept := []string{
		filepath.Join(applications, "wails-update-newer"),
		filepath.Join(applications, "wails-update-next-patch"),
	}
	writeTestBundle(t, filepath.Join(kept[0], "Duty Tracker.app"), BundleID, "0.10.0")
	writeTestBundle(t, filepath.Join(kept[1], "Duty Tracker.app"), BundleID, "0.9.1")
	equal := filepath.Join(applications, "wails-update-equal")
	writeTestBundle(t, filepath.Join(equal, "Duty Tracker.app"), BundleID, "0.9.0")
	older := filepath.Join(applications, "wails-update-older")
	writeTestBundle(t, filepath.Join(older, "Duty Tracker.app"), BundleID, "0.8.9")

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if !reflect.DeepEqual(removed, []string{equal, older}) {
		t.Fatalf("removed = %v, want [%s %s]", removed, equal, older)
	}
	assertPathsExist(t, kept...)
}

func TestCleanupStaleUpdateStagingRemovesAllOlderStagedBundles(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	first := filepath.Join(applications, "wails-update-first")
	second := filepath.Join(applications, "wails-update-second")
	newer := filepath.Join(applications, "wails-update-newer")
	writeTestBundle(t, filepath.Join(first, "Duty Tracker.app"), BundleID, "0.6.1")
	writeTestBundle(t, filepath.Join(second, "Duty Tracker.app"), BundleID, "0.8.0")
	writeTestBundle(t, filepath.Join(newer, "Duty Tracker.app"), BundleID, "0.10.0")

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if !reflect.DeepEqual(removed, []string{first, second}) {
		t.Fatalf("removed = %v, want [%s %s]", removed, first, second)
	}
	if _, err := os.Stat(first); !os.IsNotExist(err) {
		t.Fatalf("first stale staging dir still exists: err=%v", err)
	}
	if _, err := os.Stat(second); !os.IsNotExist(err) {
		t.Fatalf("second stale staging dir still exists: err=%v", err)
	}
	assertPathsExist(t, newer)
}

func TestCleanupStaleUpdateStagingContinuesAfterARemovalFailure(t *testing.T) {
	if os.Geteuid() == 0 {
		t.Skip("root can remove read-only staging directories")
	}
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	failing := filepath.Join(applications, "wails-update-a-failing")
	writeTestBundle(t, filepath.Join(failing, "Duty Tracker.app"), BundleID, "0.6.1")
	if err := os.Chmod(failing, 0o555); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(failing, 0o755) })
	older := filepath.Join(applications, "wails-update-b-older")
	writeTestBundle(t, filepath.Join(older, "Duty Tracker.app"), BundleID, "0.6.1")

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err == nil {
		t.Fatal("CleanupStaleUpdateStaging succeeded despite an unremovable staging dir")
	}
	if !reflect.DeepEqual(removed, []string{older}) {
		t.Fatalf("removed = %v, want [%s]", removed, older)
	}
	if _, err := os.Stat(older); !os.IsNotExist(err) {
		t.Fatalf("second stale staging dir still exists: err=%v", err)
	}
	assertPathsExist(t, failing)
}

func TestCleanupStaleUpdateStagingRequiresTheInstalledBundleIdentifier(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	other := filepath.Join(applications, "wails-update-other")
	writeTestBundle(t, filepath.Join(other, "Duty Tracker.app"), "com.example.other", "0.1.0")

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if len(removed) != 0 {
		t.Fatalf("removed = %v, want none", removed)
	}
	assertPathsExist(t, other)
}

func TestCleanupStaleUpdateStagingIgnoresNonStagingSiblings(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	backup := filepath.Join(applications, "Duty Tracker backup.app")
	writeTestBundle(t, backup, BundleID, "0.1.0")
	partial := filepath.Join(applications, "wails-update-partial")
	if err := os.MkdirAll(partial, 0o755); err != nil {
		t.Fatal(err)
	}

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if len(removed) != 0 {
		t.Fatalf("removed = %v, want none", removed)
	}
	assertPathsExist(t, backup, partial)
}

func TestCleanupStaleUpdateStagingSkipsMissingMalformedOrInvalidStagedBundles(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	missingPlist := filepath.Join(applications, "wails-update-missing")
	if err := os.MkdirAll(filepath.Join(missingPlist, "Duty Tracker.app", "Contents"), 0o755); err != nil {
		t.Fatal(err)
	}
	malformedPlist := filepath.Join(applications, "wails-update-malformed")
	writeTestBundle(t, filepath.Join(malformedPlist, "Duty Tracker.app"), BundleID, "0.6.1")
	if err := os.WriteFile(filepath.Join(malformedPlist, "Duty Tracker.app", "Contents", "Info.plist"), []byte("not xml"), 0o644); err != nil {
		t.Fatal(err)
	}
	invalidVersion := filepath.Join(applications, "wails-update-invalid-version")
	writeTestBundle(t, filepath.Join(invalidVersion, "Duty Tracker.app"), BundleID, "dev")
	prerelease := filepath.Join(applications, "wails-update-prerelease")
	writeTestBundle(t, filepath.Join(prerelease, "Duty Tracker.app"), BundleID, "0.9.1-beta")
	signedComponent := filepath.Join(applications, "wails-update-signed-component")
	writeTestBundle(t, filepath.Join(signedComponent, "Duty Tracker.app"), BundleID, "0.8.+1")
	nestedPlist := filepath.Join(applications, "wails-update-nested-plist")
	nestedContents := filepath.Join(nestedPlist, "Duty Tracker.app", "Contents")
	if err := os.MkdirAll(nestedContents, 0o755); err != nil {
		t.Fatal(err)
	}
	nested := `<plist version="1.0"><dict>
	<key>nested</key><dict>
		<key>CFBundleIdentifier</key><string>` + BundleID + `</string>
		<key>CFBundleShortVersionString</key><string>0.6.1</string>
	</dict>
</dict></plist>`
	if err := os.WriteFile(filepath.Join(nestedContents, "Info.plist"), []byte(nested), 0o644); err != nil {
		t.Fatal(err)
	}
	multipleApps := filepath.Join(applications, "wails-update-multiple-apps")
	writeTestBundle(t, filepath.Join(multipleApps, "Duty Tracker.app"), BundleID, "0.6.1")
	writeTestBundle(t, filepath.Join(multipleApps, "Other.app"), "com.example.other", "0.1.0")

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if len(removed) != 0 {
		t.Fatalf("removed = %v, want none", removed)
	}
	assertPathsExist(t, missingPlist, malformedPlist, invalidVersion, prerelease, signedComponent, nestedPlist, multipleApps)
}

func TestCleanupStaleUpdateStagingDoesNotFollowSymlinks(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	outside := filepath.Join(canonicalTempDir(t), "outside")
	outsideFile := filepath.Join(outside, "keep")
	if err := os.MkdirAll(outside, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(outsideFile, []byte("keep"), 0o644); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outside, filepath.Join(applications, "wails-update-linked")); err != nil {
		t.Skipf("symlink unsupported: %v", err)
	}

	outsideApp := filepath.Join(canonicalTempDir(t), "Duty Tracker.app")
	writeTestBundle(t, outsideApp, BundleID, "0.6.1")
	linkedAppStaging := filepath.Join(applications, "wails-update-linked-app")
	if err := os.MkdirAll(linkedAppStaging, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(outsideApp, filepath.Join(linkedAppStaging, "Duty Tracker.app")); err != nil {
		t.Skipf("symlink unsupported: %v", err)
	}

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if len(removed) != 0 {
		t.Fatalf("removed = %v, want none", removed)
	}
	assertPathsExist(t, outsideFile, outsideApp, linkedAppStaging)
}

func TestCleanupStaleUpdateStagingNeverRemovesTheRunningCopy(t *testing.T) {
	applications := filepath.Join(canonicalTempDir(t), "Applications")
	runDir := filepath.Join(applications, "wails-update-current")
	runBundle := filepath.Join(runDir, "Duty Tracker.app")
	executable := filepath.Join(runBundle, "Contents", "MacOS", "Duty Tracker")
	writeTestBundle(t, runBundle, BundleID, "0.6.1")
	writeTestExecutable(t, executable)

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if len(removed) != 0 {
		t.Fatalf("removed = %v, want none", removed)
	}
	assertPathsExist(t, runBundle)
}

func TestCleanupStaleUpdateStagingIgnoresNonBundleExecutablePaths(t *testing.T) {
	executable := filepath.Join(canonicalTempDir(t), "bin", "duty-tracker")
	writeTestExecutable(t, executable)

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if len(removed) != 0 {
		t.Fatalf("removed = %v, want none", removed)
	}
}

func TestCleanupStaleUpdateStagingRejectsInvalidArguments(t *testing.T) {
	if _, err := CleanupStaleUpdateStaging("", "0.9.0"); err == nil {
		t.Fatal("CleanupStaleUpdateStaging accepted an empty executable path")
	}

	applications, executable := writeTestCurrentApp(t, "0.9.0")
	older := filepath.Join(applications, "wails-update-older")
	writeTestBundle(t, filepath.Join(older, "Duty Tracker.app"), BundleID, "0.6.1")

	for _, version := range []string{"", "dev", "1.2", "0.+1.0"} {
		if _, err := CleanupStaleUpdateStaging(executable, version); err == nil {
			t.Fatalf("CleanupStaleUpdateStaging accepted current version %q", version)
		}
	}
	assertPathsExist(t, older)
}

func TestCleanupStaleUpdateStagingFindsStagedBundleByBundleIdentifier(t *testing.T) {
	applications := filepath.Join(canonicalTempDir(t), "Applications")
	currentBundle := filepath.Join(applications, "Renamed Duty Tracker.app")
	executable := filepath.Join(currentBundle, "Contents", "MacOS", "Duty Tracker")
	writeTestBundle(t, currentBundle, BundleID, "0.9.0")
	writeTestExecutable(t, executable)
	staleDir := filepath.Join(applications, "wails-update-123")
	writeTestBundle(t, filepath.Join(staleDir, "Duty Tracker.app"), BundleID, "0.6.1")

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if !reflect.DeepEqual(removed, []string{staleDir}) {
		t.Fatalf("removed = %v, want [%s]", removed, staleDir)
	}
	if _, err := os.Stat(staleDir); !os.IsNotExist(err) {
		t.Fatalf("stale staging dir still exists: err=%v", err)
	}
}

func TestCleanupStaleUpdateStagingUsesCFBundleVersionFallback(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	staleDir := filepath.Join(applications, "wails-update-fallback")
	contents := filepath.Join(staleDir, "Duty Tracker.app", "Contents")
	if err := os.MkdirAll(contents, 0o755); err != nil {
		t.Fatal(err)
	}
	plist := `<plist version="1.0"><dict>
	<key>CFBundleVersion</key><string>0.7.0</string>
	<key>CFBundleIdentifier</key><string>` + BundleID + `</string>
</dict></plist>`
	if err := os.WriteFile(filepath.Join(contents, "Info.plist"), []byte(plist), 0o644); err != nil {
		t.Fatal(err)
	}

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if !reflect.DeepEqual(removed, []string{staleDir}) {
		t.Fatalf("removed = %v, want [%s]", removed, staleDir)
	}
}
