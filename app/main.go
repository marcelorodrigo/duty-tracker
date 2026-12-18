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
	"github.com/marcelorodrigo/duty-tracker/app/internal/gateway"
	"github.com/marcelorodrigo/duty-tracker/app/internal/ipc"
	"github.com/marcelorodrigo/duty-tracker/app/internal/store"
	internalupdater "github.com/marcelorodrigo/duty-tracker/app/internal/updater"
	"github.com/marcelorodrigo/duty-tracker/app/internal/usecase"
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
	clock := domain.SystemClock()
	var controller *desktop.MainWindowController
	var applicationMenu *desktop.ApplicationMenu

	webAssets, err := desktop.NewWebAssets(desktop.WebAssetsOptions{
		FS:           assets,
		RendererRoot: "frontend/dist",
		DevServerURL: desktop.DevServerURLForBuild(),
	})
	if err != nil {
		log.Fatal(err)
	}

	app := application.New(application.Options{
		Name:        desktop.AppName,
		Description: desktop.AppName,
		Assets:      webAssets.AssetOptions(),
		Mac: application.MacOptions{
			// Closing the last window leaves the app alive in the tray; Quit cleans up on shutdown.
			// If the tray could not be created, TrayWindowHooks quits on the main window closing.
			ApplicationShouldTerminateAfterLastWindowClosed: false,
		},
	})

	dialogs := desktop.NewDialogs(&desktop.WailsDialogPresenter{App: app})

	var opened *store.Store
	storeCloser := desktop.RunStartup(desktop.StartupOptions{
		DatabasePath: desktop.DatabasePath(application.Path(application.PathDataHome)),
		OpenStore: func(path string) (io.Closer, error) {
			openedStore, err := store.OpenStore(store.OpenStoreOptions{File: path})
			if err != nil {
				return nil, err
			}
			opened = openedStore

			return openedStore, nil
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

	// A failed store leaves no window and no tray: the run loop only presents the one-button Quit
	// dialog registered on the application-finished-launching event (#767).
	if storeCloser == nil {
		if err := app.Run(); err != nil {
			log.Fatal(err)
		}

		return
	}

	storedTheme, err := opened.Settings.ReadTheme()
	if err != nil {
		log.Printf("[startup] reading theme preference: %v", err)
		storedTheme = domain.ThemeSystem
	}

	applyTheme := func(preference domain.ThemePreference) {
		if controller != nil {
			controller.ApplyThemePreference(desktop.ThemePreference(preference))
		}
	}

	controller = desktop.NewMainWindowController(desktop.ControllerOptions{
		NewWindow: func(options application.WebviewWindowOptions) desktop.RuntimeWindow {
			return app.Window.NewWithOptions(options)
		},
		Events:       app.Event,
		DarkMode:     app.Env,
		InitialTheme: desktop.ThemePreference(storedTheme),
	})

	clockService := ipc.NewClockService(clock)
	profileService := ipc.NewProfileService(opened.Profile, clock)
	rateService := ipc.NewCompensationRateService(opened.Rates)
	periodService := ipc.NewOnCallPeriodService(opened.Periods, opened.Holidays, clock, opened.Database)
	periodCalculationService := ipc.NewOnCallPeriodCalculationService(
		opened.Periods,
		opened.Holidays,
		opened.Profile,
		opened.Incidents,
		opened.Rates,
	)
	incidentService := ipc.NewIncidentService(opened.Incidents, opened.Periods, opened.Profile, opened.Holidays, opened.Rates, clock)
	holidayService := ipc.NewHolidayService(opened.Periods, opened.Holidays)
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
	}, func(open *bool) {
		if applicationMenu != nil {
			applicationMenu.ReportSidebarState(open)
		}
	})
	externalService := desktop.NewExternalService(app.Browser.OpenURL)

	serviceOptions := application.ServiceOptions{MarshalError: ipc.MarshalError}
	app.RegisterService(application.NewServiceWithOptions(clockService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(profileService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(rateService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(periodService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(periodCalculationService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(incidentService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(holidayService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(calendarFeedService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(setupService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(themeService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(sidebarService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(externalService, serviceOptions))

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

	applicationMenu = desktop.NewApplicationMenu(&desktop.WailsMenuApplier{App: app}, desktop.ApplicationMenuOptions{
		AppName:    desktop.AppName,
		IsPackaged: !app.Env.Info().Debug,
		Show:       show,
		ToggleSidebar: func() {
			controller.Send(contract.AppCommandPayload{Type: contract.AppCommandToggleSidebar})
		},
		CheckForUpdates: checkForUpdates,
		OpenHelp: func() {
			if err := desktop.OpenExternalURL(desktop.RepositoryURL, app.Browser.OpenURL); err != nil {
				log.Printf("[menu] could not open repository: %v", err)
			}
		},
	})

	readCurrent := usecase.ReadCurrentOnCall(opened.Periods, clock)
	tray := desktop.CreateTrayOrReport(desktop.TrayOptions{
		ReadCurrent: func() desktop.CurrentOnCall {
			current, err := readCurrent()
			if err != nil {
				log.Printf("[tray] reading on-call periods: %v", err)

				return desktop.CurrentOnCall{Status: desktop.OnCallNone}
			}
			if current.Period == nil {
				return desktop.CurrentOnCall{Status: desktop.OnCallNone}
			}

			period := desktop.TrayPeriod{
				ID:            current.Period.ID,
				StartDateTime: current.Period.StartDateTime,
				EndDateTime:   current.Period.EndDateTime,
				CreatedAt:     current.Period.CreatedAt,
			}
			switch current.Status {
			case usecase.OnCallStatusActive:
				return desktop.CurrentOnCall{Status: desktop.OnCallActive, Period: &period}
			case usecase.OnCallStatusScheduled:
				return desktop.CurrentOnCall{Status: desktop.OnCallScheduled, Period: &period}
			default:
				return desktop.CurrentOnCall{Status: desktop.OnCallNone}
			}
		},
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
		if err := opened.Close(); err != nil {
			log.Printf("[shutdown] close store: %v", err)
		}
	})

	if err := app.Run(); err != nil {
		_ = opened.Close()
		log.Fatal(err)
	}
}
