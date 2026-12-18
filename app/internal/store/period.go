package store

import "github.com/marcelorodrigo/duty-tracker/app/internal/usecase"

// OnCallPeriodRepository is the period lookup the holiday operations need. Later vertical slices
// extend it with the period CRUD methods.
type OnCallPeriodRepository interface {
	FindById(id int) (*usecase.PeriodRow, error)
}

func newOnCallPeriodRepository(database Database) OnCallPeriodRepository {
	return &onCallPeriodRepository{database: database}
}

type onCallPeriodRepository struct {
	database Database
}

func (r *onCallPeriodRepository) FindById(id int) (*usecase.PeriodRow, error) {
	row, ok, err := r.database.Get(
		"SELECT "+periodColumns+" FROM on_call_period WHERE id = ?", id,
	)
	if err != nil || !ok {
		return nil, err
	}

	period, err := periodFromRow(row)
	if err != nil {
		return nil, err
	}

	return &usecase.PeriodRow{
		ID:            period.ID,
		StartDateTime: period.StartDateTime,
		EndDateTime:   period.EndDateTime,
		CreatedAt:     period.CreatedAt,
	}, nil
}
