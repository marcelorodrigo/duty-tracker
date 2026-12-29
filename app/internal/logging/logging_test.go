package logging

import (
	"bytes"
	"errors"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestParseLevelDefaultsToInfo(t *testing.T) {
	cases := map[string]slog.Level{
		"":      slog.LevelInfo,
		"debug": slog.LevelDebug,
		"DEBUG": slog.LevelDebug,
		"info":  slog.LevelInfo,
		"warn":  slog.LevelWarn,
		"error": slog.LevelError,
		"other": slog.LevelInfo,
	}

	for input, want := range cases {
		if got := ParseLevel(input); got != want {
			t.Errorf("ParseLevel(%q) = %v, want %v", input, got, want)
		}
	}
}

func TestOpenWritesStructuredLinesAndMirrors(t *testing.T) {
	path := filepath.Join(t.TempDir(), "Duty Tracker", "duty-tracker.log")
	var mirror bytes.Buffer
	handlers, closer, err := Open(OpenOptions{Path: path, Level: slog.LevelInfo, Mirror: &mirror})
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	defer func() { _ = closer.Close() }()

	handlers.App.Info("operation completed", "operation", "profile:get", "outcome", "ok")
	handlers.App.Debug("hidden at info")

	content := readFile(t, path)
	if !strings.Contains(content, "level=INFO") || !strings.Contains(content, "msg=\"operation completed\"") {
		t.Fatalf("log = %q, want a structured INFO line", content)
	}
	if !strings.Contains(content, "operation=profile:get") || !strings.Contains(content, "outcome=ok") {
		t.Fatalf("log = %q, want structured attrs", content)
	}
	if strings.Contains(content, "hidden at info") {
		t.Fatalf("log = %q, Debug line written at Info level", content)
	}
	if !strings.Contains(mirror.String(), "operation=profile:get") {
		t.Fatalf("mirror = %q, want the same line", mirror.String())
	}
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Errorf("log mode = %v, want 0600", info.Mode().Perm())
	}
}

func TestSystemLoggerStaysAtInfoWhenAppIsDebug(t *testing.T) {
	path := filepath.Join(t.TempDir(), "duty-tracker.log")
	handlers, closer, err := Open(OpenOptions{Path: path, Level: slog.LevelDebug})
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	defer func() { _ = closer.Close() }()

	handlers.App.Debug("app debug line")
	handlers.System.Debug("system debug line")
	handlers.System.Info("system info line")

	content := readFile(t, path)
	if !strings.Contains(content, "app debug line") {
		t.Fatalf("log = %q, want the app Debug line", content)
	}
	if strings.Contains(content, "system debug line") {
		t.Fatalf("log = %q, Wails system logger wrote a Debug line", content)
	}
	if !strings.Contains(content, "system info line") {
		t.Fatalf("log = %q, want the Wails system Info line", content)
	}
}

func TestFallbackCapsTheSystemLoggerAtInfo(t *testing.T) {
	var mirror bytes.Buffer
	loggers := Fallback(slog.LevelDebug, &mirror)
	loggers.App.Debug("app debug line")
	loggers.System.Debug("system debug line")
	loggers.System.Info("system info line")

	content := mirror.String()
	if !strings.Contains(content, "app debug line") {
		t.Fatalf("fallback = %q, want the app Debug line", content)
	}
	if strings.Contains(content, "system debug line") {
		t.Fatalf("fallback = %q, the fallback system logger wrote a Debug line", content)
	}
	if !strings.Contains(content, "system info line") {
		t.Fatalf("fallback = %q, want the system Info line", content)
	}
}

func TestOpenRotatesAFileAtLeastOneMebibyteAtStartup(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "duty-tracker.log")
	old := bytes.Repeat([]byte("a"), 1<<20)
	writeFile(t, path, old)
	writeFile(t, path+".1", []byte("older backup"))

	handlers, closer, err := Open(OpenOptions{Path: path})
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	defer func() { _ = closer.Close() }()
	handlers.App.Info("new session")

	if got := readFile(t, path+".1"); got != string(old) {
		t.Fatalf("backup = %d bytes, want the old %d-byte file", len(got), len(old))
	}
	content := readFile(t, path)
	if !strings.Contains(content, "new session") {
		t.Fatalf("log = %q, want the new session line", content)
	}
	if !strings.Contains(content, "log rotated") {
		t.Fatalf("log = %q, want a rotation record", content)
	}
}

func TestOpenKeepsAnUnderLimitFile(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "duty-tracker.log")
	writeFile(t, path, []byte("previous session\n"))

	_, closer, err := Open(OpenOptions{Path: path})
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	defer func() { _ = closer.Close() }()

	if _, err := os.Stat(path + ".1"); !os.IsNotExist(err) {
		t.Fatalf("backup exists after opening an under-limit file: %v", err)
	}
	if got := readFile(t, path); got != "previous session\n" {
		t.Fatalf("log = %q, want the file kept in place", got)
	}
}

