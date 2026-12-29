package desktop

import (
	"errors"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

type fakeStoreCloser struct {
	closed int
}

func (f *fakeStoreCloser) Close() error {
	f.closed++

	return nil
}

func TestDatabasePathAppendsDutyTrackerToTheFrameworkDataHome(t *testing.T) {
	want := filepath.Join("/Users/test/Library/Application Support", "Duty Tracker", "duty-tracker.db")
	if got := DatabasePath("/Users/test/Library/Application Support"); got != want {
		t.Fatalf("DatabasePath = %q, want %q", got, want)
	}
}

func TestStartupOpensTheStoreBeforeCreatingTheWindow(t *testing.T) {
	dir := t.TempDir()
	databasePath := filepath.Join(dir, "Library", "Application Support", "Duty Tracker", "duty-tracker.db")
	eventSource := newFakeEvents()
	store := &fakeStoreCloser{}
	var order []string

	opened := RunStartup(StartupOptions{
		DatabasePath: databasePath,
		OpenStore: func(path string) (io.Closer, error) {
			order = append(order, "open")
			if path != databasePath {
				t.Errorf("OpenStore path = %q, want %q", path, databasePath)
			}
			if _, err := os.Stat(filepath.Dir(path)); err != nil {
				t.Errorf("data directory was not created before opening the store: %v", err)
			}
			return store, nil
		},
		Events: eventSource,
		CreateWindow: func() {
			order = append(order, "window")
		},
		ShowFailureDialog: func(func()) {
			order = append(order, "dialog")
		},
		Quit: func() { order = append(order, "quit") },
	})

	if opened != store {
		t.Fatal("RunStartup did not return the opened store")
	}
	if !reflect.DeepEqual(order, []string{"open"}) {
		t.Fatalf("before the launch event order = %v, want only open", order)
	}

	eventSource.fire(events.Mac.ApplicationDidFinishLaunching)
	if !reflect.DeepEqual(order, []string{"open", "window"}) {
		t.Fatalf("after the launch event order = %v, want open then window", order)
	}

	eventSource.fire(events.Mac.ApplicationDidFinishLaunching)
	if strings.Contains(strings.Join(order, ","), "dialog") {
		t.Fatalf("a successful startup showed a failure dialog: %v", order)
	}
	if len(order) != 2 {
		t.Fatalf("the launch event created the window more than once: %v", order)
	}
}

func TestStartupStoreFailureCreatesNoWindowAndShowsOneDialogAfterLaunch(t *testing.T) {
	databasePath := filepath.Join(t.TempDir(), "Duty Tracker", "duty-tracker.db")
	eventSource := newFakeEvents()
	var order []string
	logger, logs := testLogger()
	var quit func()
	dialogs := 0

	opened := RunStartup(StartupOptions{
		DatabasePath: databasePath,
		OpenStore: func(string) (io.Closer, error) {
			order = append(order, "open")
			return nil, errors.New("disk exploded")
		},
		Events: eventSource,
		CreateWindow: func() {
			order = append(order, "window")
		},
		ShowFailureDialog: func(callback func()) {
			order = append(order, "dialog")
			dialogs++
			quit = callback
		},
		Quit:   func() { order = append(order, "quit") },
		Logger: logger,
	})

	if opened != nil {
		t.Fatal("RunStartup returned a store after a failure")
	}
	if !reflect.DeepEqual(order, []string{"open"}) {
		t.Fatalf("order before launch event = %v, want only open", order)
	}
	if !strings.Contains(logs.String(), "level=ERROR") ||
		!strings.Contains(logs.String(), databasePath) ||
		!strings.Contains(logs.String(), "disk exploded") {
		t.Fatalf("logs = %q, want an ERROR with the database path and underlying error", logs.String())
	}
	if dialogs != 0 {
		t.Fatalf("failure dialog shown %d times before the run loop was live", dialogs)
	}

	eventSource.fire(events.Mac.ApplicationDidFinishLaunching)
	if !reflect.DeepEqual(order, []string{"open", "dialog"}) {
		t.Fatalf("order after launch event = %v, want open then dialog and no window", order)
	}
	if dialogs != 1 {
		t.Fatalf("failure dialogs after launch = %d, want 1", dialogs)
	}
	if quit == nil {
		t.Fatal("failure dialog did not receive a quit callback")
	}
	quit()
	if !reflect.DeepEqual(order, []string{"open", "dialog", "quit"}) {
		t.Fatalf("order after Quit = %v, want open, dialog, quit", order)
	}

	eventSource.fire(events.Mac.ApplicationDidFinishLaunching)
	if dialogs != 1 {
		t.Fatalf("failure dialog shown %d times after a repeated launch event, want 1", dialogs)
	}
	if strings.Contains(strings.Join(order, ","), "window") {
		t.Fatalf("a store failure created a window: %v", order)
	}
}

func TestStartupRequiresAnOpenStoreFunction(t *testing.T) {
	logger, logs := testLogger()
	dialogs := 0
	opened := RunStartup(StartupOptions{
		DatabasePath:      filepath.Join(t.TempDir(), "duty-tracker.db"),
		Logger:            logger,
		ShowFailureDialog: func(func()) { dialogs++ },
	})

	if opened != nil {
		t.Fatal("RunStartup returned a store with no opener")
	}
	if !strings.Contains(logs.String(), "store opener is required") {
		t.Fatalf("logs = %q, want the missing opener error", logs.String())
	}
	if dialogs != 0 {
		t.Fatalf("failure dialog shown %d times before the run loop was live", dialogs)
	}
}

func TestStartupRefusesAnOpenerThatReturnsNoStore(t *testing.T) {
	logger, logs := testLogger()
	eventSource := newFakeEvents()
	dialogs := 0
	opened := RunStartup(StartupOptions{
		DatabasePath:      filepath.Join(t.TempDir(), "duty-tracker.db"),
		OpenStore:         func(string) (io.Closer, error) { return nil, nil },
		Events:            eventSource,
		Logger:            logger,
		ShowFailureDialog: func(func()) { dialogs++ },
	})
	eventSource.fire(events.Mac.ApplicationDidFinishLaunching)

	if opened != nil {
		t.Fatal("RunStartup returned a nil store as the opened store")
	}
	if !strings.Contains(logs.String(), "store opener returned nil") {
		t.Fatalf("logs = %q, want the nil store error", logs.String())
	}
	if dialogs != 1 {
		t.Fatalf("failure dialog shown %d times, want 1", dialogs)
	}
}

func TestStartupFallsBackToTheDefaultLoggerOnFailure(t *testing.T) {
	var captured strings.Builder
	previous := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&captured, nil)))
	t.Cleanup(func() { slog.SetDefault(previous) })

	opened := RunStartup(StartupOptions{
		DatabasePath: filepath.Join(t.TempDir(), "duty-tracker.db"),
		OpenStore: func(string) (io.Closer, error) {
			return nil, errors.New("disk exploded")
		},
	})

	if opened != nil {
		t.Fatal("RunStartup returned a store after a failure")
	}
	if !strings.Contains(captured.String(), "disk exploded") {
		t.Fatalf("default logger = %q, want the failure", captured.String())
	}
}

