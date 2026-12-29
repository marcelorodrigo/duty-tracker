package ipc

import (
	"context"
	"log/slog"
	"strings"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
)

// maxRendererLogMessage caps one forwarded renderer line so a runaway error cannot fill the file.
const maxRendererLogMessage = 2048

// LogService receives unexpected renderer failures so they land in the same log file as the Go
// side.
type LogService struct{}

// NewLogService builds the log:record service.
func NewLogService() *LogService {
	return &LogService{}
}

// Record answers log:record.
func (s *LogService) Record(input contract.LogRecordRequest) error {
	_, err := Execute("log:record", input, validateLogRecord, func(input contract.LogRecordRequest) (struct{}, error) {
		level, _ := rendererLogLevel(input.Level)
		message := strings.TrimSpace(input.Message)
		if len(message) > maxRendererLogMessage {
			// Drop a partial trailing character rather than logging broken UTF-8.
			message = strings.ToValidUTF8(message[:maxRendererLogMessage], "")
		}
		slog.Default().Log(context.Background(), level, message, "component", "renderer")

		return struct{}{}, nil
	})

	return err
}

func validateLogRecord(input contract.LogRecordRequest) error {
	var issues ValidationIssues

	if _, ok := rendererLogLevel(input.Level); !ok {
		issues.Add("level", "Level must be debug, info, warn or error.")
	}
	if strings.TrimSpace(input.Message) == "" {
		issues.Add("message", "Message is required.")
	}

	return issues.Err()
}

func rendererLogLevel(value string) (slog.Level, bool) {
	switch strings.ToLower(strings.TrimSpace(value)) {
	case "debug":
		return slog.LevelDebug, true
	case "info":
		return slog.LevelInfo, true
	case "warn":
		return slog.LevelWarn, true
	case "error":
		return slog.LevelError, true
	default:
		return 0, false
	}
}
