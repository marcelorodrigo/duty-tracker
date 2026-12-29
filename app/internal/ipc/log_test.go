package ipc

import (
	"errors"
	"strings"
	"testing"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
	"github.com/marcelorodrigo/duty-tracker/app/internal/domain"
)

func TestLogRecordWritesRendererLevelsIntoTheFileLogger(t *testing.T) {
	cases := map[string]string{
		"debug": "level=DEBUG",
		"info":  "level=INFO",
		"warn":  "level=WARN",
		"error": "level=ERROR",
	}
	for level, want := range cases {
		logs := captureLog(t)
		if err := NewLogService().Record(contract.LogRecordRequest{Level: level, Message: "renderer broke"}); err != nil {
			t.Fatalf("Record(%s): %v", level, err)
		}
		if !strings.Contains(logs.String(), want) ||
			!strings.Contains(logs.String(), "renderer broke") ||
			!strings.Contains(logs.String(), "component=renderer") {
			t.Errorf("logs(%s) = %q, want %q with the message and component", level, logs.String(), want)
		}
	}
}

func TestLogRecordRefusesUnknownLevelOrEmptyMessage(t *testing.T) {
	captureLog(t)
	service := NewLogService()

	err := service.Record(contract.LogRecordRequest{Level: "loud", Message: "x"})
	var appErr *domain.AppError
	if !errors.As(err, &appErr) || appErr.Code != "VALIDATION_FAILED" {
		t.Fatalf("unknown level error = %v, want VALIDATION_FAILED", err)
	}
	if len(appErr.Details) != 1 || appErr.Details[0].Field != "level" {
		t.Errorf("unknown level details = %+v, want field level", appErr.Details)
	}

	err = service.Record(contract.LogRecordRequest{Level: "error", Message: "   "})
	if !errors.As(err, &appErr) || appErr.Code != "VALIDATION_FAILED" {
		t.Fatalf("empty message error = %v, want VALIDATION_FAILED", err)
	}
	if len(appErr.Details) != 1 || appErr.Details[0].Field != "message" {
		t.Errorf("empty message details = %+v, want field message", appErr.Details)
	}
}

func TestLogRecordCapsLongRendererMessages(t *testing.T) {
	logs := captureLog(t)
	if err := NewLogService().Record(contract.LogRecordRequest{
		Level:   "error",
		Message: strings.Repeat("x", maxRendererLogMessage+100),
	}); err != nil {
		t.Fatalf("Record: %v", err)
	}
	if strings.Contains(logs.String(), strings.Repeat("x", maxRendererLogMessage+1)) {
		t.Fatalf("long message was not capped at %d bytes", maxRendererLogMessage)
	}
}

func TestLogRecordCapsLongRendererMessagesOnACharacterBoundary(t *testing.T) {
	logs := captureLog(t)
	message := "a" + strings.Repeat("é", 1100)
	if err := NewLogService().Record(contract.LogRecordRequest{Level: "error", Message: message}); err != nil {
		t.Fatalf("Record: %v", err)
	}
	if strings.Contains(logs.String(), `\xc3`) {
		t.Fatalf("log = %q, the cap split a multi-byte character", logs.String())
	}
	if !strings.Contains(logs.String(), "a"+strings.Repeat("é", 1023)) {
		t.Fatalf("log = %q, want the message capped at the last whole character", logs.String())
	}
}
