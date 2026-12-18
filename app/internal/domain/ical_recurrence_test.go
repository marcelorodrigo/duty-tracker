package domain

import (
	"slices"
	"strings"
	"testing"
	"time"
)

// occurrenceString renders an expanded occurrence as the stored wall-clock form.
func occurrenceString(value icalTime) string {
	return FormatLocalDate(value.date) + " " + FormatLocalTimeWithSeconds(value.time)
}

func parseTestICalTime(t *testing.T, text string) icalTime {
	t.Helper()

	value, err := parseICALTimeValue(text, map[string]string{})
	if err != nil {
		t.Fatalf("parseICALTimeValue(%q): %v", text, err)
	}

	return value
}

// expandRule reads up to limit occurrences (all of them when limit is zero).
func expandRule(t *testing.T, dtstart icalTime, rrule string, limit int) ([]string, error) {
	t.Helper()

	rule, err := parseICalRecur(rrule)
	if err != nil {
		t.Fatalf("parseICalRecur(%q): %v", rrule, err)
	}

	iterator := newRecurrenceIterator(dtstart, rule)
	starts := make([]string, 0)
	for limit <= 0 || len(starts) < limit {
		occurrence, ok, err := iterator.next()
		if err != nil {
			return starts, err
		}
		if !ok {
			break
		}
		starts = append(starts, occurrenceString(occurrence))
	}

	return starts, nil
}

func TestParseICalRecurReadsEveryPart(t *testing.T) {
	rule, err := parseICalRecur(
		" freq=daily ; interval=2 ; count=5 ; until=20260310T090000 ; byday=2mo,-1fr ;" +
			" bymonth=3,9 ; bymonthday=1,-1 ; byyearday=1,-1 ; byweekno=2 ; byhour=9 ;" +
			" byminute=30 ; bysecond=15 ; bysetpos=-1 ; wkst=su ",
	)
	if err != nil {
		t.Fatalf("parseICalRecur: %v", err)
	}

	if rule.freq != "DAILY" || rule.interval != 2 {
		t.Errorf("freq/interval = %q/%d, want DAILY/2", rule.freq, rule.interval)
	}
	if rule.count == nil || *rule.count != 5 {
		t.Errorf("count = %v, want 5", rule.count)
	}
	if rule.until == nil || FormatLocalDate(rule.until.date) != "2026-03-10" {
		t.Errorf("until = %v, want 2026-03-10", rule.until)
	}
	wantByDay := []icalByDay{
		{ordinal: 2, weekday: time.Monday},
		{ordinal: -1, weekday: time.Friday},
	}
	if !slices.Equal(rule.byDay, wantByDay) {
		t.Errorf("byDay = %v, want %v", rule.byDay, wantByDay)
	}
	for name, pair := range map[string]struct{ got, want []int }{
		"byMonth":    {rule.byMonth, []int{3, 9}},
		"byMonthDay": {rule.byMonthDay, []int{1, -1}},
		"byYearDay":  {rule.byYearDay, []int{1, -1}},
		"byWeekNo":   {rule.byWeekNo, []int{2}},
		"byHour":     {rule.byHour, []int{9}},
		"byMinute":   {rule.byMinute, []int{30}},
		"bySecond":   {rule.bySecond, []int{15}},
		"bySetPos":   {rule.bySetPos, []int{-1}},
	} {
		if !slices.Equal(pair.got, pair.want) {
			t.Errorf("%s = %v, want %v", name, pair.got, pair.want)
		}
	}
	if rule.weekStart != time.Sunday {
		t.Errorf("weekStart = %v, want Sunday", rule.weekStart)
	}
}

func TestParseICalRecurDefaults(t *testing.T) {
	rule, err := parseICalRecur("FREQ=WEEKLY")
	if err != nil {
		t.Fatalf("parseICalRecur: %v", err)
	}

	if rule.interval != 1 {
		t.Errorf("interval = %d, want 1", rule.interval)
	}
	if rule.weekStart != time.Monday {
		t.Errorf("weekStart = %v, want Monday", rule.weekStart)
	}
	if rule.count != nil || rule.until != nil {
		t.Errorf("count/until = %v/%v, want both nil", rule.count, rule.until)
	}
}