func TestStartupReportsADataDirectoryFailureWithoutOpeningTheStore(t *testing.T) {
	path := filepath.Join(t.TempDir(), "file")
	if err := os.WriteFile(path, []byte("not a directory"), 0o644); err != nil {
		t.Fatal(err)
	}
	eventSource := newFakeEvents()
	logger, logs := testLogger()
	openCalled := false
	dialogs := 0

	RunStartup(StartupOptions{
		DatabasePath: filepath.Join(path, "Duty Tracker", "duty-tracker.db"),
		OpenStore: func(string) (io.Closer, error) {
			openCalled = true
			return nil, nil
		},
		Events:            eventSource,
		ShowFailureDialog: func(func()) { dialogs++ },
		Logger:            logger,
	})
	eventSource.fire(events.Mac.ApplicationDidFinishLaunching)

	if openCalled {
		t.Fatal("OpenStore ran even though the data directory could not be created")
	}
	if dialogs != 1 {
		t.Fatalf("failure dialog shown %d times, want 1", dialogs)
	}
	if !strings.Contains(logs.String(), "database could not be opened") {
		t.Fatalf("logs = %q, want a startup failure log", logs.String())
	}
}

func TestMainWindowHooksRefreshOnFocusAndQuitOnlyWithoutATray(t *testing.T) {
	harness := newTrayHarness()
	tray, err := CreateAppTray(harness.options())
	if err != nil {
		t.Fatalf("CreateAppTray: %v", err)
	}
	defer tray.Destroy()

	quits := 0
	withTray := TrayWindowHooks(tray, func() { quits++ })
	window := newFakeWindow(application.WebviewWindowOptions{})
	AttachMainWindowEvents(window, withTray)

	window.fire(events.Common.WindowFocus)
	if got := harness.readCount(); got != 2 {
		t.Fatalf("window focus read current %d times, want initial + focus = 2", got)
	}
	window.fire(events.Common.WindowClosing)
	if quits != 0 {
		t.Fatalf("closing the window quit the app despite a live tray: quits=%d", quits)
	}

	withoutTray := TrayWindowHooks(nil, func() { quits++ })
	window.fire(events.Common.WindowClosing)
	withoutTray.OnClosing()
	if quits != 1 {
		t.Fatalf("no-tray closing quit %d times, want 1", quits)
	}
}

func TestAttachMainWindowEventsWithNilWindowReturnsNoop(t *testing.T) {
	stop := AttachMainWindowEvents(nil, MainWindowHooks{
		OnFocus:   func() { t.Error("focus ran without a window") },
		OnClosing: func() { t.Error("closing ran without a window") },
	})
	if stop == nil {
		t.Fatal("AttachMainWindowEvents(nil) returned a nil stop function")
	}
	stop()
}
