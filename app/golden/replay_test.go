package golden

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"testing"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
	"github.com/marcelorodrigo/duty-tracker/app/internal/domain"
	"github.com/marcelorodrigo/duty-tracker/app/internal/ipc"
	"github.com/marcelorodrigo/duty-tracker/app/internal/store"
	"github.com/shopspring/decimal"
)

const goldenDir = "../../fixtures/golden"

// FixtureClock is the instant every golden fixture is replayed with.
const fixtureClock = "2026-01-05T13:00:00Z"

type givenProfile struct {
	WorkingDays                           []string     `json:"workingDays"`
	WorkStartTime                         *string      `json:"workStartTime"`
	WorkEndTime                           *string      `json:"workEndTime"`
	HourlyRate                            *json.Number `json:"hourlyRate"`
	StandbyWeekdaySaturdayPercentage      *json.Number `json:"standbyWeekdaySaturdayPercentage"`
	StandbyWeekdaySundayHolidayPercentage *json.Number `json:"standbyWeekdaySundayHolidayPercentage"`
	CalendarFeedURL                       *string      `json:"calendarFeedUrl"`
}

type goldenFixture struct {
	Description string `json:"description"`
	Given       struct {
		Profile       *givenProfile     `json:"profile"`
		OnCallPeriods []json.RawMessage `json:"onCallPeriods"`
	} `json:"given"`
	Request struct {
		Method string          `json:"method"`
		Path   string          `json:"path"`
		Body   json.RawMessage `json:"body"`
	} `json:"request"`
	Expected struct {
		Status int             `json:"status"`
		Body   json.RawMessage `json:"body"`
	} `json:"expected"`
}

// fixtureNames lists the fixture names in the directory that start with prefix, so a suite can
// prove it replays all of them.
func fixtureNames(t *testing.T, prefix string) []string {
	t.Helper()

	entries, err := os.ReadDir(goldenDir)
	if err != nil {
		t.Fatalf("read golden directory: %v", err)
	}

	var names []string
	for _, entry := range entries {
		name := entry.Name()
		if entry.IsDir() || !strings.HasPrefix(name, prefix) || !strings.HasSuffix(name, ".json") {
			continue
		}
		names = append(names, strings.TrimSuffix(name, ".json"))
	}
	sort.Strings(names)

	return names
}

func readFixture(t *testing.T, name string) goldenFixture {
	t.Helper()

	contents, err := os.ReadFile(filepath.Join(goldenDir, name+".json"))
	if err != nil {
		t.Fatalf("read fixture %s: %v", name, err)
	}

	var fixture goldenFixture
	decoder := json.NewDecoder(strings.NewReader(string(contents)))
	decoder.UseNumber()
	if err := decoder.Decode(&fixture); err != nil {
		t.Fatalf("decode fixture %s: %v", name, err)
	}

	return fixture
}

// harness holds the real store and the services the golden fixtures currently replay through.
type harness struct {
	store   *store.Store
	profile *ipc.ProfileService
}

func newHarness(t *testing.T) *harness {
	t.Helper()

	dir := filepath.Join(t.TempDir(), "Duty Tracker")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		t.Fatalf("create store directory: %v", err)
	}
	opened, err := store.OpenStore(store.OpenStoreOptions{
		File: filepath.Join(dir, "duty-tracker.db"),
	})
	if err != nil {
		t.Fatalf("open store: %v", err)
	}
	t.Cleanup(func() {
		if err := opened.Close(); err != nil {
			t.Errorf("close store: %v", err)
		}
	})

	clock, err := domain.FixedClockFromString(fixtureClock)
	if err != nil {
		t.Fatalf("fixed clock: %v", err)
	}

	return &harness{
		store:   opened,
		profile: ipc.NewProfileService(opened.Profile, clock),
	}
}

// replayFixture seeds a fresh store with the fixture's profile through profile:create and replays
// the fixture's request through the real service. Later vertical slices extend seed/request as
// their operations land.
func replayFixture(t *testing.T, fixture goldenFixture) (any, error) {
	t.Helper()
	h := newHarness(t)

	existing, err := h.store.Profile.Find()
	if err != nil {
		t.Fatalf("find profile: %v", err)
	}
	if existing != nil {
		if _, err := h.store.Profile.DeleteById(existing.ID); err != nil {
			t.Fatalf("delete seeded profile: %v", err)
		}
	}
	if fixture.Given.Profile != nil {
		if _, err := h.profile.Create(profilePayload(*fixture.Given.Profile)); err != nil {
			t.Fatalf("seed profile: %v", err)
		}
	}
	if len(fixture.Given.OnCallPeriods) > 0 {
		t.Fatalf("fixture has on-call periods, which this replay harness does not seed yet")
	}

	return h.request(t, fixture)
}

