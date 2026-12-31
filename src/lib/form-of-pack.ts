import type { Component } from '@/ipc'

/** An illustration is drawn for its own form: on a card, it is too small to be read. */
export function formOfPack(pack: string | null | undefined): Component['form'] {
  return pack === 'illustrations' ? 'illustration' : undefined
}
