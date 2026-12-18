package main

import (
	"context"
	"embed"
	"io"
	"log"
	"os"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
	"github.com/marcelorodrigo/duty-tracker/app/internal/desktop"
	"github.com/marcelorodrigo/duty-tracker/app/internal/domain"
	"github.com/marcelorodrigo/duty-tracker/app/internal/ipc"
	"github.com/marcelorodrigo/duty-tracker/app/internal/store"
	internalupdater "github.com/marcelorodrigo/duty-tracker/app/internal/updater"
	"github.com/wailsapp/wails/v3/pkg/application"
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
	clock := domain.SystemClock()
	clockService := ipc.NewClockService(clock)

	app := application.New(application.Options{
		Name:        desktop.AppName,
		Description: desktop.AppName,
		Services: []application.Service{
			application.NewServiceWithOptions(clockService, application.ServiceOptions{
				MarshalError: ipc.MarshalError,
			}),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
		},
		Mac: application.MacOptions{
			// Closing the last window leaves the app alive in the tray; Quit cleans up on shutdown.
			// If the tray could not be created, TrayWindowHooks quits on the main window closing.
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
	})

	controller := desktop.NewMainWindowController(desktop.ControllerOptions{
		NewWindow: func(options application.WebviewWindowOptions) desktop.RuntimeWindow {
			return app.Window.NewWithOptions(options)
		},
		Events:   app.Event,
		DarkMode: app.Env,
		// The stored preference is read from the store before the launch event creates the window.
		InitialTheme: desktop.ThemeSystem,
	})
	dialogs := desktop.NewDialogs(&desktop.WailsDialogPresenter{App: app})

	var opened *store.Store
	storeCloser := desktop.RunStartup(desktop.StartupOptions{
		DatabasePath: desktop.DatabasePath(application.Path(application.PathDataHome)),
		OpenStore: func(path string) (io.Closer, error) {
			store, err := store.OpenStore(store.OpenStoreOptions{File: path})
			if err != nil {
				return nil, err
			}
			opened = store

			return store, nil
		},
		Events:            app.Event,
		Quit:              app.Quit,
		ShowFailureDialog: dialogs.ShowStartupFailure,
		CreateWindow: func() {
			controller.ApplyThemePreference(controller.ThemePreference())
			controller.Show()
		},
		Stderr: os.Stderr,
	})

	if storeCloser == nil {
		if err := app.Run(); err != nil {
			log.Fatal(err)
		}

		return
	}

	if preference, err := opened.Settings.ReadTheme(); err == nil {
		controller.ApplyThemePreference(desktop.ThemePreference(preference))
	} else {
		log.Printf("[startup] reading theme preference: %v", err)
	}

	// The old Electron updater staged a bundle in the bundle-id Caches directory. Remove only that
	// obsolete updater subtree on launch, leaving WKWebView caches untouched (#738).
	if err := internalupdater.CleanupObsoleteElectronUpdater(application.Path(application.PathCacheHome)); err != nil {
		log.Printf("[startup] obsolete Electron updater cleanup: %v", err)
	}

	if err := desktop.ConfigureUpdater(app.Updater, desktop.UpdaterOptions{
		CurrentVersion: desktop.AppVersion,
	}); err != nil {
		log.Printf("[updater] configuration failed: %v", err)
	}

	checkForUpdates := func() {
		go func() {
			if err := app.Updater.CheckAndInstall(context.Background()); err != nil {
				log.Printf("[updater] check failed: %v", err)
			}
		}()
	}

	show := func(command contract.AppCommandPayload) {
		controller.Show()
		controller.Send(command)
	}
	periodCommand := func(commandType string) func(int) {
		return func(periodID int) {
			id := periodID
			controller.Show()
			controller.Send(contract.AppCommandPayload{Type: commandType, PeriodID: &id})
		}
	}

	desktop.NewApplicationMenu(&desktop.WailsMenuApplier{App: app}, desktop.ApplicationMenuOptions{
		AppName:    desktop.AppName,
		IsPackaged: !app.Env.Info().Debug,
		Show:       show,
		ToggleSidebar: func() {
			controller.Send(contract.AppCommandPayload{Type: contract.AppCommandToggleSidebar})
		},
		CheckForUpdates: checkForUpdates,
		OpenHelp: func() {
			// #768 replaces this direct browser call with the external:open operation.
			if err := app.Browser.OpenURL(desktop.RepositoryURL); err != nil {
				log.Printf("[menu] could not open repository: %v", err)
			}
		},
	})

	tray := desktop.CreateTrayOrReport(desktop.TrayOptions{
		ReadCurrent: periodReader(opened.Database, clock),
		Actions: desktop.TrayMenuActions{
			OpenApp:         controller.Show,
			LogIncident:     periodCommand(contract.AppCommandLogIncident),
			Report:          periodCommand(contract.AppCommandOpenReport),
			CheckForUpdates: checkForUpdates,
			Quit:            app.Quit,
		},
		ToggleWindow: controller.Toggle,
		NewTray:      desktop.WailsTrayFactory(app),
	}, log.Printf)

	app.Window.OnCreate(func(window application.Window) {
		if window == nil || window.Name() != desktop.MainWindowName {
			return
		}
		desktop.AttachMainWindowEvents(window, desktop.TrayWindowHooks(tray, app.Quit))
	})

	app.OnShutdown(func() {
		if tray != nil {
			tray.Destroy()
		}
		controller.Close()
		if opened != nil {
			_ = opened.Close()
		}
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}

// periodReader answers the tray's current period from the stored on-call rows and the business
// clock. It is read again for every refresh, so the menu can never show yesterday's handover.
func periodReader(database store.Database, clock domain.Clock) func() desktop.CurrentOnCall {
	return func() desktop.CurrentOnCall {
		rows, err := database.All(
			"SELECT id, start_date_time, end_date_time, created_at FROM on_call_period",
		)
		if err != nil {
			log.Printf("[tray] reading on-call periods: %v", err)

			return desktop.CurrentOnCall{Status: desktop.OnCallNone}
		}

		periods := make([]desktop.TrayPeriod, 0, len(rows))
		for _, row := range rows {
			id, hasID := row.Int("id")
			start, hasStart := row.String("start_date_time")
			end, hasEnd := row.String("end_date_time")
			created, hasCreated := row.String("created_at")
			if !hasID || !hasStart || !hasEnd || !hasCreated {
				continue
			}
			periods = append(periods, desktop.TrayPeriod{
				ID:            id,
				StartDateTime: start,
				EndDateTime:   end,
				CreatedAt:     created,
			})
		}

		return desktop.CurrentOnCallFor(periods, clock.Now())
	}
}
