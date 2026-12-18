package main

import (
	"context"
	"embed"
	"log"
	"os"
	"path/filepath"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
	"github.com/marcelorodrigo/duty-tracker/app/internal/desktop"
	"github.com/marcelorodrigo/duty-tracker/app/internal/domain"
	"github.com/marcelorodrigo/duty-tracker/app/internal/gateway"
	"github.com/marcelorodrigo/duty-tracker/app/internal/ipc"
	"github.com/marcelorodrigo/duty-tracker/app/internal/store"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend/dist
var assets embed.FS

// Register the one typed main-to-window event where `wails3 generate bindings` scans the shell
// package, with a direct call and a constant name so the generator discovers it.
func init() {
	application.RegisterEvent[contract.AppCommandPayload](contract.AppCommandChannel)
}

// WindowSender reads the calling window from the Wails request context for the IPC sender-trust
// guard. It stays in the shell because internal/ipc must not import pkg/application.
func WindowSender(ctx context.Context) (ipc.WindowIdentity, bool) {
	window, ok := ctx.Value(application.WindowKey).(application.Window)
	if !ok || window == nil {
		return ipc.WindowIdentity{}, false
	}

	return ipc.WindowIdentity{ID: window.ID(), Name: window.Name()}, true
}

// mainWindowTrust checks the live main window's identity. The window is created after the services
// are registered, so the controller is read through a supplier rather than captured once.
type mainWindowTrust struct {
	controller func() *desktop.MainWindowController
	resolve    ipc.SenderResolver
}

func (t mainWindowTrust) Allows(ctx context.Context) bool {
	if t.controller == nil || t.resolve == nil {
		return false
	}
	controller := t.controller()
	if controller == nil {
		return false
	}
	sender, ok := t.resolve(ctx)

	return ok && sender.Name == desktop.MainWindowName && controller.OwnsWindow(sender.ID)
}

func main() {
	opened, err := openStore()
	if err != nil {
		// #767 moves this to the one-button Quit error dialog shown once the run loop is live.
		log.Fatalf("[startup] %v", err)
	}

	clock := domain.SystemClock()
	var controller *desktop.MainWindowController

	applyTheme := func(preference domain.ThemePreference) {
		if controller != nil {
			controller.ApplyThemePreference(desktop.ThemePreference(preference))
		}
	}

	storedTheme, err := opened.Settings.ReadTheme()
	if err != nil {
		_ = opened.Close()
		log.Fatalf("[startup] read theme preference: %v", err)
	}

	clockService := ipc.NewClockService(clock)
	profileService := ipc.NewProfileService(opened.Profile, clock)
	calendarFeedService := ipc.NewCalendarFeedService(
		opened.Profile,
		clock,
		gateway.NewHTTPCalendarFeedGateway(),
		domain.ParseCalendarFeed,
	)
	setupService := ipc.NewSetupService(opened.Setup, opened.State, clock, opened.Settings, applyTheme)
	themeService := ipc.NewThemeService(opened.Settings, applyTheme)
	sidebarService := ipc.NewSidebarService(mainWindowTrust{
		controller: func() *desktop.MainWindowController { return controller },
		resolve:    WindowSender,
	}, func(*bool) {
		// The application menu owns the sidebar state (#767); reports are validated here and
		// forwarded once the shell menu is wired.
	})

	serviceOptions := application.ServiceOptions{MarshalError: ipc.MarshalError}
	app := application.New(application.Options{
		Name:        desktop.AppName,
		Description: desktop.AppName,
		Services: []application.Service{
			application.NewServiceWithOptions(clockService, serviceOptions),
			application.NewServiceWithOptions(profileService, serviceOptions),
			application.NewServiceWithOptions(calendarFeedService, serviceOptions),
			application.NewServiceWithOptions(setupService, serviceOptions),
			application.NewServiceWithOptions(themeService, serviceOptions),
			application.NewServiceWithOptions(sidebarService, serviceOptions),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		Mac: application.MacOptions{
			// Closing the last window leaves the app alive in the tray; Quit cleans up on shutdown.
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
	})

	controller = desktop.NewMainWindowController(desktop.ControllerOptions{
		NewWindow: func(options application.WebviewWindowOptions) desktop.RuntimeWindow {
			return app.Window.NewWithOptions(options)
		},
		Events:       app.Event,
		DarkMode:     app.Env,
		InitialTheme: desktop.ThemePreference(storedTheme),
	})
	app.OnShutdown(func() {
		controller.Close()
		if err := opened.Close(); err != nil {
			log.Printf("[shutdown] close store: %v", err)
		}
	})

	app.Event.OnApplicationEvent(events.Common.ApplicationStarted, func(*application.ApplicationEvent) {
		controller.ApplyThemePreference(controller.ThemePreference())
		controller.Show()
	})

	if err := app.Run(); err != nil {
		_ = opened.Close()
		log.Fatal(err)
	}
}

func openStore() (*store.Store, error) {
	dir := filepath.Join(application.Path(application.PathDataHome), desktop.AppName)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}

	return store.OpenStore(store.OpenStoreOptions{File: filepath.Join(dir, "duty-tracker.db")})
}
