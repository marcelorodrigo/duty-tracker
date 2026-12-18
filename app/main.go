package main

import (
	"embed"
	"log"

	"github.com/marcelorodrigo/duty-tracker/app/internal/desktop"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	app := application.New(application.Options{
		Name:        desktop.AppName,
		Description: desktop.AppName,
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
