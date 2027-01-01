package main

import (
	"bytes"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/marcelorodrigo/duty-tracker/app/internal/desktop"
)

func TestResolveDataHomeUsesTheRealHomeWithoutSmoke(t *testing.T) {
	dataHome, smokeHome, err := resolveDataHome(desktop.SmokeArgs{}, "/real/home")
	if err != nil {
		t.Fatalf("resolveDataHome: %v", err)
	}
	if dataHome != "/real/home" {
		t.Fatalf("dataHome = %q, want the real home", dataHome)
	}
	if smokeHome.Root != "" {
		t.Fatalf("smokeHome = %+v, want the zero value", smokeHome)
	}
}

func TestResolveDataHomeUsesTheIsolatedSmokeRoot(t *testing.T) {
	smokeDir := t.TempDir()
	dataHome, smokeHome, err := resolveDataHome(
		desktop.SmokeArgs{Enabled: true, DataDir: smokeDir},
		"/real/home",
	)
	if err != nil {
		t.Fatalf("resolveDataHome: %v", err)
	}
	if dataHome != smokeDir || smokeHome.Root != smokeDir {
		t.Fatalf("dataHome = %q, smokeHome = %+v, want %q", dataHome, smokeHome, smokeDir)
	}
	if smokeHome.Cleanup == nil {
		t.Fatal("smokeHome has no cleanup function")
	}
}

func TestResolveDataHomeRefusesTheRealDataHomeForSmoke(t *testing.T) {
	realHome := t.TempDir()
	if _, _, err := resolveDataHome(
		desktop.SmokeArgs{Enabled: true, DataDir: realHome},
		realHome,
	); err == nil {
		t.Fatal("resolveDataHome accepted the real data home for smoke")
	}
}

func TestOpenLoggersWritesUnderTheAppDataDirectory(t *testing.T) {
	dataHome := t.TempDir()
	var mirror bytes.Buffer
	loggers, closer := openLoggers(dataHome, slog.LevelInfo, &mirror)
	if closer == nil {
		t.Fatal("openLoggers returned no closer for a writable data home")
	}
	loggers.App.Info("started")
	if err := closer.Close(); err != nil {
		t.Fatalf("close: %v", err)
	}

	path := filepath.Join(dataHome, "Duty Tracker", "duty-tracker.log")
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read log: %v", err)
	}
	if !strings.Contains(string(data), "started") {
		t.Fatalf("log = %q, want the record", string(data))
	}
	if !strings.Contains(mirror.String(), "started") {
		t.Fatalf("mirror = %q, want the record too", mirror.String())
	}
}

