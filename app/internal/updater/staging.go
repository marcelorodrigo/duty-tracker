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
	maxInfoPlistBytes      = 1 << 20
)

// CleanupStaleUpdateStaging removes Wails updater staging directories beside the running app
// bundle that still hold an older copy of Duty Tracker. A staged bundle must carry the installed
// bundle identifier and an older version, so pending/newer update payloads, other applications
// and unreadable or symlinked directories are never touched.
func CleanupStaleUpdateStaging(executablePath, currentVersion string) ([]string, error) {
	if executablePath == "" {
		return nil, errors.New("updater: executable path is empty")
	}
	if _, ok := parseVersion(currentVersion); !ok {
		return nil, fmt.Errorf("updater: current version %q is not a version", currentVersion)
	}

	bundlePath, ok := appBundleFromExecutable(executablePath)
	if !ok {
		return nil, nil
	}
	bundleID, _, err := readBundleIdentity(filepath.Join(bundlePath, "Contents", "Info.plist"))
	if err != nil || bundleID != CacheBundleID {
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
		if err != nil || id != CacheBundleID || !isOlderVersion(version, currentVersion) {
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
	for i := 0; i < 4; i++ {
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

func parseVersion(version string) ([3]int, bool) {
	var parsed [3]int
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

func isOlderVersion(staged, current string) bool {
	stagedVersion, ok := parseVersion(staged)
	if !ok {
		return false
	}
	currentVersion, ok := parseVersion(current)
	if !ok {
		return false
	}
	for index := range stagedVersion {
		if stagedVersion[index] != currentVersion[index] {
			return stagedVersion[index] < currentVersion[index]
		}
	}

	return false
}
