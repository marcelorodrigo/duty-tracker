package ipc

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"runtime/debug"
	"time"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
	"github.com/marcelorodrigo/duty-tracker/app/internal/domain"
)

// UnexpectedMessage is the one message an INTERNAL failure carries. An unexpected error's own
// message is logged in the main process and never crosses the boundary.
const UnexpectedMessage = "The operation failed unexpectedly."

// InternalError is the boundary's refusal for a bug or an unrecognised failure.
func InternalError() *domain.AppError {
	return &domain.AppError{
		Code:    string(contract.CodeInternal),
		Message: UnexpectedMessage,
	}
}

// Execute runs one service operation: it validates the request, guards against panics, maps
// every failure to a domain.AppError the renderer can decode, and writes one completion record
// (an unexpected failure logs its raw cause at Error level; the renderer only sees INTERNAL).
func Execute[Input, Output any](
	operation string,
	input Input,
	validate func(Input) error,
	handler func(Input) (Output, error),
) (out Output, err error) {
	started := time.Now()
	var cause error
	slog.Debug("operation started", "operation", operation)
	defer func() {
		if recovered := recover(); recovered != nil {
			var zero Output
			out = zero
			err = InternalError()
			slog.Error(
				"operation completed",
				"operation", operation,
				"outcome", "error",
				"code", string(contract.CodeInternal),
				"duration_ms", time.Since(started).Milliseconds(),
				"error", fmt.Sprint(recovered),
				"stack", string(debug.Stack()),
			)

			return
		}
		logOutcome(operation, started, err, cause)
	}()

	if validate != nil {
		if validationErr := validate(input); validationErr != nil {
			cause = validationErr

			return out, normalizeError(validationErr)
		}
	}

	out, err = handler(input)
	if err != nil {
		cause = err
		var zero Output
		out = zero

		return out, normalizeError(err)
	}

	return out, nil
}

func normalizeError(err error) error {
	if err == nil {
		return nil
	}

	var appErr *domain.AppError
	if errors.As(err, &appErr) && isUsableCode(appErr.Code) {
		if contract.ErrorCode(appErr.Code) == contract.CodeInternal {
			return InternalError()
		}

		return appErr
	}

	return InternalError()
}

func logOutcome(operation string, started time.Time, err, cause error) {
	duration := time.Since(started).Milliseconds()
	if err == nil {
		slog.Info("operation completed", "operation", operation, "outcome", "ok", "duration_ms", duration)

		return
	}

	var appErr *domain.AppError
	if errors.As(err, &appErr) && isUsableCode(appErr.Code) {
		switch contract.ErrorCode(appErr.Code) {
		case contract.CodeInternal:
		case contract.CodeValidationFailed:
			slog.Info(
				"operation completed",
				"operation", operation,
				"outcome", "validation_failed",
				"code", appErr.Code,
				"duration_ms", duration,
			)

			return
		default:
			slog.Info(
				"operation completed",
				"operation", operation,
				"outcome", "refused",
				"code", appErr.Code,
				"duration_ms", duration,
			)

			return
		}
	}

	if cause == nil {
		cause = err
	}
	slog.Error(
		"operation completed",
		"operation", operation,
		"outcome", "error",
		"code", string(contract.CodeInternal),
		"duration_ms", duration,
		"error", cause,
	)
}

func isUsableCode(code string) bool {
	if code == "" {
		return false
	}

	for _, known := range contract.ErrorCodes {
		if string(known) == code {
			return true
		}
	}

	return false
}

// MarshalError is wired into application.ServiceOptions so a rejected Wails call carries the
// contract's {code,message,details} JSON as its cause. It never emits an unexpected error's raw
// message or details.
func MarshalError(err error) []byte {
	if err == nil {
		return marshalFailure(InternalError())
	}

	var appErr *domain.AppError
	if !errors.As(err, &appErr) || !isUsableCode(appErr.Code) {
		slog.Error("failure could not be marshalled", "error", err)

		return marshalFailure(InternalError())
	}
	if contract.ErrorCode(appErr.Code) == contract.CodeInternal {
		// Execute already logged the raw cause of a boundary INTERNAL; do not log it twice.
		return marshalFailure(InternalError())
	}

	return marshalFailure(appErr)
}

func marshalFailure(appErr *domain.AppError) []byte {
	details := make([]contract.FieldIssue, 0, len(appErr.Details))
	for _, issue := range appErr.Details {
		details = append(details, contract.FieldIssue{Field: issue.Field, Message: issue.Message})
	}

	failure := contract.FailureError{
		Code:    contract.ErrorCode(appErr.Code),
		Message: appErr.Message,
		Details: details,
	}

	encoded, err := json.Marshal(failure)
	if err != nil {
		// FailureError is plain data; this cannot happen, but MarshalError is not allowed to fail.
		return []byte(fmt.Sprintf(`{"code":%q,"message":%q}`, contract.CodeInternal, UnexpectedMessage))
	}

	return encoded
}

// ValidationIssues collects field-level validation complaints. Any issue yields VALIDATION_FAILED
// with those details; no issue yields nil.
type ValidationIssues struct {
	issues []domain.FieldIssue
}

// Add records one field-level issue. An empty field names the payload as a whole.
func (v *ValidationIssues) Add(field, message string) {
	v.issues = append(v.issues, domain.FieldIssue{Field: field, Message: message})
}

// Err returns the VALIDATION_FAILED error when issues were collected.
func (v *ValidationIssues) Err() error {
	if len(v.issues) == 0 {
		return nil
	}

	return domain.NewValidationError(v.issues...)
}

// ValidatePageQuery checks the pagination bounds the wire contract promises. The sort text is
// parsed by the use-case helper, so its whitelist refusal stays INVALID_PAGINATION.
func ValidatePageQuery(query contract.PageQuery) error {
	var issues ValidationIssues

	if query.Page != nil && *query.Page < 0 {
		issues.Add("page", "Page index must be zero or positive.")
	}
	if query.Size != nil {
		if *query.Size < 1 {
			issues.Add("size", "Page size must be at least 1.")
		} else if *query.Size > 100 {
			issues.Add("size", "Page size must not exceed 100.")
		}
	}

	return issues.Err()
}

// WindowIdentity is the subset of the calling window the trusted-sender check compares without
// importing Wails into this package.
type WindowIdentity struct {
	ID   uint
	Name string
}

// SenderResolver reads the calling window from a request context. The shell supplies the Wails
// implementation (it alone imports pkg/application).
type SenderResolver func(context.Context) (WindowIdentity, bool)

// WindowTrust is the main-window sender check: a sidebar:set report from any other sender or a
// context the shell could not resolve is silently ignored, and the main window must carry a
// non-empty Name so the Wails transport always overwrites the window-name header.
type WindowTrust struct {
	mainWindow WindowIdentity
	resolve    SenderResolver
}

// NewWindowTrust builds the trusted-sender guard for the main window.
func NewWindowTrust(mainWindow WindowIdentity, resolve SenderResolver) WindowTrust {
	return WindowTrust{mainWindow: mainWindow, resolve: resolve}
}

// Allows reports whether the request context names the main window. An unnamed main window is never
// trusted.
func (t WindowTrust) Allows(ctx context.Context) bool {
	if t.mainWindow.ID == 0 || t.mainWindow.Name == "" || t.resolve == nil {
		return false
	}

	sender, ok := t.resolve(ctx)
	if !ok {
		return false
	}

	return sender.ID == t.mainWindow.ID && sender.Name == t.mainWindow.Name
}
