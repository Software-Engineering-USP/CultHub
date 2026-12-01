export interface ShareLinkData {
  title: string
  text: string
  url: string
}

export type ShareLinkResult = 'shared' | 'copied' | 'manual' | 'cancelled'

/** Usa o compartilhamento nativo ou oferece uma forma de copiar o link. */
export async function shareLink(data: ShareLinkData): Promise<ShareLinkResult> {
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share(data)
      return 'shared'
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') return 'cancelled'
    }
  }

  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard indisponível')
    await navigator.clipboard.writeText(data.url)
    return 'copied'
  } catch {
    const copiedUrl = window.prompt('Copie o link do evento para compartilhar:', data.url)
    return copiedUrl === null ? 'cancelled' : 'manual'
  }
}
