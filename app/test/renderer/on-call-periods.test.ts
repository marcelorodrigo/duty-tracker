import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { OnCallPeriod } from '../../src/contract/on-call-period'
import { useOnCallPeriod } from '~/composables/useOnCallPeriod'
import { useOnCallPeriodDelete } from '~/composables/useOnCallPeriodDelete'
import { useOnCallPeriodForm } from '~/composables/useOnCallPeriodForm'
import { useOnCallPeriods } from '~/composables/useOnCallPeriods'
import { appRoutes } from '~/router'
import { dateOf, dateTimeOf } from '~/utils/dates'
import { withComposable } from './support/composable'
import { HISTORY_PAGE, NOW, PERIOD } from './support/data'
import { failure, installMockBridge, recording, success } from './support/mock-bridge'

enableAutoUnmount(afterEach)

afterEach(() => {
  vi.unstubAllGlobals()
})

/** A router, because the form navigates when its save lands. */
async function mountForm(mode: 'create' | 'edit', period?: OnCallPeriod) {
  const router = createRouter({ history: createMemoryHistory(), routes: appRoutes })

  await router.push(mode === 'create' ? '/oncall/new' : `/oncall/${period?.id ?? 0}/edit`)
  await router.isReady()

  const host = await withComposable(
    () => useOnCallPeriodForm({ mode, period: period ?? null }),
    [router]
  )

  return { ...host, router }
}

describe('useOnCallPeriods', () => {
  it('splits the pages into the current period and the ended ones', async () => {
    installMockBridge({
      'clock:now': () => success(NOW),
      'onCallPeriods:list': () => success(HISTORY_PAGE)
    })

    const { result } = await withComposable(() => useOnCallPeriods())

    expect(result.now.value).toBe(NOW.now)
    // The scheduled and the active period are both current; the ended one is not.
    expect(result.activePeriods.value.map((period) => period.id)).toEqual([3, 1])
    expect(result.pastPeriods.value.map((period) => period.id)).toEqual([2])
    // The one in progress wins over the one that has not started.
    expect(result.currentPeriod.value?.id).toBe(PERIOD.id)
  })

  it('asks for the list again from the first page when the order changes', async () => {
    const list = recording(success(HISTORY_PAGE))

    installMockBridge({
      'clock:now': () => success(NOW),
      'onCallPeriods:list': list
    })

    const sort = ref<'newest' | 'oldest'>('newest')

    await withComposable(() => useOnCallPeriods({ sort }))

    expect(list.mock.calls[0]?.[0]).toMatchObject({ page: 0, sort: '-startDateTime' })

    sort.value = 'oldest'
    await flushPromises()

    expect(list.mock.calls.at(-1)?.[0]).toMatchObject({ page: 0, sort: 'startDateTime' })
  })

  it('labels nothing until the clock has answered', async () => {
    installMockBridge({
      'onCallPeriods:list': () => success(HISTORY_PAGE)
    })

    const { result } = await withComposable(() => useOnCallPeriods())

    expect(result.now.value).toBeNull()
    expect(result.activePeriods.value).toEqual([])
    expect(result.pastPeriods.value).toEqual([])
    expect(result.currentPeriod.value).toBeNull()
  })
})

describe('useOnCallPeriod', () => {
  it('reads one period with its holidays', async () => {
    installMockBridge({ 'onCallPeriods:get': () => success(PERIOD) })

    const { result } = await withComposable(() => useOnCallPeriod(PERIOD.id))

    expect(result.period.value).toEqual(PERIOD)
    expect(result.pending.value).toBe(false)
    expect(result.error.value).toBeNull()
  })

  it('surfaces a missing period as the typed error', async () => {
    installMockBridge({
      'onCallPeriods:get': () => failure('ON_CALL_PERIOD_MISSING', 'On-call period not found')
    })

    const { result } = await withComposable(() => useOnCallPeriod(99))

    expect(result.error.value?.message).toBe('On-call period not found')
  })
})