func TestParseICalRecurIgnoresUnknownAndEmptyParts(t *testing.T) {
	if _, err := parseICalRecur("FREQ=DAILY;;X-FOO=bar"); err != nil {
		t.Fatalf("parseICalRecur: %v", err)
	}
}

func TestParseICalRecurAcceptsZeroTimeParts(t *testing.T) {
	rule, err := parseICalRecur("FREQ=DAILY;BYHOUR=0;BYMINUTE=0;BYSECOND=0")
	if err != nil {
		t.Fatalf("parseICalRecur: %v", err)
	}
	if !slices.Equal(rule.byHour, []int{0}) ||
		!slices.Equal(rule.byMinute, []int{0}) ||
		!slices.Equal(rule.bySecond, []int{0}) {
		t.Fatalf("hour/minute/second = %v/%v/%v, want all zero",
			rule.byHour, rule.byMinute, rule.bySecond)
	}
}

func TestParseICalRecurRefusesMalformedRules(t *testing.T) {
	cases := []struct {
		name    string
		value   string
		message string
	}{
		{"empty", "", "invalid recurrence rule: empty"},
		{"whitespace", "   ", "invalid recurrence rule: empty"},
		{"part without separator", "FREQ", "invalid recurrence rule part"},
		{"unknown frequency", "FREQ=ALWAYS", "invalid FREQ value"},
		{"missing frequency", "COUNT=2", "missing FREQ"},
		{"negative count", "FREQ=DAILY;COUNT=-1", "invalid COUNT value"},
		{"non-numeric count", "FREQ=DAILY;COUNT=few", "invalid COUNT value"},
		{"zero interval", "FREQ=DAILY;INTERVAL=0", "invalid INTERVAL value"},
		{"zero byday ordinal", "FREQ=DAILY;BYDAY=0MO", "invalid BYDAY value"},
		{"unknown byday", "FREQ=DAILY;BYDAY=MONDAY", "invalid BYDAY value"},
		{"out of range bymonth", "FREQ=DAILY;BYMONTH=13", "invalid BYMONTH value"},
		{"non-numeric bymonth", "FREQ=DAILY;BYMONTH=jan", "invalid BYMONTH value"},
		{"zero bymonthday", "FREQ=DAILY;BYMONTHDAY=0", "invalid BYMONTHDAY value"},
		{"out of range byyearday", "FREQ=DAILY;BYYEARDAY=367", "invalid BYYEARDAY value"},
		{"out of range byweekno", "FREQ=DAILY;BYWEEKNO=54", "invalid BYWEEKNO value"},
		{"out of range byhour", "FREQ=DAILY;BYHOUR=24", "invalid BYHOUR value"},
		{"negative byminute", "FREQ=DAILY;BYMINUTE=-1", "invalid BYMINUTE value"},
		{"out of range bysecond", "FREQ=DAILY;BYSECOND=60", "invalid BYSECOND value"},
		{"zero bysetpos", "FREQ=DAILY;BYSETPOS=0", "invalid BYSETPOS value"},
		{"unknown wkst", "FREQ=DAILY;WKST=XX", "invalid WKST value"},
		{"bad until", "FREQ=DAILY;UNTIL=notatime", "invalid date or date-time"},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := parseICalRecur(tc.value)
			if err == nil {
				t.Fatalf("parseICalRecur(%q) accepted the rule", tc.value)
			}
			if !strings.Contains(err.Error(), tc.message) {
				t.Fatalf("error = %q, want it to contain %q", err, tc.message)
			}
		})
	}
}

