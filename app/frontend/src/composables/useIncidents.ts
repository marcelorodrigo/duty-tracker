import { useQuery } from '@pinia/colada'
import { ref } from 'vue'
import type { Incident, IncidentLogInput } from '~/contract/incident'
import { rethrowFieldFailure } from '~/api'
import { useInfiniteList } from '~/composables/useInfiniteList'
import {
  fetchIncident,
  fetchIncidentsPage,
  runningIncidentQuery,
  useCreateIncident,
  useDeleteIncident,
  useStartIncident,
  useUpdateIncident,
  type IncidentChange
} from '~/queries/incidents'

export function useIncidents(onCallPeriodId: number) {
  const { data: runningIncident } = useQuery(() => ({ ...runningIncidentQuery }))
  const {
    items: incidents,
    pending,
    error,
    hasMore,
    loadNext,
    reset,
    sentinelRef
  } = useInfiniteList<Incident>({
    fetchPage: (page, size) => fetchIncidentsPage(onCallPeriodId, page, size)
  })

  const dialogOpen = ref(false)
  const dialogMode = ref<'create' | 'edit'>('create')
  const editingIncident = ref<Incident | null>(null)
  // Bumped for every open, so the dialog remounts and its form starts from the incident it was
  // opened for — never from the values an earlier dialog was left with.
  const dialogKey = ref(0)

  const deleteModalOpen = ref(false)
  const deletingIncident = ref<Incident | null>(null)

  function openCreateDialog(): void {
    dialogMode.value = 'create'
    editingIncident.value = null
    dialogOpen.value = true
    dialogKey.value += 1
  }

  function openEditDialog(incident: Incident): void {
    dialogMode.value = 'edit'
    editingIncident.value = incident
    dialogOpen.value = true
    dialogKey.value += 1
  }

  /** Stop opens the edit sheet with the end prefilled, so the user confirms the window. */
  function openStopDialog(incident: Incident, endDateTime: string): void {
    openEditDialog({ ...incident, endDateTime })
  }

  function closeDialog(): void {
    dialogOpen.value = false
    editingIncident.value = null
  }

  function openDeleteModal(incident: Incident): void {
    deletingIncident.value = incident
    deleteModalOpen.value = true
  }

  function closeDeleteModal(): void {
    deleteModalOpen.value = false
    deletingIncident.value = null
  }

  const { mutateAsync: createMutation } = useCreateIncident()
  const { mutateAsync: startMutation, isLoading: startPending } = useStartIncident()
  const { mutateAsync: updateMutation } = useUpdateIncident()
  const { mutateAsync: deleteMutation, isLoading: deletePending } = useDeleteIncident()

  async function start(): Promise<void> {
    try {
      await startMutation()
      reset()
      await loadNext()
    } catch (error) {
      rethrowFieldFailure(error)
    }
  }

  async function create(request: IncidentLogInput): Promise<void> {
    try {
      await createMutation(request)
      reset()
      await loadNext()
      closeDialog()
    } catch (error) {
      // The incident fields are the form's: a failure naming one is rethrown with its details.
      rethrowFieldFailure(error)
    }
  }

  async function update(id: number, request: IncidentChange): Promise<void> {
    try {
      await updateMutation({ request: { id, ...request } })
      reset()
      await loadNext()
      closeDialog()
    } catch (error) {
      // Same contract as `create`.
      rethrowFieldFailure(error)
    }
  }

  /**
   * The dialog's write, in the mode it was opened in: a log against the period this list belongs to,
   * or an update of the row being edited. Keeping it here is what makes the mode and the row it
   * carries one decision, rather than one the screen has to re-derive from both.
   */
  async function save(values: IncidentChange): Promise<void> {
    const incident = editingIncident.value

    return dialogMode.value === 'edit' && incident !== null
      ? update(incident.id, values)
      : create({ onCallPeriodId, ...values })
  }

  async function remove(id: number): Promise<boolean> {
    let deleted = false

    try {
      await deleteMutation({ id })
      deleted = true
      reset()
      await loadNext()
      closeDeleteModal()
    } catch (error) {
      rethrowFieldFailure(error)
    }

    return deleted
  }

  return {
    incidents,
    pending,
    error,
    hasMore,
    loadNext,
    sentinelRef,
    dialogOpen,
    dialogKey,
    dialogMode,
    editingIncident,
    deleteModalOpen,
    deletingIncident,
    deletePending,
    startPending,
    runningIncident,
    fetchById: fetchIncident,
    openCreateDialog,
    openEditDialog,
    openStopDialog,
    closeDialog,
    openDeleteModal,
    closeDeleteModal,
    start,
    create,
    update,
    save,
    remove
  }
}
