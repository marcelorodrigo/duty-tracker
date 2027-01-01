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

// CleanupStaleUpdateStaging removes Wails updater staging directories beside the running app
// bundle that still hold an older copy of Duty Tracker. A staged bundle must carry the installed
// bundle identifier and an older version, so pending/newer update payloads, other applications
// and unreadable or symlinked directories are never touched.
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

	bundleName := filepath.Base(bundlePath)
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
		stagedBundle := filepath.Join(stagingDir, bundleName)
		if stagedBundle == bundlePath {
			continue
		}
		info, err := os.Lstat(stagedBundle)
		if err != nil || info.Mode()&os.ModeSymlink != 0 || !info.IsDir() {
			continue
		}
		id, version, err := readBundleIdentity(filepath.Join(stagedBundle, "Contents", "Info.plist"))
		if err != nil || id != BundleID {
			continue
		}
		staged, ok := parseVersion(version)
		if !ok || !staged.olderThan(current) {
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

	decoder := xml.NewDecoder(io.LimitReader(file, maxInfoPlistBytes))
	var currentKey, bundleID, shortVersion, bundleVersion string
	for {
		token, err := decoder.Token()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return "", "", err
		}
		start, ok := token.(xml.StartElement)
		if !ok {
			continue
		}

		switch start.Name.Local {
		case "key":
			var key string
			if err := decoder.DecodeElement(&key, &start); err != nil {
				return "", "", err
			}
			currentKey = strings.TrimSpace(key)
		case "string":
			var value string
			if err := decoder.DecodeElement(&value, &start); err != nil {
				return "", "", err
			}
			value = strings.TrimSpace(value)
			switch currentKey {
			case "CFBundleIdentifier":
				bundleID = value
			case "CFBundleShortVersionString":
				shortVersion = value
			case "CFBundleVersion":
				bundleVersion = value
			}
			currentKey = ""
		default:
			currentKey = ""
		}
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
		number, err := strconv.Atoi(part)
		if err != nil || number < 0 {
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
