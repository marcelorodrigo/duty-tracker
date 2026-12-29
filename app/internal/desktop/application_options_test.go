package desktop

import (
	"log/slog"
	"testing"

	"github.com/wailsapp/wails/v3/pkg/application"
)

func TestApplicationOptionsWireTheSystemLoggerAndDisableAssetLogging(t *testing.T) {
	logger, _ := testLogger()
	shutdown := false

	options := ApplicationOptions(
		application.AssetOptions{},
		logger,
		slog.LevelDebug,
		func() { shutdown = true },
	)

	if options.Name != AppName || options.Description != AppName {
		t.Errorf("name = %q, description = %q, want %q", options.Name, options.Description, AppName)
	}
	if options.Logger != logger {
		t.Error("application options did not use the supplied system logger")
	}
	if options.LogLevel != slog.LevelDebug {
		t.Errorf("LogLevel = %v, want Debug", options.LogLevel)
	}
	if !options.Assets.DisableLogging {
		t.Error("asset server logging was not disabled")
	}
	if options.Mac.ApplicationShouldTerminateAfterLastWindowClosed {
		t.Error("closing the last window must not quit while the tray can keep the app alive")
	}
	options.PostShutdown()
	if !shutdown {
		t.Error("PostShutdown callback was not wired")
	}
}
