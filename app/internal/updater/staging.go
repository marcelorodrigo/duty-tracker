package updater

import (
	"encoding/xml"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

const (
	stagingDirectoryPrefix = "wails-update-"
	// maxBundleAncestorDepth bounds the walk from Contents/MacOS/<exe> to the .app directory.
	maxBundleAncestorDepth = 4
	maxInfoPlistBytes      = 1 << 20
)

// stagingVersion is a numeric MAJOR.MINOR.PATCH version; prerelease and build suffixes are not
// parsed and are treated as unparseable so their staging directories are left alone.
type stagingVersion [3]int

type plistNode struct {
	XMLName xml.Name
	Text    string `xml:",chardata"`
}

type plistDict struct {
	Nodes []plistNode `xml:",any"`
}

// CleanupStaleUpdateStaging removes Wails updater staging directories beside the running app
// bundle that still hold a copy of Duty Tracker that is not newer than the running app. A staged
// bundle must carry the installed bundle identifier, so pending newer update payloads, other
// applications and unreadable or symlinked directories are never touched.
func CleanupStaleUpdateStaging(executablePath, currentVersion string) ([]string, error) {
	if executablePath == "" {
		return nil, errors.New("updater: executable path is empty")
	}
	current, ok := parseVersion(currentVersion)
	if !ok {
		return nil, fmt.Errorf("updater: current version %q is not a version", currentVersion)
	}

	bundlePath, ok := appBundleFromExecutable(executablePath)
	if !ok {
		return nil, nil
	}
	bundleID, _, err := readBundleIdentity(filepath.Join(bundlePath, "Contents", "Info.plist"))
	if err != nil || bundleID != BundleID {
		return nil, nil
	}

	stagingParent := filepath.Dir(bundlePath)
	entries, err := os.ReadDir(stagingParent)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}

		return nil, fmt.Errorf("updater: read staging parent %s: %w", stagingParent, err)
	}

	removed := make([]string, 0)
	var failures []error
	for _, entry := range entries {
		if !strings.HasPrefix(entry.Name(), stagingDirectoryPrefix) {
			continue
		}
		if entry.Type()&os.ModeSymlink != 0 || !entry.IsDir() {
			continue
		}

		stagingDir := filepath.Join(stagingParent, entry.Name())
		staged, ok := stagedBundleVersion(stagingDir)
		if !ok || current.olderThan(staged) {
			continue
		}
		if err := os.RemoveAll(stagingDir); err != nil {
			failures = append(failures, fmt.Errorf("updater: remove stale staging %s: %w", stagingDir, err))
			continue
		}
		removed = append(removed, stagingDir)
	}

	return removed, errors.Join(failures...)
}

// stagedBundleVersion reads the single top-level .app bundle inside a staging directory and
// returns its parsed version when it belongs to Duty Tracker. Ambiguous, symlinked, missing or
// unrelated bundles make the directory ineligible for cleanup.
func stagedBundleVersion(stagingDir string) (stagingVersion, bool) {
	entries, err := os.ReadDir(stagingDir)
	if err != nil {
		return stagingVersion{}, false
	}
	var appPath string
	appCount := 0
	for _, entry := range entries {
		if !strings.HasSuffix(entry.Name(), ".app") {
			continue
		}
		if entry.Type()&os.ModeSymlink != 0 || !entry.IsDir() {
			continue
		}
		appPath = filepath.Join(stagingDir, entry.Name())
		appCount++
	}
	if appCount != 1 {
		return stagingVersion{}, false
	}

	bundleID, version, err := readBundleIdentity(filepath.Join(appPath, "Contents", "Info.plist"))
	if err != nil || bundleID != BundleID {
		return stagingVersion{}, false
	}

	return parseVersion(version)
}

func appBundleFromExecutable(executablePath string) (string, bool) {
	resolved, err := filepath.EvalSymlinks(executablePath)
	if err == nil {
		executablePath = resolved
	}
	if abs, err := filepath.Abs(executablePath); err == nil {
		executablePath = abs
	}

	dir := filepath.Dir(executablePath)
	for i := 0; i < maxBundleAncestorDepth; i++ {
		if strings.HasSuffix(filepath.Base(dir), ".app") {
			info, err := os.Stat(dir)
			if err == nil && info.IsDir() {
				return dir, true
			}
		}
		parent := filepath.Dir(dir)
		if parent == dir {
			break
		}
		dir = parent
	}

	return "", false
}

func readBundleIdentity(infoPlistPath string) (string, string, error) {
	file, err := os.Open(infoPlistPath)
	if err != nil {
		return "", "", err
	}
	defer func() { _ = file.Close() }()

	var document struct {
		XMLName xml.Name  `xml:"plist"`
		Dict    plistDict `xml:"dict"`
	}
	if err := xml.NewDecoder(io.LimitReader(file, maxInfoPlistBytes)).Decode(&document); err != nil {
		return "", "", err
	}

	var currentKey, bundleID, shortVersion, bundleVersion string
	for _, node := range document.Dict.Nodes {
		if node.XMLName.Local == "key" {
			currentKey = strings.TrimSpace(node.Text)
			continue
		}
		if node.XMLName.Local != "string" {
			currentKey = ""
			continue
		}
		value := strings.TrimSpace(node.Text)
		switch currentKey {
		case "CFBundleIdentifier":
			bundleID = value
		case "CFBundleShortVersionString":
			shortVersion = value
		case "CFBundleVersion":
			bundleVersion = value
		}
		currentKey = ""
	}

	version := shortVersion
	if version == "" {
		version = bundleVersion
	}

	return bundleID, version, nil
}

func parseVersion(version string) (stagingVersion, bool) {
	var parsed stagingVersion
	trimmed := strings.TrimPrefix(strings.TrimSpace(version), "v")
	parts := strings.Split(trimmed, ".")
	if len(parts) != 3 {
		return parsed, false
	}
	for index, part := range parts {
		if strings.Trim(part, "0123456789") != "" || part == "" {
			return parsed, false
		}
		number, err := strconv.Atoi(part)
		if err != nil {
			return parsed, false
		}
		parsed[index] = number
	}

	return parsed, true
}

func (v stagingVersion) olderThan(other stagingVersion) bool {
	for index := range v {
		if v[index] != other[index] {
			return v[index] < other[index]
		}
	}

	return false
}
