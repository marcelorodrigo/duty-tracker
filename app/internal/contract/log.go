package contract

// LogRecordRequest is one renderer failure the bridge forwards to the Go log file.
type LogRecordRequest struct {
	Level   string `json:"level"`
	Message string `json:"message"`
}