func (h *harness) request(t *testing.T, fixture goldenFixture) (any, error) {
	t.Helper()

	if fixture.Request.Path != "/api/v1/profile" {
		t.Fatalf("fixture asks for %s %s, which this replay does not route",
			fixture.Request.Method, fixture.Request.Path)
	}

	switch fixture.Request.Method {
	case "GET":
		return h.profile.Get()
	case "POST":
		var input givenProfile
		if len(fixture.Request.Body) > 0 {
			if err := unmarshalUseNumber(fixture.Request.Body, &input); err != nil {
				t.Fatalf("decode profile request: %v", err)
			}
		}
		return h.profile.Create(profilePayload(input))
	case "PUT":
		var input givenProfile
		if len(fixture.Request.Body) > 0 {
			if err := unmarshalUseNumber(fixture.Request.Body, &input); err != nil {
				t.Fatalf("decode profile request: %v", err)
			}
		}
		return h.profile.Update(profilePayload(input))
	case "DELETE":
		return nil, h.profile.Delete()
	default:
		t.Fatalf("fixture asks for unsupported method %s", fixture.Request.Method)

		return nil, nil
	}
}

func unmarshalUseNumber(raw []byte, target any) error {
	decoder := json.NewDecoder(strings.NewReader(string(raw)))
	decoder.UseNumber()

	return decoder.Decode(target)
}

// profilePayload converts the fixture's HTTP-level profile body into the strings the boundary
// accepts: times lose their optional seconds, and each number becomes the exact decimal it is —
// never rounded here, so validation and the column's scale decide.
func profilePayload(profile givenProfile) contract.EngineerProfileInput {
	input := contract.EngineerProfileInput{
		WorkingDays:     append([]contract.DayOfWeek(nil), profile.WorkingDays...),
		WorkStartTime:   withSeconds(profile.WorkStartTime),
		WorkEndTime:     withSeconds(profile.WorkEndTime),
		HourlyRate:      exactDecimal(profile.HourlyRate),
		CalendarFeedURL: profile.CalendarFeedURL,
	}
	input.StandbyWeekdaySaturdayPercentage = exactDecimal(profile.StandbyWeekdaySaturdayPercentage)
	input.StandbyWeekdaySundayHolidayPercentage = exactDecimal(profile.StandbyWeekdaySundayHolidayPercentage)

	return input
}

func exactDecimal(value *json.Number) *string {
	if value == nil {
		return nil
	}
	text := value.String()
	if !strings.Contains(text, ".") {
		text += ".0"
	}

	return &text
}

func withSeconds(value *string) *string {
	if value == nil {
		return nil
	}
	text := *value
	if len(text) == 5 {
		text += ":00"
	}

	return &text
}

// expectedProfile normalizes the fixture's expected body to the text the operation answers: each
// decimal at its column's scale (the fixture records a create/update request's own scale for those
// fields).
func expectedProfile(t *testing.T, raw json.RawMessage) contract.EngineerProfileResponse {
	t.Helper()

	var body map[string]any
	if err := unmarshalUseNumber(raw, &body); err != nil {
		t.Fatalf("decode expected profile: %v", err)
	}

	idNumber, ok := body["id"].(json.Number)
	if !ok {
		t.Fatalf("expected profile id missing: %v", body)
	}
	id, err := strconv.Atoi(idNumber.String())
	if err != nil {
		t.Fatalf("expected profile id %q: %v", idNumber, err)
	}

	workingDays, err := stringSlice(body["workingDays"])
	if err != nil {
		t.Fatalf("expected workingDays: %v", err)
	}

	var feed *string
	if rawFeed, ok := body["calendarFeedUrl"]; ok && rawFeed != nil {
		text, ok := rawFeed.(string)
		if !ok {
			t.Fatalf("calendarFeedUrl = %v, want string or null", rawFeed)
		}
		feed = &text
	}

	return contract.EngineerProfileResponse{
		ID:                                    id,
		WorkingDays:                           workingDays,
		WorkStartTime:                         bodyString(t, body, "workStartTime"),
		WorkEndTime:                           bodyString(t, body, "workEndTime"),
		HourlyRate:                            bodyScaled(t, body, "hourlyRate", 2),
		StandbyWeekdaySaturdayPercentage:      bodyScaled(t, body, "standbyWeekdaySaturdayPercentage", 5),
		StandbyWeekdaySundayHolidayPercentage: bodyScaled(t, body, "standbyWeekdaySundayHolidayPercentage", 5),
		CalendarFeedURL:                       feed,
	}
}

func bodyString(t *testing.T, body map[string]any, key string) string {
	t.Helper()

	value, ok := body[key].(string)
	if !ok {
		t.Fatalf("%s = %v, want string", key, body[key])
	}

	return value
}

func bodyScaled(t *testing.T, body map[string]any, key string, scale int32) string {
	t.Helper()

	number, ok := body[key].(json.Number)
	if !ok {
		t.Fatalf("%s = %v, want number", key, body[key])
	}
	value, err := decimal.NewFromString(number.String())
	if err != nil {
		t.Fatalf("%s = %q: %v", key, number, err)
	}

	return value.StringFixed(scale)
}

func stringSlice(value any) ([]contract.DayOfWeek, error) {
	raw, ok := value.([]any)
	if !ok {
		return nil, errors.New("not an array")
	}
	result := make([]contract.DayOfWeek, 0, len(raw))
	for _, item := range raw {
		text, ok := item.(string)
		if !ok {
			return nil, errors.New("day is not a string")
		}
		result = append(result, text)
	}

	return result, nil
}
