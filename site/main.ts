import { offerDownloads } from './download'

void offerDownloads()

if (matchMedia('(prefers-reduced-motion: no-preference)').matches)
  void import('./motion').then(({ startMotion }) => startMotion())