func TestRecurrenceExpansion(t *testing.T) {
	cases := []struct {
		name    string
		dtstart string
		rule    string
		want    []string
	}{
		{
			name:    "daily",
			dtstart: "20260304T090000",
			rule:    "FREQ=DAILY",
			want:    []string{"2026-03-04 09:00:00", "2026-03-05 09:00:00", "2026-03-06 09:00:00"},
		},
		{
			name:    "daily interval",
			dtstart: "20260304T090000",
			rule:    "FREQ=DAILY;INTERVAL=2",
			want:    []string{"2026-03-04 09:00:00", "2026-03-06 09:00:00", "2026-03-08 09:00:00"},
		},
		{
			name:    "daily byday filter",
			dtstart: "20260304T090000",
			rule:    "FREQ=DAILY;BYDAY=MO,FR",
			want:    []string{"2026-03-06 09:00:00", "2026-03-09 09:00:00", "2026-03-13 09:00:00"},
		},
		{
			name:    "weekly keeps the dtstart weekday",
			dtstart: "20260304T090000",
			rule:    "FREQ=WEEKLY",
			want:    []string{"2026-03-04 09:00:00", "2026-03-11 09:00:00", "2026-03-18 09:00:00"},
		},
		{
			name:    "weekly multiple byday",
			dtstart: "20260304T090000",
			rule:    "FREQ=WEEKLY;BYDAY=MO,WE,FR",
			want: []string{
				"2026-03-04 09:00:00", "2026-03-06 09:00:00", "2026-03-09 09:00:00",
				"2026-03-11 09:00:00", "2026-03-13 09:00:00",
			},
		},
		{
			name:    "weekly interval",
			dtstart: "20260304T090000",
			rule:    "FREQ=WEEKLY;INTERVAL=2",
			want:    []string{"2026-03-04 09:00:00", "2026-03-18 09:00:00", "2026-04-01 09:00:00"},
		},
		{
			name:    "weekly drops the days before dtstart",
			dtstart: "20260304T090000",
			rule:    "FREQ=WEEKLY;BYDAY=MO",
			want:    []string{"2026-03-09 09:00:00", "2026-03-16 09:00:00"},
		},
		{
			name:    "weekly wkst moves the week start",
			dtstart: "20260304T090000",
			rule:    "FREQ=WEEKLY;BYDAY=SU;WKST=SU",
			want:    []string{"2026-03-08 09:00:00", "2026-03-15 09:00:00"},
		},
		{
			name:    "monthly skips months without the day",
			dtstart: "20260131T090000",
			rule:    "FREQ=MONTHLY",
			want:    []string{"2026-01-31 09:00:00", "2026-03-31 09:00:00", "2026-05-31 09:00:00"},
		},
		{
			name:    "monthly negative month day",
			dtstart: "20260115T090000",
			rule:    "FREQ=MONTHLY;BYMONTHDAY=1,-1",
			want: []string{
				"2026-01-31 09:00:00", "2026-02-01 09:00:00", "2026-02-28 09:00:00",
				"2026-03-01 09:00:00",
			},
		},
		{
			name:    "monthly ordinal weekday",
			dtstart: "20260115T090000",
			rule:    "FREQ=MONTHLY;BYDAY=2TU",
			want:    []string{"2026-02-10 09:00:00", "2026-03-10 09:00:00"},
		},
		{
			name:    "monthly last weekday of the month",
			dtstart: "20260115T090000",
			rule:    "FREQ=MONTHLY;BYDAY=-1FR",
			want:    []string{"2026-01-30 09:00:00", "2026-02-27 09:00:00", "2026-03-27 09:00:00"},
		},
		{
			name:    "monthly bymonth filter",
			dtstart: "20260115T090000",
			rule:    "FREQ=MONTHLY;BYMONTH=3,9",
			want:    []string{"2026-03-15 09:00:00", "2026-09-15 09:00:00"},
		},
		{
			name:    "monthly month day and weekday must both match",
			dtstart: "20260101T090000",
			rule:    "FREQ=MONTHLY;BYMONTHDAY=13,14,15;BYDAY=FR",
			want:    []string{"2026-02-13 09:00:00", "2026-03-13 09:00:00"},
		},
		{
			name:    "yearly skips non-leap years",
			dtstart: "20240229T090000",
			rule:    "FREQ=YEARLY",
			want:    []string{"2024-02-29 09:00:00", "2028-02-29 09:00:00"},
		},
		{
			name:    "yearly byyearday positive and negative",
			dtstart: "20240101T090000",
			rule:    "FREQ=YEARLY;BYYEARDAY=60,-1",
			want: []string{
				"2024-02-29 09:00:00", "2024-12-31 09:00:00", "2025-03-01 09:00:00",
				"2025-12-31 09:00:00",
			},
		},
		{
			name:    "yearly bymonth and ordinal weekday",
			dtstart: "20260101T090000",
			rule:    "FREQ=YEARLY;BYMONTH=6;BYDAY=1MO",
			want:    []string{"2026-06-01 09:00:00", "2027-06-07 09:00:00"},
		},
		{
			name:    "yearly month day fills every month",
			dtstart: "20260501T090000",
			rule:    "FREQ=YEARLY;BYMONTHDAY=1",
			want:    []string{"2026-05-01 09:00:00", "2026-06-01 09:00:00", "2026-07-01 09:00:00"},
		},
		{
			name:    "bysetpos last",
			dtstart: "20260101T090000",
			rule:    "FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1",
			want:    []string{"2026-01-30 09:00:00", "2026-02-27 09:00:00"},
		},
		{
			name:    "bysetpos first",
			dtstart: "20260101T090000",
			rule:    "FREQ=MONTHLY;BYDAY=MO;BYSETPOS=1",
			want:    []string{"2026-01-05 09:00:00", "2026-02-02 09:00:00", "2026-03-02 09:00:00"},
		},
		{
			name:    "daily filters to the last day of the month",
			dtstart: "20260101T090000",
			rule:    "FREQ=DAILY;BYMONTHDAY=-1",
			want:    []string{"2026-01-31 09:00:00", "2026-02-28 09:00:00"},
		},
		{
			name:    "daily filters to the last day of the year",
			dtstart: "20260101T090000",
			rule:    "FREQ=DAILY;BYYEARDAY=-1",
			want:    []string{"2026-12-31 09:00:00", "2027-12-31 09:00:00"},
		},
		{
			name:    "byhour byminute and bysecond expand one day",
			dtstart: "20260304T090000",
			rule:    "FREQ=DAILY;BYHOUR=9,17;BYMINUTE=0,30;BYSECOND=15",
			want: []string{
				"2026-03-04 09:00:15", "2026-03-04 09:30:15", "2026-03-04 17:00:15",
				"2026-03-04 17:30:15", "2026-03-05 09:00:15",
			},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := expandRule(t, parseTestICalTime(t, tc.dtstart), tc.rule, len(tc.want))
			if err != nil {
				t.Fatalf("expand %q: %v", tc.rule, err)
			}
			if !slices.Equal(got, tc.want) {
				t.Fatalf("occurrences = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestRecurrenceStopsAtCountAndUntil(t *testing.T) {
	cases := []struct {
		name string
		rule string
		want []string
	}{
		{
			name: "count",
			rule: "FREQ=DAILY;COUNT=2",
			want: []string{"2026-03-04 09:00:00", "2026-03-05 09:00:00"},
		},
		{
			name: "until includes its own instant",
			rule: "FREQ=DAILY;UNTIL=20260306T090000",
			want: []string{"2026-03-04 09:00:00", "2026-03-05 09:00:00", "2026-03-06 09:00:00"},
		},
		{
			name: "until excludes a later time on the same day",
			rule: "FREQ=DAILY;UNTIL=20260305T085959",
			want: []string{"2026-03-04 09:00:00"},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := expandRule(t, parseTestICalTime(t, "20260304T090000"), tc.rule, len(tc.want)+3)
			if err != nil {
				t.Fatalf("expand %q: %v", tc.rule, err)
			}
			if !slices.Equal(got, tc.want) {
				t.Fatalf("occurrences = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestRecurrenceComparesZonedUntilAsInstants(t *testing.T) {
	dtstart, err := parseICALTimeValue("20260304T090000", map[string]string{"tzid": "Europe/Amsterdam"})
	if err != nil {
		t.Fatalf("parse dtstart: %v", err)
	}

	// 09:00 Amsterdam is 08:00Z before the DST switch, so UNTIL=08:00Z covers that day.
	got, err := expandRule(t, dtstart, "FREQ=DAILY;UNTIL=20260305T080000Z", 10)
	if err != nil {
		t.Fatalf("expand: %v", err)
	}
	want := []string{"2026-03-04 09:00:00", "2026-03-05 09:00:00"}
	if !slices.Equal(got, want) {
		t.Fatalf("occurrences = %v, want %v", got, want)
	}
}

func TestRecurrenceRefusesRulesItCannotExpand(t *testing.T) {
	cases := []struct {
		name    string
		rule    string
		message string
	}{
		{
			name:    "impossible rule",
			rule:    "FREQ=MONTHLY;BYMONTH=2;BYMONTHDAY=30",
			message: "max tries have occurred",
		},
		{
			name:    "unsupported frequency",
			rule:    "FREQ=HOURLY",
			message: "unsupported recurrence frequency HOURLY",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := expandRule(t, parseTestICalTime(t, "20260101T090000"), tc.rule, 10)
			if err == nil {
				t.Fatalf("expand %q accepted the rule", tc.rule)
			}
			if !strings.Contains(err.Error(), tc.message) {
				t.Fatalf("error = %q, want it to contain %q", err, tc.message)
			}
		})
	}
}

func expansionComponent(properties ...icalProperty) *icalComponent {
	return &icalComponent{name: "vevent", properties: properties}
}

func eventStarts(t *testing.T, component *icalComponent, dtstart icalTime) []string {
	t.Helper()

	expansion, err := newEventExpansion(component, dtstart)
	if err != nil {
		t.Fatalf("newEventExpansion: %v", err)
	}

	var starts []string
	for {
		occurrence, ok, err := expansion.next()
		if err != nil {
			t.Fatalf("expansion.next: %v", err)
		}
		if !ok {
			break
		}
		starts = append(starts, occurrenceString(occurrence))
	}

	return starts
}

func TestEventExpansionYieldsSingleEventOnce(t *testing.T) {
	got := eventStarts(t, expansionComponent(), parseTestICalTime(t, "20260304T090000"))
	want := []string{"2026-03-04 09:00:00"}
	if !slices.Equal(got, want) {
		t.Fatalf("occurrences = %v, want %v", got, want)
	}
}

func TestEventExpansionMergesRulesAndRdates(t *testing.T) {
	component := expansionComponent(
		icalProperty{name: "rrule", value: "FREQ=DAILY;COUNT=2"},
		icalProperty{name: "rdate", value: "20260303T090000,20260310T090000"},
	)

	got := eventStarts(t, component, parseTestICalTime(t, "20260304T090000"))
	want := []string{
		"2026-03-03 09:00:00", "2026-03-04 09:00:00", "2026-03-05 09:00:00",
		"2026-03-10 09:00:00",
	}
	if !slices.Equal(got, want) {
		t.Fatalf("occurrences = %v, want %v", got, want)
	}
}

func TestEventExpansionSkipsExdates(t *testing.T) {
	component := expansionComponent(
		icalProperty{name: "rrule", value: "FREQ=DAILY;COUNT=3"},
		icalProperty{name: "exdate", value: "20260305T090000"},
	)

	got := eventStarts(t, component, parseTestICalTime(t, "20260304T090000"))
	want := []string{"2026-03-04 09:00:00", "2026-03-06 09:00:00"}
	if !slices.Equal(got, want) {
		t.Fatalf("occurrences = %v, want %v", got, want)
	}
}

func TestEventExpansionIgnoresAllDayRdates(t *testing.T) {
	component := expansionComponent(icalProperty{
		name:   "rdate",
		params: map[string]string{"value": "DATE"},
		value:  "20260310",
	})

	if got := eventStarts(t, component, parseTestICalTime(t, "20260304T090000")); len(got) != 0 {
		t.Fatalf("occurrences = %v, want none", got)
	}
}

func TestEventExpansionEmitsASharedRdateOnce(t *testing.T) {
	component := expansionComponent(
		icalProperty{name: "rrule", value: "FREQ=DAILY;COUNT=2"},
		icalProperty{name: "rdate", value: "20260304T090000"},
	)

	got := eventStarts(t, component, parseTestICalTime(t, "20260304T090000"))
	want := []string{"2026-03-04 09:00:00", "2026-03-05 09:00:00"}
	if !slices.Equal(got, want) {
		t.Fatalf("occurrences = %v, want %v", got, want)
	}
}

func TestEventExpansionRefusesBadProperties(t *testing.T) {
	cases := []struct {
		name       string
		properties []icalProperty
		message    string
	}{
		{
			name:       "bad rrule",
			properties: []icalProperty{{name: "rrule", value: "FREQ=NEVER"}},
			message:    "invalid FREQ value",
		},
		{
			name:       "bad rdate",
			properties: []icalProperty{{name: "rdate", value: "notatime"}},
			message:    "invalid date",
		},
		{
			name: "bad exdate",
			properties: []icalProperty{
				{name: "rrule", value: "FREQ=DAILY"},
				{name: "exdate", value: "notatime"},
			},
			message: "invalid date",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := newEventExpansion(expansionComponent(tc.properties...), parseTestICalTime(t, "20260304T090000"))
			if err == nil {
				t.Fatal("newEventExpansion accepted the properties")
			}
			if !strings.Contains(err.Error(), tc.message) {
				t.Fatalf("error = %q, want it to contain %q", err, tc.message)
			}
		})
	}
}

func TestApplyBySetPos(t *testing.T) {
	candidates := make([]icalTime, 0, 5)
	for day := 1; day <= 5; day++ {
		candidates = append(candidates, icalTime{date: LocalDate{Year: 2026, Month: 3, Day: day}})
	}

	cases := []struct {
		name      string
		positions []int
		want      []int
	}{
		{"first and last", []int{1, -1}, []int{1, 5}},
		{"out of range positions are ignored", []int{0, 9, -9}, nil},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			selected := applyBySetPos(candidates, tc.positions)
			days := make([]int, 0, len(selected))
			for _, candidate := range selected {
				days = append(days, candidate.date.Day)
			}
			if !slices.Equal(days, tc.want) {
				t.Fatalf("selected days = %v, want %v", days, tc.want)
			}
		})
	}
}

func TestUniqueDatesSortsAndDeduplicates(t *testing.T) {
	dates := []LocalDate{
		{Year: 2026, Month: 3, Day: 3},
		{Year: 2026, Month: 3, Day: 1},
		{Year: 2026, Month: 3, Day: 3},
		{Year: 2026, Month: 3, Day: 2},
	}
	want := []LocalDate{
		{Year: 2026, Month: 3, Day: 1},
		{Year: 2026, Month: 3, Day: 2},
		{Year: 2026, Month: 3, Day: 3},
	}
	if got := uniqueDates(dates); !slices.Equal(got, want) {
		t.Fatalf("uniqueDates = %v, want %v", got, want)
	}
}

func TestNewDateIfValidRejectsImpossibleDays(t *testing.T) {
	cases := []struct {
		name             string
		year, month, day int
		want             bool
	}{
		{"leap day", 2024, 2, 29, true},
		{"missing leap day", 2026, 2, 29, false},
		{"day zero", 2026, 3, 0, false},
		{"month thirteen", 2026, 13, 1, false},
		{"year zero", 0, 1, 1, false},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			date, ok := newDateIfValid(tc.year, tc.month, tc.day)
			if ok != tc.want {
				t.Fatalf("valid = %t, want %t", ok, tc.want)
			}
			if ok && FormatLocalDate(date) != FormatLocalDate(LocalDate{Year: tc.year, Month: tc.month, Day: tc.day}) {
				t.Fatalf("date = %v, want %04d-%02d-%02d", date, tc.year, tc.month, tc.day)
			}
		})
	}
}

func TestExpandByDayInMonthCountsOrdinals(t *testing.T) {
	cases := []struct {
		name  string
		byDay icalByDay
		want  []string
	}{
		{
			name:  "every monday",
			byDay: icalByDay{weekday: time.Monday},
			want:  []string{"2026-02-02", "2026-02-09", "2026-02-16", "2026-02-23"},
		},
		{
			name:  "first monday",
			byDay: icalByDay{ordinal: 1, weekday: time.Monday},
			want:  []string{"2026-02-02"},
		},
		{
			name:  "last monday",
			byDay: icalByDay{ordinal: -1, weekday: time.Monday},
			want:  []string{"2026-02-23"},
		},
		{
			name:  "fifth monday does not exist",
			byDay: icalByDay{ordinal: 5, weekday: time.Monday},
			want:  nil,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			dates := expandByDayInMonth(2026, 2, tc.byDay)
			got := make([]string, 0, len(dates))
			for _, date := range dates {
				got = append(got, FormatLocalDate(date))
			}
			if !slices.Equal(got, tc.want) {
				t.Fatalf("dates = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestParseIntList(t *testing.T) {
	cases := []struct {
		name          string
		text          string
		minimum       int
		maximum       int
		allowNegative bool
		want          []int
		wantErr       bool
	}{
		{"plain list", "1,2,3", 1, 3, false, []int{1, 2, 3}, false},
		{"negative values", "-1,-3", 1, 3, true, []int{-1, -3}, false},
		{"zero time part", "0", 0, 59, false, []int{0}, false},
		{"zero with a minimum of one", "0", 1, 3, false, nil, true},
		{"negative when not allowed", "-1", 1, 3, false, nil, true},
		{"above the maximum", "4", 1, 3, false, nil, true},
		{"not a number", "a", 1, 3, false, nil, true},
		{"empty", "", 1, 3, false, nil, true},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := parseIntList(tc.text, tc.minimum, tc.maximum, tc.allowNegative)
			if (err != nil) != tc.wantErr {
				t.Fatalf("error = %v, wantErr %t", err, tc.wantErr)
			}
			if !slices.Equal(got, tc.want) {
				t.Fatalf("values = %v, want %v", got, tc.want)
			}
		})
	}
}

func TestParseByDayList(t *testing.T) {
	got, err := parseByDayList("2MO, -1FR, WE")
	if err != nil {
		t.Fatalf("parseByDayList: %v", err)
	}
	want := []icalByDay{
		{ordinal: 2, weekday: time.Monday},
		{ordinal: -1, weekday: time.Friday},
		{weekday: time.Wednesday},
	}
	if !slices.Equal(got, want) {
		t.Fatalf("values = %v, want %v", got, want)
	}

	for _, text := range []string{"", "0MO", "MONDAY"} {
		if _, err := parseByDayList(text); err == nil {
			t.Errorf("parseByDayList(%q) accepted the value", text)
		}
	}
}

func TestICalWeekdays(t *testing.T) {
	dates := []string{
		"2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05",
		"2026-03-06", "2026-03-07", "2026-03-08",
	}
	want := []time.Weekday{
		time.Monday, time.Tuesday, time.Wednesday, time.Thursday,
		time.Friday, time.Saturday, time.Sunday,
	}
	for index, text := range dates {
		date, err := ParseLocalDate(text)
		if err != nil {
			t.Fatalf("ParseLocalDate(%q): %v", text, err)
		}
		if got := icalWeekdayOf(date); got != want[index] {
			t.Errorf("icalWeekdayOf(%s) = %v, want %v", text, got, want[index])
		}
		if got := icalWeekdayIndex(date); got != index {
			t.Errorf("icalWeekdayIndex(%s) = %d, want %d", text, got, index)
		}
	}

	if got := icalWeekdayIndexOf(time.Sunday); got != 6 {
		t.Errorf("icalWeekdayIndexOf(Sunday) = %d, want 6", got)
	}
	if got := icalWeekdayIndexDay(time.Monday); got != 0 {
		t.Errorf("icalWeekdayIndexDay(Monday) = %d, want 0", got)
	}
}

func TestDaysInYear(t *testing.T) {
	if got := daysInYear(2024); got != 366 {
		t.Errorf("daysInYear(2024) = %d, want 366", got)
	}
	if got := daysInYear(2025); got != 365 {
		t.Errorf("daysInYear(2025) = %d, want 365", got)
	}
}
