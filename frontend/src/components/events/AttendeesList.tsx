import { Link } from 'react-router-dom'
import InitialsAvatar from '@/components/common/InitialsAvatar'
import { Button } from '@/components/ui/button'
import { LOAD_ERROR, useAttendees } from '@/hooks/useAttendees'
import { useCurrentUser } from '@/hooks/useCurrentUser'
import { paths } from '@/lib/paths'

interface AttendeesListProps {
  eventId: string
  /** Muda quando o usuário marca ou desmarca presença, para a lista recarregar. */
  version?: number | string
}

/** Quem vai ao evento, com link para o perfil de cada pessoa. Só aparece para quem está logado. */
export default function AttendeesList({ eventId, version }: Readonly<AttendeesListProps>) {
  const user = useCurrentUser()
  const { attendees, loading, loadingMore, error, errorKind, hasLoaded, hasMore, loadMore, retry } =
    useAttendees(eventId, version)
  let loadMoreLabel = 'Ver mais'
  if (loadingMore) {
    loadMoreLabel = 'Carregando…'
  } else if (errorKind === 'loadMore') {
    loadMoreLabel = 'Tentar carregar mais'
  }
  let errorDetail = ''
  if (errorKind === 'loadMore') {
    errorDetail =
      error === LOAD_ERROR
        ? 'Não foi possível carregar os próximos participantes.'
        : `${error} Não foi possível carregar os próximos participantes.`
  } else if (error) {
    errorDetail = `${error} A lista pode estar desatualizada.`
  }
  if (!user) return null

  return (
    <section aria-labelledby="quem-vai-titulo" className="mb-3">
      <h2 id="quem-vai-titulo" className="mb-2 text-sm font-bold">
        Quem vai
      </h2>
      {loading && !hasLoaded && <output className="block text-xs text-muted-foreground">Carregando…</output>}
      {!loading && !attendees.length && error && (
        <>
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
          <Button variant="linkMuted" className="mt-1" onClick={retry}>
            Tentar novamente
          </Button>
        </>
      )}
      {(!error || loading) && !attendees.length && (!loading || hasLoaded) && (
        <p className="text-xs text-muted-foreground">Ninguém confirmou presença ainda.</p>
      )}
      {attendees.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {attendees.map((attendee) => (
            <li key={attendee.id}>
              <Link
                to={paths.user(attendee.id)}
                className="flex items-center gap-2 rounded-full border border-border bg-card py-1 pr-3 pl-1 text-xs font-semibold text-foreground no-underline hover:text-maroon hover:underline"
              >
                <InitialsAvatar
                  initials={attendee.initials}
                  size="sm"
                  className="data-[size=sm]:size-7"
                  aria-hidden="true"
                />
                {attendee.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {attendees.length > 0 && error && !loading && (
        <div className="mt-2">
          <p role="alert" className="text-xs text-destructive">
            {errorDetail}
          </p>
          {errorKind === 'refresh' && (
            <Button variant="linkMuted" className="mt-1" onClick={retry}>
              Tentar novamente
            </Button>
          )}
        </div>
      )}
      {hasMore && (
        <Button
          variant="linkMuted"
          className="mt-1"
          onClick={() => void loadMore()}
          disabled={loading || loadingMore}
        >
          {loadMoreLabel}
        </Button>
      )}
    </section>
  )
}
