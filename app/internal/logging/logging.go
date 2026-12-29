// Package logging owns the one app log file: startup rotation at 1 MiB, level parsing, and the two
// slog handlers that share it — the application logger at the configured level and the Wails
// system logger capped at Info so the bridge never writes request payloads.
package logging

import (
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
)

// MaxFileBytes is the size at which the log is rotated on the next launch.
const MaxFileBytes = 1 << 20

// OpenOptions configures the shared log file and its level.
type OpenOptions struct {
	Path   string
	Level  slog.Level
	Mirror io.Writer
}

// Loggers are the two loggers over the one file.
type Loggers struct {
	App    *slog.Logger
	System *slog.Logger
}

// ParseLevel maps DUTY_TRACKER_LOG_LEVEL to a slog level; empty or unknown is Info.
func ParseLevel(value string) slog.Level {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "debug":
		return slog.LevelDebug
	case "warn":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

// Open rotates the log file if it reached MaxFileBytes, then opens it for appending. The file is
// created with 0600 and mirrored to options.Mirror when set.
func Open(options OpenOptions) (*Loggers, io.Closer, error) {
	if err := os.MkdirAll(filepath.Dir(options.Path), 0o755); err != nil {
		return nil, nil, fmt.Errorf("create log directory: %w", err)
	}
	if err := restrictPermissions(options.Path); err != nil {
		return nil, nil, fmt.Errorf("restrict log file permissions: %w", err)
	}
	rotatedBytes, err := rotateIfOver(options.Path, MaxFileBytes)
	if err != nil {
		return nil, nil, fmt.Errorf("rotate log file: %w", err)
	}
	file, err := os.OpenFile(options.Path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		return nil, nil, fmt.Errorf("open log file: %w", err)
	}

	var writer io.Writer = file
	if options.Mirror != nil {
		writer = fanoutWriter{primary: file, mirror: options.Mirror}
	}
	loggers := newLoggers(writer, options.Level)
	if rotatedBytes > 0 {
		loggers.App.Info("log rotated", "backup", options.Path+".1", "bytes", rotatedBytes)
	}

	return loggers, file, nil
}

// Fallback builds the stderr-only loggers used when the log file cannot be opened. The system
// logger stays capped at Info so a Debug app logger never exposes Wails bridge payloads.
func Fallback(level slog.Level, mirror io.Writer) *Loggers {
	return newLoggers(mirror, level)
}

// fanoutWriter writes every record to both destinations, so a failing log file does not hide the
// stderr copy.
type fanoutWriter struct {
	primary io.Writer
	mirror  io.Writer
}

func (w fanoutWriter) Write(p []byte) (int, error) {
	n, primaryErr := w.primary.Write(p)
	_, mirrorErr := w.mirror.Write(p)
	if primaryErr != nil {
		return n, primaryErr
	}

	return n, mirrorErr
}

// restrictPermissions makes an existing log file owner-only before it can be rotated or appended
// to; os.OpenFile's mode applies only when it creates the file.
func restrictPermissions(path string) error {
	info, err := os.Stat(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if !info.Mode().IsRegular() || info.Mode().Perm() == 0o600 {
		return nil
	}

	return os.Chmod(path, 0o600)
}

func newLoggers(writer io.Writer, level slog.Level) *Loggers {
	systemLevel := level
	if systemLevel < slog.LevelInfo {
		systemLevel = slog.LevelInfo
	}

	return &Loggers{
		App:    slog.New(slog.NewTextHandler(writer, &slog.HandlerOptions{Level: level, AddSource: true})),
		System: slog.New(slog.NewTextHandler(writer, &slog.HandlerOptions{Level: systemLevel, AddSource: true})),
	}
}

// shortcut: rotation runs only at startup; a single long session can pass 1 MiB until the next
// launch. Upgrade to a mutex-guarded writer that checks the size on Write if that matters.
func rotateIfOver(path string, limit int64) (int64, error) {
	info, err := os.Stat(path)
	if errors.Is(err, os.ErrNotExist) {
		return 0, nil
	}
	if err != nil {
		return 0, err
	}
	if info.Size() < limit {
		return 0, nil
	}
	backup := path + ".1"
	if err := os.Remove(backup); err != nil && !errors.Is(err, os.ErrNotExist) {
		return 0, err
	}
	if err := os.Rename(path, backup); err != nil {
		return 0, err
	}

	return info.Size(), nil
}
