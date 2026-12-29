package desktop

import (
	"log/slog"
	"strings"
	"sync"
	"time"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
)

// CalendarSyncInterval is how often an automatic sync runs while the app is open.
const CalendarSyncInterval = time.Hour

// CalendarSyncOptions wires the calendar sync into the setup and profile lifecycle.
type CalendarSyncOptions struct {
	Sync      func() (contract.CalendarFeedSyncResult, error)
	ReadURL   func() (*string, error)
	Logger    *slog.Logger
	NewTicker func(time.Duration) TrayTicker
	Interval  time.Duration
}

// CalendarSyncController runs a silent sync after setup and on its hourly schedule.
type CalendarSyncController struct {
	mu            sync.Mutex
	syncFeed      func() (contract.CalendarFeedSyncResult, error)
	readURL       func() (*string, error)
	logger        *slog.Logger
	newTicker     func(time.Duration) TrayTicker
	interval      time.Duration
	started       bool
	stopped       bool
	setupComplete bool
	inFlight      bool
	lastURL       string
	ticker        TrayTicker
	tickerStop    chan struct{}
}

// NewCalendarSyncController builds the calendar sync controller.
func NewCalendarSyncController(options CalendarSyncOptions) *CalendarSyncController {
	interval := options.Interval
	if interval <= 0 {
		interval = CalendarSyncInterval
	}
	newTicker := options.NewTicker
	if newTicker == nil {
		newTicker = func(interval time.Duration) TrayTicker {
			return &timeTicker{ticker: time.NewTicker(interval)}
		}
	}
	logger := options.Logger
	if logger == nil {
		logger = slog.Default()
	}

	return &CalendarSyncController{
		syncFeed:  options.Sync,
		readURL:   options.ReadURL,
		logger:    logger,
		newTicker: newTicker,
		interval:  interval,
	}
}

// Start remembers the stored URL without running a sync.
func (c *CalendarSyncController) Start() {
	c.mu.Lock()
	if c.started || c.stopped {
		c.mu.Unlock()
		return
	}
	c.started = true
	c.mu.Unlock()

	var url *string
	var err error
	if c.readURL != nil {
		url, err = c.readURL()
	}

	c.mu.Lock()
	if err == nil && url != nil {
		c.lastURL = strings.TrimSpace(*url)
	}
	c.startTickerLocked()
	c.mu.Unlock()
	if err != nil {
		c.logger.Warn("reading saved calendar feed URL failed", "error", err)
	}
}

// SetupCompleted syncs once and starts the hourly schedule when the app has started.
func (c *CalendarSyncController) SetupCompleted() {
	c.mu.Lock()
	if c.setupComplete || c.stopped {
		c.mu.Unlock()
		return
	}
	c.setupComplete = true
	c.startTickerLocked()
	c.mu.Unlock()

	c.trigger()
}

// ProfileSaved syncs once when setup is complete and the saved URL changes to a non-empty value.
func (c *CalendarSyncController) ProfileSaved(url *string) {
	if url == nil {
		return
	}
	value := strings.TrimSpace(*url)
	if value == "" {
		return
	}

	c.mu.Lock()
	if c.stopped || !c.setupComplete || value == c.lastURL {
		c.mu.Unlock()
		return
	}
	c.lastURL = value
	c.mu.Unlock()

	c.trigger()
}

// SetupReset stops the schedule and forgets setup completion.
func (c *CalendarSyncController) SetupReset() {
	c.mu.Lock()
	c.setupComplete = false
	c.stopTickerLocked()
	c.mu.Unlock()
}

// Stop stops the schedule and ignores later triggers.
func (c *CalendarSyncController) Stop() {
	c.mu.Lock()
	c.stopped = true
	c.stopTickerLocked()
	c.mu.Unlock()
}

func (c *CalendarSyncController) startTickerLocked() {
	if !c.started || c.stopped || !c.setupComplete || c.ticker != nil {
		return
	}
	ticker := c.newTicker(c.interval)
	stop := make(chan struct{})
	c.ticker = ticker
	c.tickerStop = stop
	go c.loop(ticker, stop)
}

func (c *CalendarSyncController) stopTickerLocked() {
	if c.ticker == nil {
		return
	}
	close(c.tickerStop)
	c.ticker.Stop()
	c.ticker = nil
	c.tickerStop = nil
}

func (c *CalendarSyncController) loop(ticker TrayTicker, stop <-chan struct{}) {
	for {
		select {
		case <-stop:
			return
		case _, ok := <-ticker.Chan():
			if !ok {
				return
			}
			c.trigger()
		}
	}
}

func (c *CalendarSyncController) trigger() {
	c.mu.Lock()
	reason := ""
	switch {
	case c.stopped:
		reason = "stopped"
	case !c.setupComplete:
		reason = "setup not complete"
	case c.inFlight:
		reason = "sync in flight"
	case c.syncFeed == nil:
		reason = "sync unavailable"
	}
	if reason != "" {
		c.mu.Unlock()
		c.logger.Debug("calendar feed sync skipped", "reason", reason)

		return
	}
	c.inFlight = true
	c.mu.Unlock()
	c.logger.Info("calendar feed sync started")

	go func() {
		result, err := c.syncFeed()
		c.mu.Lock()
		c.inFlight = false
		c.mu.Unlock()
		if err != nil {
			c.logger.Warn("calendar feed sync failed", "error", err)

			return
		}
		c.logger.Info(
			"calendar feed sync completed",
			"imported", result.Imported,
			"updated", result.Updated,
			"skipped", result.Skipped,
		)
	}()
}
