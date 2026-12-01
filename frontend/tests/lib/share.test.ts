import { afterEach, describe, expect, it, vi } from 'vitest'
import { shareLink } from '@/lib/share'

const originalShare = Object.getOwnPropertyDescriptor(navigator, 'share')
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
const data = {
  title: 'Festival de música',
  text: 'Confira este evento no CultHub.',
  url: 'http://localhost:5173/eventos/festival',
}

function restoreProperty(name: 'share' | 'clipboard', descriptor: PropertyDescriptor | undefined) {
  if (descriptor) Object.defineProperty(navigator, name, descriptor)
  else Reflect.deleteProperty(navigator, name)
}

afterEach(() => {
  vi.restoreAllMocks()
  restoreProperty('share', originalShare)
  restoreProperty('clipboard', originalClipboard)
})

describe('shareLink', () => {
  it('usa o compartilhamento nativo do navegador quando disponível', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })

    await expect(shareLink(data)).resolves.toBe('shared')
    expect(share).toHaveBeenCalledWith(data)
  })

  it('copia o link quando o navegador não oferece compartilhamento nativo', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await expect(shareLink(data)).resolves.toBe('copied')
    expect(writeText).toHaveBeenCalledWith(data.url)
  })

  it('não mostra erro quando a pessoa cancela o compartilhamento nativo', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error(), { name: 'AbortError' }))
    const writeText = vi.fn()
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await expect(shareLink(data)).resolves.toBe('cancelled')
    expect(writeText).not.toHaveBeenCalled()
  })

  it('usa a cópia como alternativa se o compartilhamento nativo falhar', async () => {
    const share = vi.fn().mockRejectedValue(new Error('Compartilhamento indisponível'))
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await expect(shareLink(data)).resolves.toBe('copied')
    expect(writeText).toHaveBeenCalledWith(data.url)
  })

  it('mostra o link manualmente quando a API de clipboard não existe', async () => {
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue(data.url)
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    Reflect.deleteProperty(navigator, 'clipboard')

    await expect(shareLink(data)).resolves.toBe('manual')
    expect(prompt).toHaveBeenCalledWith('Copie o link do evento para compartilhar:', data.url)
  })

  it('retorna cancelado quando a pessoa fecha o prompt sem copiar', async () => {
    vi.spyOn(window, 'prompt').mockReturnValue(null)
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('Permissão negada')) },
    })

    await expect(shareLink(data)).resolves.toBe('cancelled')
  })

  it('oferece o link em um prompt se a área de transferência falhar', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Permissão negada'))
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue(data.url)
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    await expect(shareLink(data)).resolves.toBe('manual')
    expect(prompt).toHaveBeenCalledWith('Copie o link do evento para compartilhar:', data.url)
  })
})
