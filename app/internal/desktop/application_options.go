package desktop

import (
	"log/slog"

	"github.com/wailsapp/wails/v3/pkg/application"
)

// ApplicationOptions wires the Wails application: Wails system messages share the log file
// through systemLogger (capped at Info by logging.Open), the asset server's per-file logging
// stays off, and closing the last window leaves the app alive in the tray.
func ApplicationOptions(
	assets application.AssetOptions,
	systemLogger *slog.Logger,
	level slog.Level,
	postShutdown func(),
) application.Options {
	assets.DisableLogging = true

	return application.Options{
		Name:         AppName,
		Description:  AppName,
		Assets:       assets,
		Logger:       systemLogger,
		LogLevel:     level,
		PostShutdown: postShutdown,
		Mac: application.MacOptions{
			// Closing the last window leaves the app alive in the tray; Quit cleans up on shutdown.
			// If the tray could not be created, TrayWindowHooks quits on the main window closing.
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
	}
}
