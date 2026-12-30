const SYSTEMS = ['macos', 'windows', 'linux'] as const
export type System = (typeof SYSTEMS)[number]

type Asset = { name: string; browser_download_url: string }
type Release = { html_url: string; assets: Asset[] }

const LATEST = 'https://api.github.com/repos/The-Basee/horizon/releases/latest'

/** The first one a release has is the one proposed. */
const FILES: Record<System, string[]> = {
  macos: ['.dmg'],
  windows: ['.exe', '.msi'],
  linux: ['.AppImage', '.deb', '.rpm'],
}

/** Undefined for a phone, a tablet or an unknown system. An iPad says it is a Mac, but a Mac has no touch screen. */
export function systemOf(userAgent: string, touchPoints = 0): System | undefined {
  if (/Android|iPhone|iPad|Mobile/.test(userAgent)) return undefined
  if (userAgent.includes('Windows')) return 'windows'
  if (userAgent.includes('Mac')) return touchPoints > 1 ? undefined : 'macos'
  return userAgent.includes('Linux') ? 'linux' : undefined
}

function fileFor(system: System, assets: Asset[]): string | undefined {
  for (const ending of FILES[system]) {
    const asset = assets.find(({ name }) => name.endsWith(ending))
    if (asset) return asset.browser_download_url
  }
  return undefined
}

/** Points the links at the files of a release, or at its page, which lists them all. */
export function showDownloads(page: ParentNode, release: Release, system: System | undefined) {
  for (const link of page.querySelectorAll<HTMLAnchorElement>('a[data-download]')) {
    const wanted = SYSTEMS.find((name) => name === link.dataset.download) ?? system
    link.href = (wanted && fileFor(wanted, release.assets)) ?? release.html_url
  }
}

/** Until a release is published, or without a connection, every link stays on the GitHub repository. */
export async function offerDownloads() {
  const answer = await fetch(LATEST).catch(() => undefined)
  if (!answer?.ok) return
  showDownloads(document, await answer.json(), systemOf(navigator.userAgent, navigator.maxTouchPoints))
}
