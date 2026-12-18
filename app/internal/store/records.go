package store

// The shapes the five tables hand back and take in. Dates, times, timestamps and money stay the
// strings the database stores: turning '0.06700' into money for a calculation is domain's job, and
// turning '2026-04-27T09:00' into a wall-clock value is the same job. A repository that parsed
// them here would give the domain two ways to interpret the same column.

// EngineerProfileRecord is one row of engineer_profile.
type EngineerProfileRecord struct {
	ID                        int
	WorkingDays               string
	WorkStartTime             string
	WorkEndTime               string
	HourlyRate                string
	StandbyWeekdaySaturdayPct string
	StandbySundayHolidayPct   string
	CalendarFeedURL           *string
	CreatedAt                 string
}

// EngineerProfileValues is everything an update may write; CreatedAt is the row's own history.
type EngineerProfileValues struct {
	WorkingDays               string
	WorkStartTime             string
	WorkEndTime               string
	HourlyRate                string
	StandbyWeekdaySaturdayPct string
	StandbySundayHolidayPct   string
	CalendarFeedURL           *string
}

// EngineerProfileInsert is everything a create writes; the id is the database's.
type EngineerProfileInsert struct {
	WorkingDays               string
	WorkStartTime             string
	WorkEndTime               string
	HourlyRate                string
	StandbyWeekdaySaturdayPct string
	StandbySundayHolidayPct   string
	CalendarFeedURL           *string
	CreatedAt                 string
}

// CompensationRateRecord is one row of compensation_rate.
type CompensationRateRecord struct {
	ID              int
	RateCategory    string
	OvertimeDayType *string
	Label           string
	TimeFrom        *string
	TimeTo          *string
	Percentage      string
}

// CompensationRateInsert is everything a create writes; the id is the database's.
type CompensationRateInsert struct {
	RateCategory    string
	OvertimeDayType *string
	Label           string
	TimeFrom        *string
	TimeTo          *string
	Percentage      string
}

// CompensationRateEdits is the only values an update writes: what the row is stays put.
type CompensationRateEdits struct {
	Label      string
	Percentage string
}

// OnCallPeriodRecord is one row of on_call_period.
type OnCallPeriodRecord struct {
	ID            int
	StartDateTime string
	EndDateTime   string
	CreatedAt     string
}

// OnCallPeriodValues is everything a create writes.
type OnCallPeriodValues struct {
	StartDateTime string
	EndDateTime   string
	CreatedAt     string
}

// OnCallPeriodEdits is the editable range of a period; CreatedAt is the row's own history.
type OnCallPeriodEdits struct {
	StartDateTime string
	EndDateTime   string
}

// HolidayRecord is one row of holiday.
type HolidayRecord struct {
	ID             int
	OnCallPeriodID int
	Date           string
	Name           string
}

// HolidayValues is everything a create writes; the id is the database's.
type HolidayValues struct {
	OnCallPeriodID int
	Date           string
	Name           string
}

// IncidentRecord is one row of incident.
type IncidentRecord struct {
	ID             int
	OnCallPeriodID int
	Name           string
	StartDateTime  string
	EndDateTime    string
	CreatedAt      string
}

// IncidentValues is everything an update may write; CreatedAt and the period stay put.
type IncidentValues struct {
	Name          string
	StartDateTime string
	EndDateTime   string
}
