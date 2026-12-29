package desktop

import (
	"bytes"
	"log/slog"
	"sync"
)

// lockedBuffer is a goroutine-safe log capture: controllers log from background goroutines while
// tests poll for records.
type lockedBuffer struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (b *lockedBuffer) Write(p []byte) (int, error) {
	b.mu.Lock()
	defer b.mu.Unlock()

	return b.buf.Write(p)
}

func (b *lockedBuffer) String() string {
	b.mu.Lock()
	defer b.mu.Unlock()

	return b.buf.String()
}

// testLogger captures structured records in a locked buffer at Debug level, for the shell tests
// that assert what the controllers logged.
func testLogger() (*slog.Logger, *lockedBuffer) {
	logs := &lockedBuffer{}

	return slog.New(slog.NewTextHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug})), logs
}
