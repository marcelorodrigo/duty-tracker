package contract

// DayOfWeek is the wire spelling of a day of the week, matching the stored column.
type DayOfWeek string

// The day names as stored in the working-days column.
const (
	DayMonday    DayOfWeek = "MONDAY"
	DayTuesday   DayOfWeek = "TUESDAY"
	DayWednesday DayOfWeek = "WEDNESDAY"
	DayThursday  DayOfWeek = "THURSDAY"
	DayFriday    DayOfWeek = "FRIDAY"
	DaySaturday  DayOfWeek = "SATURDAY"
	DaySunday    DayOfWeek = "SUNDAY"
)

// DaysOfWeek is the contract's calendar order, Monday first.
var DaysOfWeek = [...]DayOfWeek{
	DayMonday,
	DayTuesday,
	DayWednesday,
	DayThursday,
	DayFriday,
	DaySaturday,
	DaySunday,
}

// ClockNowResponse is the answer to clock:now: the business wall clock to the minute.
type ClockNowResponse struct {
	Now string `json:"now"`
}
