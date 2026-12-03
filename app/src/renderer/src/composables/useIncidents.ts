import { ref } from 'vue'
import type { Incident, IncidentEdit, IncidentLogInput } from '../../../contract/incident'
import { rethrowValidationFailure } from '~/api'
import { useInfiniteList } from '~/composables/useInfiniteList'
import {
  fetchIncident,
  fetchIncidentsPage,
  useCreateIncident,
  useDeleteIncident,
  useUpdateIncident
} from '~/queries/incidents'

/** Everything but the id: what an edit form sends, with the id it already knows. */
export type IncidentChange = Omit<IncidentEdit, 'id'>

export function useIncidents(onCallPeriodId: number) {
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

  const deleteModalOpen = ref(false)
  const deletingIncident = ref<Incident | null>(null)

  const fetchById = (id: number): Promise<Incident> => fetchIncident(id)

  function openCreateDialog(): void {
    dialogMode.value = 'create'
    editingIncident.value = null
    dialogOpen.value = true
  }

  function openEditDialog(incident: Incident): void {
    dialogMode.value = 'edit'
    editingIncident.value = incident
    dialogOpen.value = true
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
  const { mutateAsync: updateMutation } = useUpdateIncident()
  const { mutateAsync: deleteMutation } = useDeleteIncident()

  async function create(request: IncidentLogInput): Promise<void> {
    try {
      await createMutation(request)
      reset()
      await loadNext()
      closeDialog()
    } catch (error) {
      // The incident fields are the form's: a validation failure is rethrown with its details.
      rethrowValidationFailure(error)
    }
  }

  async function update(id: number, request: IncidentChange): Promise<void> {
    try {
      await updateMutation({ request: { id, ...request }, onCallPeriodId })
      reset()
      await loadNext()
      closeDialog()
    } catch (error) {
      // Same contract as `create`.
      rethrowValidationFailure(error)
    }
  }

  async function remove(id: number): Promise<void> {
    try {
      await deleteMutation({ id, onCallPeriodId })
      reset()
      await loadNext()
      closeDeleteModal()
    } catch (error) {
      rethrowValidationFailure(error)
    }
  }

  return {
    incidents,
    pending,
    error,
    hasMore,
    loadNext,
    sentinelRef,
    dialogOpen,
    dialogMode,
    editingIncident,
    deleteModalOpen,
    deletingIncident,
    fetchById,
    openCreateDialog,
    openEditDialog,
    closeDialog,
    openDeleteModal,
    closeDeleteModal,
    create,
    update,
    remove
  }
}