describe('useOnCallPeriodDelete', () => {
  it('deletes only after the confirmation, then hands the row to the caller', async () => {
    const remove = recording(success(undefined))
    const deleted: number[] = []

    installMockBridge({ 'onCallPeriods:delete': remove })

    const { result } = await withComposable(() =>
      useOnCallPeriodDelete({
        onDeleted: (period) => {
          deleted.push(period.id)
        }
      })
    )

    // Closing the modal is not a confirmation: nothing is deleted.
    result.request(PERIOD)
    expect(result.open.value).toBe(true)
    result.close()
    expect(result.open.value).toBe(false)
    await flushPromises()
    expect(remove).not.toHaveBeenCalled()

    result.request(PERIOD)
    await result.confirm()
    await flushPromises()

    expect(remove).toHaveBeenCalledWith({ id: PERIOD.id })
    expect(result.open.value).toBe(false)
    expect(deleted).toEqual([PERIOD.id])
  })

  it('keeps the modal open when the delete is refused', async () => {
    installMockBridge({
      'onCallPeriods:delete': () => failure('ON_CALL_PERIOD_MISSING', 'On-call period not found')
    })

    const { result } = await withComposable(() => useOnCallPeriodDelete())

    result.request(PERIOD)
    await result.confirm()
    await flushPromises()

    expect(result.open.value).toBe(true)
    expect(result.period.value).toEqual(PERIOD)
  })
})

