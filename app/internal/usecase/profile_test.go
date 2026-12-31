package usecase

import (
	"errors"
	"reflect"
	"testing"

	"github.com/marcelorodrigo/duty-tracker/app/internal/contract"
	"github.com/marcelorodrigo/duty-tracker/app/internal/domain"
)

type fakeProfileUpdater struct {
	row   ProfileRow
	found bool
}

func (r *fakeProfileUpdater) Find() (*ProfileRow, error) {
	if !r.found {
		return nil, nil
	}
	row := r.row
	return &row, nil
}

func (r *fakeProfileUpdater) Update(id int, values ProfileColumns) (bool, error) {
	if !r.found || r.row.ID != id {
		return false, nil
	}
	r.row.WorkingDays = values.WorkingDays
	r.row.WorkStartTime = values.WorkStartTime
	r.row.WorkEndTime = values.WorkEndTime
	r.row.HourlyRate = values.HourlyRate
	r.row.StandbyWeekdaySaturdayPct = values.StandbyWeekdaySaturdayPct
	r.row.StandbySundayHolidayPct = values.StandbySundayHolidayPct
	r.row.CalendarFeedURL = values.CalendarFeedURL
	return true, nil
}

type immediateProfileTransactions struct{}

func (immediateProfileTransactions) Transaction(work func() error) error { return work() }

type countingProfileTransactions struct {
	calls int
}

func (t *countingProfileTransactions) Transaction(work func() error) error {
	t.calls++

	return work()
}

func storedProfile() fakeProfileUpdater {
	return fakeProfileUpdater{
		found: true,
		row: ProfileRow{
			ID:                        1,
			WorkingDays:               "FRIDAY,MONDAY",
			WorkStartTime:             "08:30:00",
			WorkEndTime:               "16:45:00",
			HourlyRate:                "32.00",
			StandbyWeekdaySaturdayPct: "0.06700",
			StandbySundayHolidayPct:   "0.08400",
		},
	}
}

func TestUpdateProfile(t *testing.T) {
	t.Run("saves a feed URL alone and keeps the stored schedule and rates", func(t *testing.T) {
		repo := storedProfile()
		transactions := &countingProfileTransactions{}
		feedURL := "https://app.incident.io/feed/rotation.ics"

		got, err := UpdateProfile(&repo, transactions)(domain.ProfileInput{CalendarFeedURL: &feedURL})
		if err != nil {
			t.Fatalf("UpdateProfile: %v", err)
		}
		if transactions.calls != 1 {
			t.Errorf("transaction calls = %d, want 1", transactions.calls)
		}
		want := contract.EngineerProfileResponse{
			ID:                                    1,
			WorkingDays:                           []contract.DayOfWeek{"MONDAY", "FRIDAY"},
			WorkStartTime:                         "08:30:00",
			WorkEndTime:                           "16:45:00",
			HourlyRate:                            "32.00",
			StandbyWeekdaySaturdayPercentage:      "0.06700",
			StandbyWeekdaySundayHolidayPercentage: "0.08400",
			CalendarFeedURL:                       &feedURL,
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("got = %+v, want %+v", got, want)
		}
	})

	t.Run("updates working days and window when given and keeps omitted rates", func(t *testing.T) {
		repo := storedProfile()

		got, err := UpdateProfile(&repo, immediateProfileTransactions{})(domain.ProfileInput{
			WorkingDays:   []domain.DayOfWeek{domain.Sunday, domain.Monday},
			WorkStartTime: strPtr("07:00:00"),
			WorkEndTime:   strPtr("19:00:00"),
		})
		if err != nil {
			t.Fatalf("UpdateProfile: %v", err)
		}
		want := contract.EngineerProfileResponse{
			ID:                                    1,
			WorkingDays:                           []contract.DayOfWeek{"MONDAY", "SUNDAY"},
			WorkStartTime:                         "07:00:00",
			WorkEndTime:                           "19:00:00",
			HourlyRate:                            "32.00",
			StandbyWeekdaySaturdayPercentage:      "0.06700",
			StandbyWeekdaySundayHolidayPercentage: "0.08400",
			CalendarFeedURL:                       nil,
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("got = %+v, want %+v", got, want)
		}
	})

	t.Run("refuses an empty working-day set with the domain error", func(t *testing.T) {
		repo := storedProfile()

		_, err := UpdateProfile(&repo, immediateProfileTransactions{})(domain.ProfileInput{
			WorkingDays: []domain.DayOfWeek{},
		})
		var appErr *domain.AppError
		if !errors.As(err, &appErr) || appErr.Code != "INVALID_PROFILE" ||
			len(appErr.Details) != 1 || appErr.Details[0].Field != "workingDays" {
			t.Fatalf("err = %v, want INVALID_PROFILE on workingDays", err)
		}
	})

	t.Run("reports PROFILE_MISSING when there is no row to update", func(t *testing.T) {
		repo := fakeProfileUpdater{}

		_, err := UpdateProfile(&repo, immediateProfileTransactions{})(domain.ProfileInput{
			CalendarFeedURL: strPtr("https://app.incident.io/feed.ics"),
		})
		var appErr *domain.AppError
		if !errors.As(err, &appErr) || appErr.Code != "PROFILE_MISSING" {
			t.Fatalf("err = %v, want PROFILE_MISSING", err)
		}
	})
}
