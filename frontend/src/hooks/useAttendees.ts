import { useCallback, useEffect, useState } from 'react'
import { useCurrentUser } from '@/hooks/useCurrentUser'
import { api, ApiError } from '@/services/api'
import { toAttendee } from '@/services/users'
import type { Attendee } from '@/types'

interface AttendeesState {
  resourceKey: string
  requestKey: string
  attendees: Attendee[]
  nextPage: number | null
  error: string | null
  errorKind: 'refresh' | 'loadMore' | null
  hasLoaded: boolean
}

export interface AttendeesResult {
  attendees: Attendee[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  errorKind: 'refresh' | 'loadMore' | null
  hasLoaded: boolean
  hasMore: boolean
  loadMore: () => Promise<void>
  retry: () => void
}

export const LOAD_ERROR = 'Não foi possível carregar quem vai ao evento.'

function errorText(cause: unknown): string {
  return cause instanceof ApiError ? cause.message : LOAD_ERROR
}

function nextPageOf(next: string | null, page: number): number | null {
  return next ? page + 1 : null
}

/**
 * Quem confirmou presença no evento, paginado; vazio (sem buscar nada) para visitantes.
 * Quando `version` muda (ex.: o usuário marcou presença), recarrega desde a primeira página.
 */
export function useAttendees(eventId: string, version: number | string = 0): AttendeesResult {
  const userId = useCurrentUser()?.id
  const resourceKey = `${userId}|${eventId}`
  const [retryCount, setRetryCount] = useState(0)
  const requestKey = `${resourceKey}|${version}|${retryCount}`
  const [state, setState] = useState<AttendeesState | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const retry = useCallback(() => setRetryCount((count) => count + 1), [])

  useEffect(() => {
    if (!userId) return
    const key = requestKey
    const resource = resourceKey
    let active = true
    api.agenda
      .attendees(eventId, 1)
      .then((page) => {
        if (!active) return
        setState({
          resourceKey: resource,
          requestKey: key,
          attendees: page.results.map(toAttendee),
          nextPage: nextPageOf(page.next, 1),
          error: null,
          errorKind: null,
          hasLoaded: true,
        })
      })
      .catch((cause: unknown) => {
        if (!active) return
        setState((previous) => {
          if (previous?.resourceKey === resource) {
            return {
              ...previous,
              requestKey: key,
              nextPage: null,
              error: errorText(cause),
              errorKind: 'refresh',
            }
          }
          return {
            resourceKey: resource,
            requestKey: key,
            attendees: [],
            nextPage: null,
            error: errorText(cause),
            errorKind: 'refresh',
            hasLoaded: false,
          }
        })
      })
    return () => {
      active = false
    }
  }, [userId, eventId, requestKey, resourceKey])

  const current = userId && state?.resourceKey === resourceKey ? state : null
  const currentVersion = current?.requestKey === requestKey

  const loadMore = useCallback(async () => {
    if (!current?.nextPage || !currentVersion) return
    const page = current.nextPage
    setLoadingMore(true)
    try {
      const result = await api.agenda.attendees(eventId, page)
      const known = new Set(current.attendees.map((attendee) => attendee.id))
      setState((previous) =>
        previous?.requestKey === current.requestKey
          ? {
              ...previous,
              // Confirmações novas empurram as antigas para a página seguinte; não repete quem já aparece.
              attendees: [
                ...previous.attendees,
                ...result.results.map(toAttendee).filter((attendee) => !known.has(attendee.id)),
              ],
              nextPage: nextPageOf(result.next, page),
              error: null,
              errorKind: null,
              hasLoaded: true,
            }
          : previous,
      )
    } catch (cause) {
      setState((previous) =>
        previous?.requestKey === current.requestKey
          ? { ...previous, error: errorText(cause), errorKind: 'loadMore' }
          : previous,
      )
    } finally {
      setLoadingMore(false)
    }
  }, [current, currentVersion, eventId])

  return {
    attendees: current?.attendees ?? [],
    loading: Boolean(userId) && (!current || !currentVersion),
    loadingMore,
    error: current?.error ?? null,
    errorKind: current?.errorKind ?? null,
    hasLoaded: current?.hasLoaded ?? false,
    hasMore: Boolean(current?.nextPage),
    loadMore,
    retry,
  }
}