describe('useOnCallPeriodForm', () => {
  it('creates the period, replaces its holidays, and opens the new period', async () => {
    const create = recording(success(PERIOD))
    const replace = recording(success([]))

    installMockBridge({
      'onCallPeriods:create': create,
      'onCallPeriods:replaceHolidays': replace
    })

    const { result, router } = await mountForm('create')

    result.startDateTime.value = dateTimeOf('2026-02-02T14:00:00')
    result.endDateTime.value = dateTimeOf('2026-02-09T14:00:00')
    result.newHolidayDate.value = dateOf('2026-02-04')
    result.newHolidayName.value = 'Company day'
    result.addHoliday()

    expect(result.holidays.value).toEqual([{ date: '2026-02-04', name: 'Company day' }])

    await result.save()
    await flushPromises()

    expect(create).toHaveBeenCalledWith({
      startDateTime: '2026-02-02T14:00',
      endDateTime: '2026-02-09T14:00'
    })
    expect(replace).toHaveBeenCalledWith({
      id: PERIOD.id,
      holidays: [{ date: '2026-02-04', name: 'Company day' }]
    })
    expect(router.currentRoute.value.path).toBe(`/oncall/${PERIOD.id}`)
  })

  it('marks both inputs when a range is missing, without calling the bridge', async () => {
    const create = recording(success(PERIOD))

    installMockBridge({ 'onCallPeriods:create': create })

    const { result } = await mountForm('create')

    await result.save()

    expect(result.fieldErrors.value).toEqual({
      startDateTime: 'Choose the start date and time.',
      endDateTime: 'Choose the end date and time.'
    })
    expect(create).not.toHaveBeenCalled()
  })

  it('marks the end when it does not come after the start', async () => {
    const create = recording(success(PERIOD))

    installMockBridge({ 'onCallPeriods:create': create })

    const { result } = await mountForm('create')

    result.startDateTime.value = dateTimeOf('2026-02-09T14:00:00')
    result.endDateTime.value = dateTimeOf('2026-02-02T14:00:00')

    await result.save()

    expect(result.fieldErrors.value).toEqual({ endDateTime: 'The end must be after the start.' })
    expect(create).not.toHaveBeenCalled()
  })

  it('shows a VALIDATION_FAILED detail on the field the contract named', async () => {
    installMockBridge({
      'onCallPeriods:create': () =>
        failure('VALIDATION_FAILED', 'The request did not pass validation.', [
          { field: 'startDateTime', message: 'Expected a wall-clock YYYY-MM-DDTHH:MM' }
        ])
    })

    const { result } = await mountForm('create')

    result.startDateTime.value = dateTimeOf('2026-02-02T14:00:00')
    result.endDateTime.value = dateTimeOf('2026-02-09T14:00:00')

    await result.save()

    expect(result.fieldErrors.value).toEqual({
      startDateTime: 'Expected a wall-clock YYYY-MM-DDTHH:MM'
    })
  })

  it('shows a refused holiday on its row, and a retry updates the period it already created', async () => {
    const create = recording(success(PERIOD))
    const update = recording(success(PERIOD))
    const replace = recording(
      failure('HOLIDAY_DATE_OUT_OF_PERIOD', 'Holiday date must fall within the on-call period', [
        { field: 'holidays.0.date', message: 'Holiday date must fall within the on-call period' }
      ])
    )

    installMockBridge({
      'onCallPeriods:create': create,
      'onCallPeriods:update': update,
      'onCallPeriods:replaceHolidays': replace
    })

    const { result } = await mountForm('create')

    result.startDateTime.value = dateTimeOf('2026-02-02T14:00:00')
    result.endDateTime.value = dateTimeOf('2026-02-09T14:00:00')
    result.newHolidayDate.value = dateOf('2026-02-20')
    result.newHolidayName.value = 'Way out'
    result.addHoliday()

    await result.save()

    expect(result.fieldErrors.value).toEqual({
      'holidays.0.date': 'Holiday date must fall within the on-call period'
    })

    // The period exists now: fixing the rows must not create a second one.
    result.removeHoliday('2026-02-20')

    await result.save()
    await flushPromises()

    expect(create).toHaveBeenCalledTimes(1)
    expect(update).toHaveBeenCalledWith({
      id: PERIOD.id,
      startDateTime: '2026-02-02T14:00',
      endDateTime: '2026-02-09T14:00'
    })
  })

  it('refuses a holiday date that is outside the range or already listed', async () => {
    installMockBridge({})

    const { result } = await mountForm('create')

    result.startDateTime.value = dateTimeOf('2026-02-02T14:00:00')
    result.endDateTime.value = dateTimeOf('2026-02-09T14:00:00')

    result.newHolidayDate.value = dateOf('2026-02-20')
    result.addHoliday()
    expect(result.customHolidayError.value).toBe(
      'The date must fall inside the on-call period.'
    )

    result.newHolidayDate.value = dateOf('2026-02-04')
    result.addHoliday()
    expect(result.customHolidayError.value).toBeNull()
    expect(result.holidays.value.map((holiday) => holiday.date)).toEqual(['2026-02-04'])

    result.newHolidayDate.value = dateOf('2026-02-04')
    result.addHoliday()
    expect(result.customHolidayError.value).toBe(
      'A holiday on this date is already in the list.'
    )
    expect(result.holidays.value).toHaveLength(1)
  })

  it('starts an edit from the stored range and holidays and sends both operations', async () => {
    const update = recording(success(PERIOD))
    const replace = recording(success(PERIOD.holidays))

    installMockBridge({
      'onCallPeriods:update': update,
      'onCallPeriods:replaceHolidays': replace
    })

    const { result } = await mountForm('edit', PERIOD)

    expect(result.holidays.value).toEqual(PERIOD.holidays)

    result.removeHoliday(PERIOD.holidays[0]!.date)

    await result.save()
    await flushPromises()

    expect(update).toHaveBeenCalledWith({
      id: PERIOD.id,
      startDateTime: '2026-01-05T14:00',
      endDateTime: '2026-01-12T14:00'
    })
    expect(replace).toHaveBeenCalledWith({
      id: PERIOD.id,
      holidays: [PERIOD.holidays[1]]
    })
  })
})
