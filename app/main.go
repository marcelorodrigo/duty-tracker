package main

import (
	"context"
	"embed"
	"log"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
	"github.com/marcelorodrigo/duty-tracker/app/internal/desktop"
	"github.com/marcelorodrigo/duty-tracker/app/internal/domain"
	"github.com/marcelorodrigo/duty-tracker/app/internal/ipc"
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

func main() {
	clock := ipc.NewClockService(domain.SystemClock())

	app := application.New(application.Options{
		Name:        desktop.AppName,
		Description: desktop.AppName,
		Services: []application.Service{
			application.NewServiceWithOptions(clock, application.ServiceOptions{
				MarshalError: ipc.MarshalError,
			}),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		Mac: application.MacOptions{
			// Closing the last window leaves the app alive in the tray; Quit cleans up on shutdown.
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
	})

	controller := desktop.NewMainWindowController(desktop.ControllerOptions{
		NewWindow: func(options application.WebviewWindowOptions) desktop.RuntimeWindow {
			return app.Window.NewWithOptions(options)
		},
		Events:   app.Event,
		DarkMode: app.Env,
		// The composition root reads the stored preference before Run; this ticket's shell
		// defaults to the system appearance until the theme use case is wired.
		InitialTheme: desktop.ThemeSystem,
	})
	app.OnShutdown(controller.Close)

	app.Event.OnApplicationEvent(events.Common.ApplicationStarted, func(*application.ApplicationEvent) {
		controller.ApplyThemePreference(controller.ThemePreference())
		controller.Show()
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
