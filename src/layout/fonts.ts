import cyrillicExt from '@fontsource-variable/inter/files/inter-cyrillic-ext-wght-normal.woff2?url'
import cyrillic from '@fontsource-variable/inter/files/inter-cyrillic-wght-normal.woff2?url'
import extra from '@fontsource-variable/inter/files/inter-extra-wght-normal.woff2?url'
import greekExt from '@fontsource-variable/inter/files/inter-greek-ext-wght-normal.woff2?url'
import greek from '@fontsource-variable/inter/files/inter-greek-wght-normal.woff2?url'
import latinExt from '@fontsource-variable/inter/files/inter-latin-ext-wght-normal.woff2?url'
import latin from '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url'
import vietnamese from '@fontsource-variable/inter/files/inter-vietnamese-wght-normal.woff2?url'
import arabic from '@/assets/fonts/noto-sans-arabic-arabic-wght-normal.woff2?url'

const files = [latin, latinExt, extra, vietnamese, greek, greekExt, cyrillic, cyrillicExt, arabic]

/** One family for each file: the first one that has a letter draws it, as in CSS. */
export const fontFamilies = files.map((_, index) => `Layout ${index}`)

/** The worker does not see the fonts of the page, so it loads the same files. */
export async function loadFonts(fonts: FontFaceSet): Promise<void> {
  await Promise.all(
    files.map(async (file, index) => {
      const font = new FontFace(`Layout ${index}`, `url(${file})`, { weight: '100 900' })
      fonts.add(await font.load())
    }),
  )
}
