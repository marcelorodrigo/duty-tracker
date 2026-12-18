package domain

import (
	"slices"
	"strings"
	"testing"
)

func TestParseICALDuration(t *testing.T) {
	cases := []struct {
		name    string
		value   string
		seconds int64
		wantErr bool
	}{
		{"hours and minutes", "PT1H30M", 5400, false},
		{"weeks", "P2W", 1209600, false},
		{"every part", "P1DT2H3M4S", 93784, false},
		{"negative", "-PT15M", -900, false},
		{"explicit plus", "+P1D", 86400, false},
		{"zero seconds", "PT0S", 0, false},
		{"trims whitespace", "  PT1H  ", 3600, false},
		{"bare period", "P", 0, true},
		{"bare time period", "PT", 0, true},
		{"empty", "", 0, true},
		{"years are not supported", "P1Y", 0, true},
		{"missing period marker", "1H", 0, true},
		{"hours outside the time part", "P1H", 0, true},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			duration, err := parseICALDuration(tc.value)
			if (err != nil) != tc.wantErr {
				t.Fatalf("error = %v, wantErr %t", err, tc.wantErr)
			}
			if duration.seconds != tc.seconds {
				t.Fatalf("seconds = %d, want %d", duration.seconds, tc.seconds)
			}
		})
	}
}

func TestParseICALTimeList(t *testing.T) {
	values, err := parseICALTimeList(icalProperty{name: "rdate", value: "20260304T090000,20260305T090000"})
	if err != nil {
		t.Fatalf("parseICALTimeList: %v", err)
	}
	got := make([]string, 0, len(values))
	for _, value := range values {
		got = append(got, FormatLocalDateTime(value.localDateTime()))
	}
	want := []string{"2026-03-04T09:00", "2026-03-05T09:00"}
	if !slices.Equal(got, want) {
		t.Fatalf("values = %v, want %v", got, want)
	}

	refused := []string{"20260304T090000,notatime", ""}
	for _, value := range refused {
		if _, err := parseICALTimeList(icalProperty{name: "rdate", value: value}); err == nil {
			t.Errorf("parseICALTimeList(%q) accepted the value", value)
		}
	}
}

// parsedICalTime is the observable shape of a parsed value, compared as a whole.
type parsedICalTime struct {
	date   string
	clock  string
	zone   string
	isDate bool
}

func parseTestValue(t *testing.T, value string, params map[string]string) parsedICalTime {
	t.Helper()

	parsed, err := parseICALTimeValue(value, params)
	if err != nil {
		t.Fatalf("parseICALTimeValue(%q): %v", value, err)
	}

	zone := ""
	if parsed.zone != nil {
		zone = parsed.zone.String()
	}

	return parsedICalTime{
		date:   FormatLocalDate(parsed.date),
		clock:  FormatLocalTime(parsed.time),
		zone:   zone,
		isDate: parsed.isDate,
	}
}

func TestParseICALTimeValue(t *testing.T) {
	cases := []struct {
		name   string
		value  string
		params map[string]string
		want   parsedICalTime
	}{
		{
			name:  "value date",
			value: "20260304",
			want:  parsedICalTime{date: "2026-03-04", clock: "00:00", isDate: true},
		},
		{
			name:  "utc date-time",
			value: "20260304T090000Z",
			want:  parsedICalTime{date: "2026-03-04", clock: "09:00", zone: "UTC"},
		},
		{
			name:  "floating date-time",
			value: "20260304T090000",
			want:  parsedICalTime{date: "2026-03-04", clock: "09:00"},
		},
		{
			name:   "tzid",
			value:  "20260304T090000",
			params: map[string]string{"tzid": "Europe/Amsterdam"},
			want:   parsedICalTime{date: "2026-03-04", clock: "09:00", zone: "Europe/Amsterdam"},
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := parseTestValue(t, tc.value, tc.params); got != tc.want {
				t.Fatalf("value = %+v, want %+v", got, tc.want)
			}
		})
	}
}

func TestParseICALTimeValueRefusesBadValues(t *testing.T) {
	cases := []struct {
		name   string
		value  string
		params map[string]string
	}{
		{
			name:   "value date-time refuses a date value",
			value:  "20260304",
			params: map[string]string{"value": "DATE-TIME"},
		},
		{
			name:   "unknown tzid",
			value:  "20260304T090000",
			params: map[string]string{"tzid": "Nowhere/Zone"},
		},
		{
			name:   "invalid value date",
			value:  "20260230",
			params: map[string]string{"value": "DATE"},
		},
		{
			name:  "impossible time",
			value: "20260304T096000",
		},
		{
			name:  "junk",
			value: "notatime",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := parseICALTimeValue(tc.value, tc.params); err == nil {
				t.Fatalf("parseICALTimeValue(%q) accepted the value", tc.value)
			}
		})
	}
}

func TestEventEnd(t *testing.T) {
	start := parseTestICalTime(t, "20260304T090000")
	cases := []struct {
		name       string
		properties []icalProperty
		want       string
		wantSecs   int64
	}{
		{
			name:       "duration",
			properties: []icalProperty{{name: "duration", value: "PT1H30M"}},
			want:       "2026-03-04 10:30:00",
			wantSecs:   5400,
		},
		{
			name:       "negative duration across midnight",
			properties: []icalProperty{{name: "duration", value: "-PT10H"}},
			want:       "2026-03-03 23:00:00",
			wantSecs:   -36000,
		},
		{
			name:       "dtend",
			properties: []icalProperty{{name: "dtend", value: "20260304T110000"}},
			want:       "2026-03-04 11:00:00",
			wantSecs:   7200,
		},
		{
			name: "no end",
			want: "2026-03-04 09:00:00",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			component := icalComponent{name: "vevent", properties: tc.properties}

			end, err := eventEnd(component, start)
			if err != nil {
				t.Fatalf("eventEnd: %v", err)
			}
			if got := FormatLocalDate(end.date) + " " + FormatLocalTimeWithSeconds(end.time); got != tc.want {
				t.Fatalf("end = %s, want %s", got, tc.want)
			}

			duration, err := eventDuration(component, start)
			if err != nil {
				t.Fatalf("eventDuration: %v", err)
			}
			if duration.seconds != tc.wantSecs {
				t.Fatalf("duration = %d seconds, want %d", duration.seconds, tc.wantSecs)
			}
		})
	}
}

func TestUnescapeICalText(t *testing.T) {
	cases := map[string]string{
		"plain":         "plain",
		`a\nb`:          "a\nb",
		`a\Nb`:          "a\nb",
		`a\,b`:          "a,b",
		`a\;b`:          "a;b",
		`a\\b`:          `a\b`,
		"trailing\\":    "trailing\\",
		`a\xb`:          `a\xb`,
		`escaped \\,`:   `escaped \,`,
		"nothing to do": "nothing to do",
	}

	for text, want := range cases {
		if got := unescapeICalText(text); got != want {
			t.Errorf("unescapeICalText(%q) = %q, want %q", text, got, want)
		}
	}

	if strings.Contains(unescapeICalText(`a\nb`), `\`) {
		t.Error("newline escape kept its backslash")
	}
}
