package main

import (
	"context"
	"testing"
	"time"

	"github.com/marcelorodrigo/duty-tracker/app/internal/desktop"
	"github.com/marcelorodrigo/duty-tracker/app/internal/ipc"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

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

// stubWindow satisfies desktop.RuntimeWindow so the trust guard runs without a Wails runtime.
type stubWindow struct {
	id uint
}

func (w *stubWindow) ID() uint                 { return w.id }
func (w *stubWindow) Name() string             { return desktop.MainWindowName }
func (w *stubWindow) Show() application.Window { return nil }
func (w *stubWindow) Hide() application.Window { return nil }
func (w *stubWindow) Focus()                   {}
func (w *stubWindow) Restore()                 {}
func (w *stubWindow) IsVisible() bool          { return false }
func (w *stubWindow) IsMinimised() bool        { return false }
func (w *stubWindow) IsFullscreen() bool       { return false }
func (w *stubWindow) SetBackgroundColour(application.RGBA) application.Window {
	return nil
}
func (w *stubWindow) EmitEvent(string, ...any) bool { return true }
func (w *stubWindow) OnWindowEvent(
	events.WindowEventType,
	func(*application.WindowEvent),
) func() {
	return func() {}
}

func TestMainWindowTrustAllowsOnlyTheMainWindow(t *testing.T) {
	const ownedWindowID = 7

	controller := desktop.NewMainWindowController(desktop.ControllerOptions{
		NewWindow: func(application.WebviewWindowOptions) desktop.RuntimeWindow {
			return &stubWindow{id: ownedWindowID}
		},
		ApplyAppearance: func(desktop.ThemePreference) {},
	})
	controller.Show()
	t.Cleanup(controller.Close)

	controllerSupplier := func() *desktop.MainWindowController { return controller }
	sender := func(id uint, name string) ipc.SenderResolver {
		return func(context.Context) (ipc.WindowIdentity, bool) {
			return ipc.WindowIdentity{ID: id, Name: name}, true
		}
	}
	unresolved := func(context.Context) (ipc.WindowIdentity, bool) {
		return ipc.WindowIdentity{}, false
	}

	cases := []struct {
		name  string
		trust mainWindowTrust
		want  bool
	}{
		{
			name:  "no controller supplier",
			trust: mainWindowTrust{resolve: sender(ownedWindowID, desktop.MainWindowName)},
		},
		{
			name:  "no resolver",
			trust: mainWindowTrust{controller: controllerSupplier},
		},
		{
			name: "window not created yet",
			trust: mainWindowTrust{
				controller: func() *desktop.MainWindowController { return nil },
				resolve:    sender(ownedWindowID, desktop.MainWindowName),
			},
		},
		{
			name:  "sender unresolved",
			trust: mainWindowTrust{controller: controllerSupplier, resolve: unresolved},
		},
		{
			name:  "another window name",
			trust: mainWindowTrust{controller: controllerSupplier, resolve: sender(ownedWindowID, "other")},
		},
		{
			name: "another window id",
			trust: mainWindowTrust{
				controller: controllerSupplier,
				resolve:    sender(ownedWindowID+1, desktop.MainWindowName),
			},
		},
		{
			name: "the main window",
			trust: mainWindowTrust{
				controller: controllerSupplier,
				resolve:    sender(ownedWindowID, desktop.MainWindowName),
			},
			want: true,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := tc.trust.Allows(context.Background()); got != tc.want {
				t.Fatalf("Allows = %t, want %t", got, tc.want)
			}
		})
	}
}
