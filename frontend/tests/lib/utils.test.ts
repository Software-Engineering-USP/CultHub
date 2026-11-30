import { describe, expect, it } from 'vitest'
import { cn } from '@/lib/utils'

describe('cn', () => {
  it('junta classes condicionais e resolve conflitos básicos do Tailwind', () => {
    const condicao = false
    expect(cn('p-4', condicao && 'hidden', 'p-6')).toBe('p-6')
  })

  it('resolve conflitos entre sombras do tema e sombras padrão do Tailwind', () => {
    expect(cn('shadow-card', 'shadow-none')).toBe('shadow-none')
    expect(cn('shadow-soft', 'shadow-lg')).toBe('shadow-lg')
    expect(cn('shadow-lg', 'shadow-popover')).toBe('shadow-popover')
    expect(cn('shadow-sm', 'shadow-badge')).toBe('shadow-badge')
  })
})
