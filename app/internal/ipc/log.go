package ipc

import (
	"context"
	"log/slog"
	"strings"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
	"github.com/marcelorodrigo/duty-tracker/app/internal/domain"
)

// maxRendererLogMessage caps one forwarded renderer line so a runaway error cannot fill the file.
const maxRendererLogMessage = 2048

// LogService receives unexpected renderer failures so they land in the same log file as the Go
// side. Record skips Execute on purpose: logging its own completion would double every renderer
// line in the file.
type LogService struct{}

// NewLogService builds the logs:record service.
func NewLogService() *LogService {
	return &LogService{}
}

// Record answers logs:record.
func (s *LogService) Record(input contract.LogRecordRequest) error {
	level, ok := rendererLogLevel(input.Level)
	if !ok {
		return domain.NewValidationError(domain.FieldIssue{
			Field:   "level",
			Message: "Level must be debug, info, warn or error.",
		})
	}
	message := strings.TrimSpace(input.Message)
	if message == "" {
		return domain.NewValidationError(domain.FieldIssue{
			Field:   "message",
			Message: "Message is required.",
		})
	}
	if len(message) > maxRendererLogMessage {
		message = message[:maxRendererLogMessage]
	}
	slog.Default().Log(context.Background(), level, message, "component", "renderer")

	return nil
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
