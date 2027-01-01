package main

import (
	"context"
	"embed"
	"fmt"
	"io"
	"log"
	"log/slog"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
	"github.com/marcelorodrigo/duty-tracker/app/internal/desktop"
	"github.com/marcelorodrigo/duty-tracker/app/internal/domain"
	"github.com/marcelorodrigo/duty-tracker/app/internal/gateway"
	"github.com/marcelorodrigo/duty-tracker/app/internal/ipc"
	"github.com/marcelorodrigo/duty-tracker/app/internal/logging"
	"github.com/marcelorodrigo/duty-tracker/app/internal/store"
	internalupdater "github.com/marcelorodrigo/duty-tracker/app/internal/updater"
	"github.com/marcelorodrigo/duty-tracker/app/internal/usecase"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
	wailsupdater "github.com/wailsapp/wails/v3/pkg/updater"
)

//go:embed all:frontend/dist
var assets embed.FS

// Register the one typed main-to-window event where `wails3 generate bindings` scans the shell
// package, with a direct call and a constant name so the generator discovers it.
func init() {
	application.RegisterEvent[contract.AppCommandPayload](contract.AppCommandChannel)
	application.RegisterEvent[contract.UpdateStatus](contract.UpdateEventChannel)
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
	var tray *desktop.AppTray

	webAssets, err := desktop.NewWebAssets(desktop.WebAssetsOptions{
		FS:           assets,
		RendererRoot: "frontend/dist",
		DevServerURL: desktop.DevServerURLForBuild(),
	})
	if err != nil {
		log.Fatal(err)
	}

	smokeArgs, err := desktop.ParseSmokeArgs(os.Args[1:])
	if err != nil {
		log.Fatal(err)
	}

	var smokeExitCode atomic.Int32

	realDataHome := application.Path(application.PathDataHome)
	dataHome, smokeHome, err := resolveDataHome(smokeArgs, realDataHome)
	if err != nil {
		log.Fatal(err)
	}

	loggers, logLevel, logCloser := setupLogging(dataHome, os.Stderr)
	if logCloser != nil {
		defer func() { _ = logCloser.Close() }()
	}
	appLogger := loggers.App

	app := application.New(desktop.ApplicationOptions(
		webAssets.AssetOptions(),
		loggers.System,
		logLevel,
		func() {
			if code := smokeExitCode.Load(); code != 0 {
				os.Exit(int(code))
			}
		},
	))

	packaged := !app.Env.Info().Debug && desktop.AppVersion != "0.0.0-dev"
	logAppStarted(desktop.AppVersion, packaged, dataHome, logLevel)

	dialogs := desktop.NewDialogs(&desktop.WailsDialogPresenter{App: app})

	var opened *store.Store
	storeCloser := desktop.RunStartup(desktop.StartupOptions{
		DatabasePath: desktop.DatabasePath(dataHome),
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
		Logger: appLogger,
	})

	// A failed store leaves no window and no tray: the run loop only presents the one-button Quit
	// dialog registered on the application-finished-launching event (#767). A smoke launch fails
	// fast instead of waiting for a human to dismiss that dialog.
	if storeCloser == nil {
		if smokeArgs.Enabled {
			if err := smokeHome.Cleanup(); err != nil {
				slog.Warn("smoke data directory cleanup failed", "error", err)
			}
			os.Exit(1)
		}

		if err := app.Run(); err != nil {
			slog.Error("application run failed", "error", err)
			os.Exit(1)
		}

		return
	}
	slog.Info("store opened", "path", desktop.DatabasePath(dataHome))

	var smokeResults chan desktop.SmokeOutcome
	if smokeArgs.Enabled {
		smokeResults = make(chan desktop.SmokeOutcome, 1)
		app.Event.On(desktop.SmokeResultEvent, func(event *application.CustomEvent) {
			outcome, decodeErr := desktop.DecodeSmokeOutcome(event.Data)
			if decodeErr != nil {
				outcome = desktop.SmokeOutcome{
					OK:      false,
					Stage:   "result",
					Message: decodeErr.Error(),
				}
			}

			select {
			case smokeResults <- outcome:
			default:
			}
		})
	}

	storedTheme, err := opened.Settings.ReadTheme()
	if err != nil {
		slog.Warn("theme preference could not be read; using the system theme", "error", err)
		storedTheme = domain.ThemeSystem
	}

	automaticUpdates, err := opened.Settings.ReadAutoUpdate()
	if err != nil {
		slog.Warn("automatic updates setting could not be read; using the default", "error", err)
		automaticUpdates = true
	}
	setupStatus, err := usecase.CurrentStatus(opened.Setup, opened.State)
	if err != nil {
		slog.Warn("setup status could not be read", "error", err)
	}
	setupComplete := err == nil && setupStatus.Completed
	slog.Info("setup status read", "completed", setupComplete)

	applyTheme := func(preference domain.ThemePreference) {
		slog.Info("theme applied", "preference", string(preference))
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

	if err := desktop.ConfigureUpdater(app.Updater, desktop.UpdaterOptions{
		CurrentVersion: desktop.AppVersion,
		Offline:        !packaged || smokeArgs.Enabled,
	}); err != nil {
		slog.Warn("updater configuration failed", "error", err)
	}

	updatesController := desktop.NewUpdatesController(desktop.UpdatesOptions{
		CurrentVersion: desktop.AppVersion,
		Runner:         app.Updater,
		Automatic:      automaticUpdates,
		SetupComplete:  setupComplete,
		Enabled:        packaged && !smokeArgs.Enabled,
		Emit: func(status contract.UpdateStatus) {
			app.Event.Emit(contract.UpdateEventChannel, status)
		},
		OnReady: func(ready bool) {
			if applicationMenu != nil {
				applicationMenu.ReportUpdateReady(ready)
			}
			if tray != nil {
				tray.Refresh()
			}
		},
		Logger: appLogger,
	})

	// The framework updater emits its lifecycle on the application event bus; the controller keeps
	// the renderer's snapshot in step and turns manual-check outcomes into notices.
	app.Event.On(wailsupdater.EventCheckStarted, func(*application.CustomEvent) {
		updatesController.OnCheckStarted()
	})
	app.Event.On(wailsupdater.EventDownloadStarted, func(event *application.CustomEvent) {
		release, _ := event.Data.(*wailsupdater.Release)
		updatesController.OnDownloadStarted(release)
	})
	app.Event.On(wailsupdater.EventDownloadProgress, func(event *application.CustomEvent) {
		progress, ok := event.Data.(wailsupdater.Progress)
		if !ok {
			return
		}
		updatesController.OnDownloadProgress(progress)
	})
	app.Event.On(wailsupdater.EventVerifying, func(event *application.CustomEvent) {
		release, _ := event.Data.(*wailsupdater.Release)
		updatesController.OnVerifying(release)
	})
	app.Event.On(wailsupdater.EventInstalling, func(event *application.CustomEvent) {
		release, _ := event.Data.(*wailsupdater.Release)
		updatesController.OnInstalling(release)
	})
	app.Event.On(wailsupdater.EventUpdateReady, func(event *application.CustomEvent) {
		release, _ := event.Data.(*wailsupdater.Release)
		updatesController.OnUpdateReady(release)
	})
	app.Event.On(wailsupdater.EventNoUpdate, func(*application.CustomEvent) {
		updatesController.OnNoUpdate()
	})

	clockService := ipc.NewClockService(clock)
	calendarFeedService := ipc.NewCalendarFeedService(
		opened.Profile,
		clock,
		gateway.NewHTTPCalendarFeedGateway(),
		domain.ParseCalendarFeed,
		opened.Periods,
		opened.Dismissed,
		opened.Settings,
	)
	syncController := desktop.NewCalendarSyncController(desktop.CalendarSyncOptions{
		Sync: calendarFeedService.Sync,
		ReadURL: func() (*string, error) {
			profile, err := opened.Profile.Find()
			if err != nil || profile == nil {
				return nil, err
			}
			return profile.CalendarFeedURL, nil
		},
		Logger: appLogger,
	})
	profileService := ipc.NewProfileService(opened.Profile, clock, opened.Database, syncController.ProfileSaved)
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
	setupService := ipc.NewSetupService(
		opened.Setup,
		opened.State,
		clock,
		opened.Settings,
		applyTheme,
		ipc.SetupLifecycle{
			OnComplete: func() {
				slog.Info("setup completed")
				updatesController.SetupCompleted()
				syncController.SetupCompleted()
			},
			OnReset: func() {
				slog.Info("setup reset")
				updatesController.SetupReset()
				syncController.SetupReset()
			},
		},
	)
	themeService := ipc.NewThemeService(opened.Settings, applyTheme)
	updatesService := ipc.NewUpdatesService(
		updatesController.Status,
		updatesController.Check,
		updatesController.Apply,
		opened.Settings,
		updatesController.SetAutomatic,
	)
	sidebarService := ipc.NewSidebarService(mainWindowTrust{
		controller: func() *desktop.MainWindowController { return controller },
		resolve:    WindowSender,
	}, func(open *bool) {
		if applicationMenu != nil {
			applicationMenu.ReportSidebarState(open)
		}
	})
	externalService := desktop.NewExternalService(app.Browser.OpenURL)
	clipboardService := desktop.NewClipboardService(app.Clipboard.SetText)
	logService := ipc.NewLogService()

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
	app.RegisterService(application.NewServiceWithOptions(updatesService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(sidebarService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(externalService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(clipboardService, serviceOptions))
	app.RegisterService(application.NewServiceWithOptions(logService, serviceOptions))

	// An older build staged pending updates in the bundle-id Caches directory. Remove only that
	// obsolete updater subtree on launch, leaving WKWebView caches untouched (#738). Smoke runs stay
	// isolated from the account's caches as well as its database.
	if !smokeArgs.Enabled {
		if err := internalupdater.CleanupObsoleteUpdaterCache(application.Path(application.PathCacheHome)); err != nil {
			slog.Warn("obsolete updater cache cleanup failed", "error", err)
		}
	}

	// Older Wails updater builds left launchable copies in wails-update-* siblings beside the app.
	// Remove only copies that carry our bundle id and a version not newer than this app; newer
	// pending payloads, dev builds and smoke runs are never touched.
	if packaged && runtime.GOOS == "darwin" && !smokeArgs.Enabled {
		if executable, err := os.Executable(); err != nil {
			slog.Warn("stale update staging cleanup failed", "error", err)
		} else {
			cleanupStaleUpdateStaging(executable, desktop.AppVersion)
		}
	}

	checkForUpdates := updatesController.Check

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
		ApplyUpdate:     updatesController.Apply,
		OpenHelp: func() {
			if err := desktop.OpenExternalURL(desktop.RepositoryURL, app.Browser.OpenURL); err != nil {
				slog.Warn("repository URL could not be opened", "error", err)
			}
		},
	})

	readCurrent := usecase.ReadCurrentOnCall(opened.Periods, clock)
	tray = desktop.CreateTrayOrReport(desktop.TrayOptions{
		ReadUpdateReady: updatesController.UpdateReady,
		ReadCurrent: func() desktop.CurrentOnCall {
			current, err := readCurrent()
			if err != nil {
				slog.Warn("tray could not read the current on-call period", "error", err)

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
			ApplyUpdate:     updatesController.Apply,
			Quit:            app.Quit,
		},
		ToggleWindow: controller.Toggle,
		NewTray:      desktop.WailsTrayFactory(app),
	}, appLogger)

	app.Window.OnCreate(func(window application.Window) {
		if window == nil || window.Name() != desktop.MainWindowName {
			return
		}
		desktop.AttachMainWindowEvents(window, desktop.TrayWindowHooks(tray, app.Quit))
		window.OnWindowEvent(events.Mac.WebViewDidFinishNavigation, func(*application.WindowEvent) {
			updatesController.Start()
			syncController.Start()
			if setupComplete {
				syncController.SetupCompleted()
			}
		})
		if smokeArgs.Enabled {
			desktop.AttachSmokeScript(window)
		}
	})

	var cleanupOnce sync.Once
	cleanup := func() {
		cleanupOnce.Do(func() {
			updatesController.Stop()
			syncController.Stop()
			if tray != nil {
				tray.Destroy()
			}
			controller.Close()
			if err := opened.Close(); err != nil {
				slog.Warn("store close failed at shutdown", "error", err)
			}
			if smokeArgs.Enabled {
				if err := smokeHome.Cleanup(); err != nil {
					slog.Warn("smoke data directory cleanup failed", "error", err)
				}
			}
			slog.Info("shutdown complete")
		})
	}
	app.OnShutdown(cleanup)

	if smokeArgs.Enabled {
		go runSmoke(smokeResults, desktop.SmokeTimeout, smokeExitCode.Store, app.Quit)
	}

	if err := app.Run(); err != nil {
		cleanup()
		slog.Error("application run failed", "error", err)
		os.Exit(1)
	}
}

// resolveDataHome picks the data home for this launch: the real one normally, or the isolated
// smoke root when --smoke is active.
func resolveDataHome(smokeArgs desktop.SmokeArgs, realDataHome string) (string, desktop.SmokeDataHome, error) {
	if !smokeArgs.Enabled {
		return realDataHome, desktop.SmokeDataHome{}, nil
	}
	smokeHome, err := desktop.ResolveSmokeDataHome(smokeArgs, realDataHome, nil)
	if err != nil {
		return "", desktop.SmokeDataHome{}, err
	}

	return smokeHome.Root, smokeHome, nil
}

// setupLogging parses the log level, opens the log file and installs the app logger as the
// process default.
func setupLogging(dataHome string, mirror io.Writer) (*logging.Loggers, slog.Level, io.Closer) {
	level := logging.ParseLevel(os.Getenv("DUTY_TRACKER_LOG_LEVEL"))
	loggers, closer := openLoggers(dataHome, level, mirror)
	slog.SetDefault(loggers.App)

	return loggers, level, closer
}

// openLoggers opens the app log file under the data home. A file that cannot be opened falls back
// to the mirror (stderr in the app) so startup continues.
func openLoggers(dataHome string, level slog.Level, mirror io.Writer) (*logging.Loggers, io.Closer) {
	path := filepath.Join(dataHome, desktop.DataDirectoryName, "duty-tracker.log")
	loggers, closer, err := logging.Open(logging.OpenOptions{Path: path, Level: level, Mirror: mirror})
	if err != nil {
		loggers = logging.Fallback(level, mirror)
		loggers.App.Error("log file could not be opened; logging to stderr", "path", path, "error", err)

		return loggers, nil
	}

	return loggers, closer
}

func cleanupStaleUpdateStaging(executablePath, version string) {
	removed, err := internalupdater.CleanupStaleUpdateStaging(executablePath, version)
	if err != nil {
		slog.Warn("stale update staging cleanup failed", "error", err)
	}
	if len(removed) > 0 {
		slog.Info("stale update staging removed", "count", len(removed))
	}
}

func logAppStarted(version string, packaged bool, dataHome string, level slog.Level) {
	slog.Info(
		"app started",
		"version", version,
		"packaged", packaged,
		"dataDir", filepath.Join(dataHome, desktop.DataDirectoryName),
		"logLevel", level.String(),
	)
}

// runSmoke waits for the page-driven smoke result (or its timeout), prints the outcome and quits
// the shell. PostShutdown turns a recorded failure into a non-zero process exit code after the
// normal cleanup has closed the store and removed the throwaway profile.
func runSmoke(
	results <-chan desktop.SmokeOutcome,
	timeout time.Duration,
	setExitCode func(int32),
	quit func(),
) {
	var outcome desktop.SmokeOutcome
	select {
	case outcome = <-results:
	case <-time.After(timeout):
		outcome = desktop.SmokeOutcome{
			OK:      false,
			Stage:   "timeout",
			Message: fmt.Sprintf("smoke did not finish within %s", timeout),
		}
	}

	if outcome.OK {
		fmt.Printf("[smoke] PASS version=%s stages=%s message=%s details=%v\n",
			desktop.AppVersion, strings.Join(outcome.Stages, ","), outcome.Message, outcome.Details)
		setExitCode(0)
		quit()

		return
	}

	setExitCode(1)
	fmt.Fprintf(os.Stderr, "[smoke] FAIL stage=%s message=%s stages=%s\n",
		outcome.Stage, outcome.Message, strings.Join(outcome.Stages, ","))
	quit()
}
