import { clsx } from 'clsx'
import type { ClassValue } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      shadow: ['soft', 'card', 'popover', 'badge'],
    },
  },
})

/** Junta classes condicionais e resolve conflitos do Tailwind (ex.: `p-4` + `p-6` → `p-6`). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
