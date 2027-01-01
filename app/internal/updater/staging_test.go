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
	writeTestBundle(t, bundle, CacheBundleID, version)
	writeTestExecutable(t, executable)

	return applications, executable
}

func TestCleanupStaleUpdateStagingRemovesAnOlderStagedBundle(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	staleDir := filepath.Join(applications, "wails-update-123")
	writeTestBundle(t, filepath.Join(staleDir, "Duty Tracker.app"), CacheBundleID, "0.6.1")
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
	for _, kept := range []string{filepath.Join(applications, "Duty Tracker.app"), unrelated} {
		if _, err := os.Stat(kept); err != nil {
			t.Errorf("cleanup removed %s: %v", kept, err)
		}
	}
}

func TestCleanupStaleUpdateStagingKeepsEqualAndNewerStagedBundles(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	kept := []string{
		filepath.Join(applications, "wails-update-equal"),
		filepath.Join(applications, "wails-update-newer"),
		filepath.Join(applications, "wails-update-prerelease"),
	}
	versions := []string{"0.9.0", "0.10.0", "0.9.1-beta"}
	for index, dir := range kept {
		writeTestBundle(t, filepath.Join(dir, "Duty Tracker.app"), CacheBundleID, versions[index])
	}
	older := filepath.Join(applications, "wails-update-older")
	writeTestBundle(t, filepath.Join(older, "Duty Tracker.app"), CacheBundleID, "0.8.9")

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if !reflect.DeepEqual(removed, []string{older}) {
		t.Fatalf("removed = %v, want [%s]", removed, older)
	}
	for _, dir := range kept {
		if _, err := os.Stat(dir); err != nil {
			t.Errorf("cleanup removed %s: %v", dir, err)
		}
	}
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
	if _, err := os.Stat(other); err != nil {
		t.Fatalf("cleanup removed another app's staging dir: %v", err)
	}
}

func TestCleanupStaleUpdateStagingIgnoresNonStagingSiblings(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	backup := filepath.Join(applications, "Duty Tracker backup.app")
	writeTestBundle(t, backup, CacheBundleID, "0.1.0")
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
	for _, kept := range []string{backup, partial} {
		if _, err := os.Stat(kept); err != nil {
			t.Errorf("cleanup removed %s: %v", kept, err)
		}
	}
}

func TestCleanupStaleUpdateStagingSkipsUnreadableOrInvalidStagedBundles(t *testing.T) {
	applications, executable := writeTestCurrentApp(t, "0.9.0")

	missingPlist := filepath.Join(applications, "wails-update-missing")
	if err := os.MkdirAll(filepath.Join(missingPlist, "Duty Tracker.app", "Contents"), 0o755); err != nil {
		t.Fatal(err)
	}
	malformedPlist := filepath.Join(applications, "wails-update-malformed")
	writeTestBundle(t, filepath.Join(malformedPlist, "Duty Tracker.app"), CacheBundleID, "0.6.1")
	if err := os.WriteFile(filepath.Join(malformedPlist, "Duty Tracker.app", "Contents", "Info.plist"), []byte("not xml"), 0o644); err != nil {
		t.Fatal(err)
	}
	invalidVersion := filepath.Join(applications, "wails-update-invalid-version")
	writeTestBundle(t, filepath.Join(invalidVersion, "Duty Tracker.app"), CacheBundleID, "dev")

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if len(removed) != 0 {
		t.Fatalf("removed = %v, want none", removed)
	}
	for _, kept := range []string{missingPlist, malformedPlist, invalidVersion} {
		if _, err := os.Stat(kept); err != nil {
			t.Errorf("cleanup removed %s: %v", kept, err)
		}
	}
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
	writeTestBundle(t, outsideApp, CacheBundleID, "0.6.1")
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
	for _, kept := range []string{outsideFile, outsideApp, linkedAppStaging} {
		if _, err := os.Stat(kept); err != nil {
			t.Errorf("cleanup followed a symlink and removed %s: %v", kept, err)
		}
	}
}

func TestCleanupStaleUpdateStagingNeverRemovesTheRunningCopy(t *testing.T) {
	applications := filepath.Join(canonicalTempDir(t), "Applications")
	runDir := filepath.Join(applications, "wails-update-current")
	runBundle := filepath.Join(runDir, "Duty Tracker.app")
	executable := filepath.Join(runBundle, "Contents", "MacOS", "Duty Tracker")
	writeTestBundle(t, runBundle, CacheBundleID, "0.6.1")
	writeTestExecutable(t, executable)

	removed, err := CleanupStaleUpdateStaging(executable, "0.9.0")
	if err != nil {
		t.Fatalf("CleanupStaleUpdateStaging: %v", err)
	}
	if len(removed) != 0 {
		t.Fatalf("removed = %v, want none", removed)
	}
	if _, err := os.Stat(runBundle); err != nil {
		t.Fatalf("cleanup removed the running bundle: %v", err)
	}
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
	writeTestBundle(t, filepath.Join(older, "Duty Tracker.app"), CacheBundleID, "0.6.1")

	for _, version := range []string{"", "dev", "1.2"} {
		if _, err := CleanupStaleUpdateStaging(executable, version); err == nil {
			t.Fatalf("CleanupStaleUpdateStaging accepted current version %q", version)
		}
	}
	if _, err := os.Stat(older); err != nil {
		t.Fatalf("invalid arguments removed a staging dir: %v", err)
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
	<key>CFBundleIdentifier</key><string>` + CacheBundleID + `</string>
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