func TestOpenFailsWhenTheFileCannotBeOpened(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "file")
	writeFile(t, path, []byte("not a directory"))

	if _, closer, err := Open(OpenOptions{Path: filepath.Join(path, "duty-tracker.log")}); err == nil {
		if closer != nil {
			_ = closer.Close()
		}
		t.Fatal("Open succeeded under a regular file")
	}
}

func TestOpenFailsWhenTheLogPathIsADirectory(t *testing.T) {
	path := filepath.Join(t.TempDir(), "duty-tracker.log")
	if err := os.MkdirAll(path, 0o755); err != nil {
		t.Fatal(err)
	}

	if _, closer, err := Open(OpenOptions{Path: path}); err == nil {
		if closer != nil {
			_ = closer.Close()
		}
		t.Fatal("Open succeeded on a directory log path")
	}
}

func TestOpenFailsWhenTheBackupCannotBeRemoved(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "duty-tracker.log")
	writeFile(t, path, bytes.Repeat([]byte("a"), 1<<20))
	backup := path + ".1"
	if err := os.MkdirAll(backup, 0o755); err != nil {
		t.Fatal(err)
	}
	writeFile(t, filepath.Join(backup, "keep"), []byte("x"))

	if _, closer, err := Open(OpenOptions{Path: path}); err == nil {
		if closer != nil {
			_ = closer.Close()
		}
		t.Fatal("Open succeeded although the old backup could not be removed")
	}
}

func TestRotateIfOverReportsAStatFailure(t *testing.T) {
	file := filepath.Join(t.TempDir(), "file")
	writeFile(t, file, []byte("x"))

	if _, err := rotateIfOver(filepath.Join(file, "duty-tracker.log"), MaxFileBytes); err == nil {
		t.Fatal("rotateIfOver succeeded below a regular file")
	}
}

func TestOpenRestrictsAnExistingFileAndItsRotatedBackup(t *testing.T) {
	t.Run("existing file under the limit", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "duty-tracker.log")
		writeFile(t, path, []byte("previous session\n"))
		if err := os.Chmod(path, 0o644); err != nil {
			t.Fatal(err)
		}

		_, closer, err := Open(OpenOptions{Path: path})
		if err != nil {
			t.Fatalf("Open: %v", err)
		}
		defer func() { _ = closer.Close() }()

		info, err := os.Stat(path)
		if err != nil {
			t.Fatal(err)
		}
		if info.Mode().Perm() != 0o600 {
			t.Errorf("existing log mode = %v, want 0600", info.Mode().Perm())
		}
	})

	t.Run("existing file at the limit", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "duty-tracker.log")
		writeFile(t, path, bytes.Repeat([]byte("a"), 1<<20))
		if err := os.Chmod(path, 0o644); err != nil {
			t.Fatal(err)
		}

		_, closer, err := Open(OpenOptions{Path: path})
		if err != nil {
			t.Fatalf("Open: %v", err)
		}
		defer func() { _ = closer.Close() }()

		for _, name := range []string{path, path + ".1"} {
			info, err := os.Stat(name)
			if err != nil {
				t.Fatal(err)
			}
			if info.Mode().Perm() != 0o600 {
				t.Errorf("%s mode = %v, want 0600", filepath.Base(name), info.Mode().Perm())
			}
		}
	})
}

type failingWriter struct{}

func (failingWriter) Write([]byte) (int, error) {
	return 0, errors.New("disk full")
}

func TestFanoutWriterAttemptsBothDestinationsWhenOneFails(t *testing.T) {
	var mirror bytes.Buffer
	if _, err := (fanoutWriter{primary: failingWriter{}, mirror: &mirror}).Write([]byte("line\n")); err == nil {
		t.Fatal("fanoutWriter hid the primary error")
	}
	if mirror.String() != "line\n" {
		t.Fatalf("mirror = %q, want the line even though the file write failed", mirror.String())
	}

	var primary bytes.Buffer
	if _, err := (fanoutWriter{primary: &primary, mirror: failingWriter{}}).Write([]byte("line\n")); err == nil {
		t.Fatal("fanoutWriter hid the mirror error")
	}
	if primary.String() != "line\n" {
		t.Fatalf("primary = %q, want the line", primary.String())
	}
}

func writeFile(t *testing.T, path string, data []byte) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, data, 0o600); err != nil {
		t.Fatal(err)
	}
}

func readFile(t *testing.T, path string) string {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}

	return string(data)
}
