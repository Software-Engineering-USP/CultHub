import { act, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AttendeesList from '@/components/events/AttendeesList'
import { paths } from '@/lib/paths'
import { api, ApiError } from '@/services/api'
import type { ApiAttendee } from '@/services/api'
import type { Paginated } from '@/services/catalog'
import { apiAttendee } from '@tests/fixtures/attendees'
import { commentPage as page } from '@tests/fixtures/comments'
import { renderWithRouter } from '@tests/render'

const EVENT_ID = 'sp-jazz-blues-festival'
const bia = apiAttendee({ id: 'bia', nome: 'Bia Lima', iniciais: 'BL' })

function RefreshableAttendees() {
  const [version, setVersion] = useState(1)
  return (
    <>
      <button onClick={() => setVersion(2)}>Atualizar presença</button>
      <AttendeesList eventId={EVENT_ID} version={version} />
    </>
  )
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AttendeesList', () => {
  it('mostra iniciais e nomes com link para o perfil de cada pessoa', async () => {
    vi.spyOn(api.agenda, 'attendees').mockResolvedValue(page([apiAttendee(), bia]))
    renderWithRouter(<AttendeesList eventId={EVENT_ID} />)

    expect(screen.getByRole('heading', { name: 'Quem vai' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Carregando…')
    expect(await screen.findByRole('link', { name: 'Rafael Martins' })).toHaveAttribute(
      'href',
      paths.user('rafael-martins'),
    )
    expect(screen.getByRole('link', { name: 'Bia Lima' })).toHaveAttribute('href', paths.user('bia'))
    expect(screen.getByText('BL')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ver mais' })).not.toBeInTheDocument()
  })

  it('Ver mais carrega a página seguinte', async () => {
    const list = vi
      .spyOn(api.agenda, 'attendees')
      .mockResolvedValueOnce(page([apiAttendee()], 'next', 2))
      .mockResolvedValueOnce(page([bia], null, 2))
    const { user } = renderWithRouter(<AttendeesList eventId={EVENT_ID} />)

    await user.click(await screen.findByRole('button', { name: 'Ver mais' }))

    expect(list).toHaveBeenLastCalledWith(EVENT_ID, 2)
    expect(await screen.findByRole('link', { name: 'Bia Lima' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Rafael Martins' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ver mais' })).not.toBeInTheDocument()
  })

  it('permite tentar novamente a próxima página quando Ver mais falha', async () => {
    const list = vi
      .spyOn(api.agenda, 'attendees')
      .mockResolvedValueOnce(page([apiAttendee()], 'next', 2))
      .mockRejectedValueOnce(new ApiError('Falha ao carregar.', 500))
      .mockResolvedValueOnce(page([bia], null, 2))
    const { user } = renderWithRouter(<AttendeesList eventId={EVENT_ID} />)

    await user.click(await screen.findByRole('button', { name: 'Ver mais' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar os próximos participantes.',
    )
    expect(screen.getByRole('link', { name: 'Rafael Martins' })).toBeInTheDocument()
    expect(screen.queryByText('A lista pode estar desatualizada.')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Tentar carregar mais' }))

    expect(await screen.findByRole('link', { name: 'Bia Lima' })).toBeInTheDocument()
    expect(list).toHaveBeenNthCalledWith(3, EVENT_ID, 2)
  })

  it('não repete "Não foi possível" quando Ver mais falha sem resposta da API', async () => {
    vi.spyOn(api.agenda, 'attendees')
      .mockResolvedValueOnce(page([apiAttendee()], 'next', 2))
      .mockRejectedValueOnce(new TypeError('offline'))
    const { user } = renderWithRouter(<AttendeesList eventId={EVENT_ID} />)

    await user.click(await screen.findByRole('button', { name: 'Ver mais' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Não foi possível carregar os próximos participantes.')
    expect(alert).not.toHaveTextContent('Não foi possível carregar quem vai ao evento.')
    expect(screen.getByRole('button', { name: 'Tentar carregar mais' })).toBeInTheDocument()
  })

  it('mostra o erro da primeira página', async () => {
    vi.spyOn(api.agenda, 'attendees').mockRejectedValue(new TypeError('offline'))
    renderWithRouter(<AttendeesList eventId={EVENT_ID} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar quem vai ao evento.',
    )
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })

  it('avisa que a lista pode estar desatualizada e permite tentar de novo', async () => {
    const list = vi
      .spyOn(api.agenda, 'attendees')
      .mockResolvedValueOnce(page([apiAttendee()], 'next', 2))
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockResolvedValueOnce(page([bia]))
    const { user } = renderWithRouter(<RefreshableAttendees />)

    expect(await screen.findByRole('link', { name: 'Rafael Martins' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Atualizar presença' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('A lista pode estar desatualizada.')
    expect(screen.getByRole('link', { name: 'Rafael Martins' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ver mais' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByRole('link', { name: 'Bia Lima' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Rafael Martins' })).not.toBeInTheDocument()
    expect(list).toHaveBeenLastCalledWith(EVENT_ID, 1)
  })

  it('mantém o estado vazio enquanto atualiza uma lista já carregada', async () => {
    let finishRefresh: (result: Paginated<ApiAttendee>) => void = () => {}
    const refresh = new Promise<Paginated<ApiAttendee>>((resolve) => {
      finishRefresh = resolve
    })
    vi.spyOn(api.agenda, 'attendees').mockResolvedValueOnce(page([])).mockReturnValueOnce(refresh)
    const { user } = renderWithRouter(<RefreshableAttendees />)

    expect(await screen.findByText('Ninguém confirmou presença ainda.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Atualizar presença' }))

    expect(screen.getByText('Ninguém confirmou presença ainda.')).toBeInTheDocument()
    expect(screen.queryByText('Carregando…')).not.toBeInTheDocument()
    expect(screen.queryByText('Atualizando lista…')).not.toBeInTheDocument()

    await act(async () => finishRefresh(page([])))
  })

  it('mostra texto na seção durante Tentar novamente após falha em lista vazia', async () => {
    let finishRetry: (result: Paginated<ApiAttendee>) => void = () => {}
    const retryRequest = new Promise<Paginated<ApiAttendee>>((resolve) => {
      finishRetry = resolve
    })
    vi.spyOn(api.agenda, 'attendees')
      .mockResolvedValueOnce(page([]))
      .mockRejectedValueOnce(new TypeError('offline'))
      .mockReturnValueOnce(retryRequest)
    const { user } = renderWithRouter(<RefreshableAttendees />)

    expect(await screen.findByText('Ninguém confirmou presença ainda.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Atualizar presença' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível carregar quem vai ao evento.',
    )
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(screen.getByText('Ninguém confirmou presença ainda.')).toBeInTheDocument()

    await act(async () => finishRetry(page([])))
  })

  it('avisa quando ninguém confirmou presença', async () => {
    vi.spyOn(api.agenda, 'attendees').mockResolvedValue(page([]))
    renderWithRouter(<AttendeesList eventId={EVENT_ID} />)

    expect(await screen.findByText('Ninguém confirmou presença ainda.')).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })

  it('não mostra nada nem busca a lista para visitantes', () => {
    const list = vi.spyOn(api.agenda, 'attendees')
    const { container } = renderWithRouter(<AttendeesList eventId={EVENT_ID} />, { authUser: null })

    expect(container).toBeEmptyDOMElement()
    expect(list).not.toHaveBeenCalled()
  })
})