func TestOpenLoggersFallsBackToTheMirrorWhenTheFileCannotBeOpened(t *testing.T) {
	dir := t.TempDir()
	blocked := filepath.Join(dir, "blocked")
	if err := os.WriteFile(blocked, []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
	var mirror bytes.Buffer
	loggers, closer := openLoggers(blocked, slog.LevelInfo, &mirror)
	if closer != nil {
		_ = closer.Close()
		t.Fatal("openLoggers returned a closer after falling back")
	}
	if loggers == nil {
		t.Fatal("openLoggers returned no loggers after falling back")
	}
	if !strings.Contains(mirror.String(), "log file could not be opened") {
		t.Fatalf("mirror = %q, want the fallback record", mirror.String())
	}
}

func TestSetupLoggingReadsTheLevelAndInstallsTheDefaultLogger(t *testing.T) {
	t.Setenv("DUTY_TRACKER_LOG_LEVEL", "warn")
	previous := slog.Default()
	t.Cleanup(func() { slog.SetDefault(previous) })
	var mirror bytes.Buffer

	loggers, level, closer := setupLogging(t.TempDir(), &mirror)
	if closer == nil {
		t.Fatal("setupLogging returned no closer")
	}
	defer func() { _ = closer.Close() }()
	if level != slog.LevelWarn {
		t.Fatalf("level = %v, want Warn", level)
	}
	slog.Warn("default logger check")
	if !strings.Contains(mirror.String(), "default logger check") {
		t.Fatalf("mirror = %q, want the record written through slog.Default", mirror.String())
	}
	if loggers == nil {
		t.Fatal("setupLogging returned no loggers")
	}
}

func TestLogAppStartedRecordsVersionModeDataDirAndLevel(t *testing.T) {
	var captured strings.Builder
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&captured, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	logAppStarted("1.2.3", true, "/tmp", slog.LevelDebug)

	for _, want := range []string{
		"version=1.2.3",
		"packaged=true",
		"dataDir=\"/tmp/Duty Tracker\"",
		"logLevel=DEBUG",
	} {
		if !strings.Contains(captured.String(), want) {
			t.Errorf("log = %q, missing %q", captured.String(), want)
		}
	}
}

func TestRunSmokePrintsPassAndQuitsZero(t *testing.T) {
	results := make(chan desktop.SmokeOutcome, 1)
	results <- desktop.SmokeOutcome{
		OK:      true,
		Stage:   "complete",
		Message: "passed",
		Stages:  []string{"window-ready", "report-walk-step"},
	}

	var codes []int32
	quits := 0
	runSmoke(results, time.Second, func(code int32) {
		codes = append(codes, code)
	}, func() {
		quits++
	})

	if quits != 1 {
		t.Fatalf("quit called %d times, want 1", quits)
	}
	if len(codes) != 1 || codes[0] != 0 {
		t.Fatalf("exit codes = %v, want [0]", codes)
	}
}

func TestRunSmokeReportsFailureAndQuitsNonZero(t *testing.T) {
	results := make(chan desktop.SmokeOutcome, 1)
	results <- desktop.SmokeOutcome{
		OK:      false,
		Stage:   "earnings-total",
		Message: "grandTotal 0.00 does not equal 263.64",
		Stages:  []string{"window-ready", "earnings-total"},
	}

	var codes []int32
	quits := 0
	runSmoke(results, time.Second, func(code int32) {
		codes = append(codes, code)
	}, func() {
		quits++
	})

	if quits != 1 {
		t.Fatalf("quit called %d times, want 1", quits)
	}
	if len(codes) != 1 || codes[0] != 1 {
		t.Fatalf("exit codes = %v, want [1]", codes)
	}
}

func TestRunSmokeReportsATimeoutAndQuitsNonZero(t *testing.T) {
	results := make(chan desktop.SmokeOutcome)

	var codes []int32
	quits := 0
	runSmoke(results, time.Millisecond, func(code int32) {
		codes = append(codes, code)
	}, func() {
		quits++
	})

	if quits != 1 {
		t.Fatalf("quit called %d times, want 1", quits)
	}
	if len(codes) != 1 || codes[0] != 1 {
		t.Fatalf("exit codes = %v, want [1]", codes)
	}
}

func writeMainTestBundle(t *testing.T, bundlePath, version string) {
	t.Helper()
	contents := filepath.Join(bundlePath, "Contents")
	if err := os.MkdirAll(contents, 0o755); err != nil {
		t.Fatal(err)
	}
	plist := `<plist version="1.0"><dict>
	<key>CFBundleIdentifier</key><string>com.marcelorodrigo.dutytracker</string>
	<key>CFBundleShortVersionString</key><string>` + version + `</string>
</dict></plist>`
	if err := os.WriteFile(filepath.Join(contents, "Info.plist"), []byte(plist), 0o644); err != nil {
		t.Fatal(err)
	}
}

func TestCleanupStaleUpdateStagingLogsFailuresAndRemovals(t *testing.T) {
	var captured bytes.Buffer
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&captured, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	cleanupStaleUpdateStaging("", "0.9.0")
	if !strings.Contains(captured.String(), "stale update staging cleanup failed") {
		t.Fatalf("log = %q, want a cleanup failure record", captured.String())
	}

	captured.Reset()
	root := t.TempDir()
	if resolved, err := filepath.EvalSymlinks(root); err == nil {
		root = resolved
	}
	applications := filepath.Join(root, "Applications")
	current := filepath.Join(applications, "Duty Tracker.app")
	executable := filepath.Join(current, "Contents", "MacOS", "Duty Tracker")
	writeMainTestBundle(t, current, "0.9.0")
	if err := os.MkdirAll(filepath.Dir(executable), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(executable, []byte("binary"), 0o755); err != nil {
		t.Fatal(err)
	}
	stale := filepath.Join(applications, "wails-update-123")
	writeMainTestBundle(t, filepath.Join(stale, "Duty Tracker.app"), "0.6.1")

	cleanupStaleUpdateStaging(executable, "0.9.0")
	if !strings.Contains(captured.String(), "stale update staging removed") ||
		!strings.Contains(captured.String(), "count=1") {
		t.Fatalf("log = %q, want a stale staging removal record with count=1", captured.String())
	}
}
