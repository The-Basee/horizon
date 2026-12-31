import { gsap } from 'gsap'
import { CustomEase } from 'gsap/CustomEase'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'

gsap.registerPlugin(ScrollTrigger, CustomEase, SplitText)

/** The movements of the design (Figma, "Landing page / Motion"): the times and the distances are written there. */
const ARRIVE = CustomEase.create('arrive', '.22,1,.36,1')
const TRAVEL = CustomEase.create('travel', '.65,0,.35,1')
const POP = CustomEase.create('pop', '.34,1.4,.64,1')

type Timeline = gsap.core.Timeline
type Rise = {
  x?: number
  y?: number
  scale?: number
  duration?: number
  stagger?: number
  ease?: gsap.EaseFunction
}

const all = (selector: string, root: ParentNode = document) => [
  ...root.querySelectorAll<HTMLElement>(selector),
]

/** An opacity and never a visibility: what waits for its turn is still read aloud and reached with the keyboard. */
function rise(timeline: Timeline, targets: gsap.TweenTarget, at: number, options: Rise = {}) {
  const { duration = 0.9, stagger = 0, ease = ARRIVE, ...from } = options
  timeline
    .from(targets, { ...from, duration, stagger, ease }, at)
    .from(targets, { opacity: 0, duration: duration * 0.7, stagger, ease: ARRIVE }, at)
}

function placesOfLetters(text: Element) {
  const letters = text.firstChild as Text
  return Array.from(letters.data, (_, index) => {
    const range = document.createRange()
    range.setStart(letters, index)
    range.setEnd(letters, index + 1)
    return range.getBoundingClientRect().left
  })
}

/** Word by word, or letter by letter, in `seconds` for the whole text. The text is whole again at the end. */
function write(
  timeline: Timeline,
  text: Element | null,
  at: number,
  {
    type = 'words',
    y = 32,
    blur = 8,
    seconds = 1.1,
  }: { type?: 'words' | 'chars'; y?: number; blur?: number; seconds?: number } = {},
) {
  if (!text) return
  const places = type === 'chars' ? placesOfLetters(text) : []
  // only a title can have a label of its own
  const split = SplitText.create(text, {
    type,
    tag: 'span',
    aria: text.matches('h1, h2') ? 'auto' : 'none',
  })
  const parts = split[type]
  // letters apart lose their kerning: each one goes back to its place in the word, so nothing jumps at the end
  const shifts = parts.map(
    (part, index) => (places[index] ?? 0) - part.getBoundingClientRect().left,
  )
  if (places.length) gsap.set(parts, { position: 'relative', left: (index) => shifts[index] ?? 0 })
  const duration = seconds / (1 + 0.4 * (parts.length - 1))
  timeline.from(
    parts,
    {
      y,
      opacity: 0,
      filter: `blur(${blur}px)`,
      duration,
      stagger: type === 'chars' ? duration * 0.3 : duration * 0.4,
      ease: ARRIVE,
      onComplete: () => split.revert(),
    },
    at,
  )
}

/** Plays once, when the element comes in sight. */
const onSight = (trigger: Element | null, start = 'top 75%') =>
  gsap.timeline({ scrollTrigger: { trigger, start, once: true } })

/** Cuts a picture in the rows of `data-slices`, in %, that can arrive one by one. The picture itself comes back at the end. */
function appearInRows(
  timeline: Timeline,
  picture: HTMLElement | null,
  at: number,
  y: number,
  step: number,
) {
  if (!picture) return
  const cuts = (picture.dataset.slices ?? '').split(' ').map(Number)
  const rows = cuts.slice(1).map((to, index) => {
    const row = picture.cloneNode() as HTMLImageElement
    row.alt = ''
    row.style.cssText = `position:absolute;inset:0;clip-path:inset(${cuts[index]}% 0 ${100 - to}% 0)`
    return row
  })
  const clean = () => {
    for (const row of rows) row.remove()
    picture.style.opacity = ''
  }
  picture.after(...rows)
  picture.style.opacity = '0'
  // the first row is the head of the window
  timeline.from(rows.slice(1), { y, duration: 0.8, stagger: step, ease: ARRIVE }, at)
  timeline.from(rows.slice(1), { opacity: 0, duration: 0.56, stagger: step, ease: ARRIVE }, at)
  timeline.call(clean)
  return clean
}

/** The groups, then the components, then what joins them. */
function drawDiagram(timeline: Timeline, at: number) {
  const parts = (name: string) => all(`#diagram .${name}`)
  rise(timeline, parts('group'), at, { duration: 0.6, stagger: 0.1 })
  rise(timeline, parts('item'), at + 0.1, {
    y: 20,
    scale: 0.8,
    duration: 0.6,
    stagger: 0.09,
    ease: POP,
  })
  rise(timeline, parts('line'), at + 0.85, { duration: 0.8, stagger: 0.05 })
  rise(timeline, parts('label'), at + 1.05, { duration: 0.5, stagger: 0.07 })
}

const SPLASH = `<div aria-hidden="true" class="splash-scene">
  <i class="splash-glow"></i><i class="splash-line"></i>
  <svg class="splash-sun" viewBox="0 0 44 44" fill="#eeeeef">
    <svg width="44" height="26.2" viewBox="0 0 44 26.2"><path d="M3.2 26.125a19.28 19.28 0 1 1 37.6 0Z" /></svg>
    <svg y="29.5" width="44" height="12" viewBox="0 29.5 44 12"><path d="M4.297 29.5625H39.703A19.25 19.25 0 0 1 4.297 29.5625Z" /></svg>
  </svg>
</div>`

/** The sun rises, becomes the mark of the menu, and the page comes after it. */
function arrive(phone: boolean, tablet: boolean) {
  const [hero, menu, mark] = ['#top', 'nav', 'nav img'].map((name) => document.querySelector(name))
  if (!hero || !menu || !mark) return
  const part = (name: string) => hero.querySelector<HTMLElement>(`[data-hero=${name}]`)
  document.body.insertAdjacentHTML('beforeend', SPLASH)
  const scene = document.querySelector('.splash-scene')
  const sun = document.querySelector('.splash-sun')
  const [disc, reflection] = all('.splash-sun path')
  const clean = () => scene?.remove()
  if (!sun) return clean

  const to = mark.getBoundingClientRect()
  const from = sun.getBoundingClientRect()
  const picture = part('window')?.querySelector('img') ?? null
  const planet = hero.querySelector('.horizon-curve')
  const timeline = gsap.timeline()

  timeline
    .from(part('sky'), { opacity: 0, duration: 1.8, ease: ARRIVE }, 0.3)
    .fromTo(
      '.splash-glow',
      { scale: 0.25, opacity: 0 },
      { scale: 1, opacity: 0.35, duration: 0.9, ease: ARRIVE },
      0.3,
    )
    .to(
      '.splash-glow',
      { scaleX: 0.85, scaleY: 1.15, opacity: 0.2, duration: 0.9, ease: ARRIVE },
      1.2,
    )
    .to('.splash-glow', { opacity: 0, duration: 0.85, ease: TRAVEL }, 2.1)
    .fromTo(
      '.splash-line',
      { scaleX: 0.06, opacity: 0.5 },
      { scaleX: 1, opacity: 0.8, duration: 0.9, ease: ARRIVE },
      0.3,
    )
    .to('.splash-line', { scaleX: 1.2, opacity: 0, duration: 0.9, ease: ARRIVE }, 1.2)
    .from(disc ?? [], { y: 26.2, duration: 1, ease: ARRIVE }, 0.3)
    .from(reflection ?? [], { y: -12, duration: 1, ease: ARRIVE }, 0.3)
    .to(
      sun,
      {
        // from where the style sheet centers it
        x: `+=${to.left + to.width / 2 - (from.left + from.width / 2)}`,
        y: `+=${to.top + to.height / 2 - (from.top + from.height / 2)}`,
        scale: to.width / from.width,
        duration: 0.85,
        ease: TRAVEL,
      },
      2,
    )
    .from(menu, { opacity: 0, duration: 0.5, ease: ARRIVE }, 2.3)
    .set(mark, { opacity: 0 }, 0)
    .set(mark, { opacity: 1 }, 2.85)
    .call(clean, undefined, 2.95)
    .from(planet, { y: phone ? 210 : tablet ? 380 : 230, duration: 1.6, ease: ARRIVE }, 2.3)
    .from(planet, { opacity: 0, duration: 0.4 }, 2.3)

  write(timeline, part('title'), 2.45, {
    type: 'chars',
    y: phone ? 90 : tablet ? 160 : 220,
    blur: phone ? 10 : 14,
    seconds: 1.6,
  })
  write(timeline, part('tagline'), 2.9)
  rise(timeline, all('nav a:not(:first-child)'), 2.9, { y: -10, duration: 0.6, stagger: 0.07 })
  timeline
    .from(picture, { y: phone ? 340 : 420, scale: 0.94, duration: 1.45, ease: ARRIVE }, 2.95)
    .from(picture, { opacity: 0, duration: 0.55, ease: ARRIVE }, 2.95)
  rise(timeline, hero.querySelector('.download-button')?.parentElement ?? [], 3.8, { y: 36 })

  if (phone && picture) {
    // the window is wider than the phone: it shows its document, then its diagram
    const end = Math.min(560, picture.offsetWidth + 28 - window.innerWidth)
    timeline
      .to(picture, { x: -Math.min(205, end), duration: 1.1, ease: TRAVEL }, 4.6)
      .to(picture, { x: -end, duration: 1.1, ease: TRAVEL }, 6)
  }
  // back in the middle of the page, or at one of its sections: no one waits for the splash
  if (window.scrollY > 100 || window.location.hash) timeline.progress(1)

  return clean
}

/** The page goes up faster than the title and the window, which set behind the planet. */
function setBehindThePlanet(phone: boolean, tablet: boolean) {
  const distances = {
    tagline: phone ? 200 : tablet ? 300 : 340,
    title: phone ? 170 : tablet ? 250 : 280,
    window: phone ? 90 : tablet ? 130 : 140,
  }
  const timeline = gsap.timeline({
    defaults: { ease: 'none', duration: 1 },
    scrollTrigger: { trigger: '#top', start: 'top top', end: 'bottom top', scrub: true },
  })
  for (const [name, y] of Object.entries(distances)) timeline.to(`[data-hero=${name}]`, { y }, 0)
}

function sections(phone: boolean, desktop: boolean) {
  const cleaners: (undefined | (() => void))[] = []
  const heading = (id: string) => document.querySelector(`#${id} h2`)
  const [canvas, addBox, diagram, article, archMd, live] = [
    'canvas',
    'add-box',
    'diagram',
    'article',
    'arch-md',
    'live',
  ].map((id) => document.getElementById(id))

  if (phone) {
    for (const id of ['app', 'document', 'features']) write(onSight(heading(id)), heading(id), 0)
    for (const step of all('#app li, #document li')) rise(onSight(step), step, 0, { y: 28 })
    const card = { y: 70, scale: 0.97, duration: 1.1 }

    const adding = onSight(addBox ?? null)
    rise(adding, addBox ?? [], 0, card)
    cleaners.push(appearInRows(adding, addBox?.querySelector('img') ?? null, 0.5, 12, 0.07))

    const drawing = onSight(diagram ?? null)
    rise(drawing, diagram ?? [], 0, card)
    drawDiagram(drawing, 0.7)

    const reading = onSight(archMd ?? null)
    rise(reading, archMd ?? [], 0, card)
    cleaners.push(appearInRows(reading, archMd?.querySelector('img') ?? null, 0.5, 16, 0.13))

    const panning = onSight(live ?? null)
    const strip = live?.querySelector('img')
    rise(panning, live ?? [], 0, card)
    if (live && strip)
      panning.from(
        strip,
        { x: () => strip.offsetWidth - live.clientWidth, duration: 1.6, ease: TRAVEL },
        0.5,
      )
  } else {
    const picture = { y: 110, scale: 0.95, duration: 1.2 }

    const building = onSight(document.getElementById('app'), 'top 60%')
    write(building, heading('app'), 0)
    all('#app li').forEach((step, index) => {
      rise(building, step, [0.3, 1.3, 2.4][index] ?? 0, { y: 28 })
    })
    rise(building, canvas ?? [], 0.3, picture)
    rise(building, addBox ?? [], 0.9, { y: 14, scale: 0.92, duration: 0.5 })
    drawDiagram(building, 1.3)

    const reading = onSight(document.getElementById('document'), 'top 60%')
    write(reading, heading('document'), 0)
    all('#document li').forEach((step, index) => {
      rise(reading, step, 0.3 + index * 0.9, { y: 28 })
    })
    rise(reading, article ?? [], 0.3, picture)
    cleaners.push(appearInRows(reading, article?.querySelector('img') ?? null, 0.8, 18, 0.13))

    write(onSight(heading('features')), heading('features'), 0)
  }

  // what each card shows, after the card itself
  const shows: Record<string, (timeline: Timeline, card: HTMLElement, at: number) => void> = {
    code: (timeline, card, at) =>
      rise(timeline, all('li', card), at + 0.6, { x: -16, duration: 0.6, stagger: 0.09 }),
    offline: (timeline, card, at) =>
      rise(timeline, all('img', card), at + 0.5, { y: 60, scale: 0.8, duration: 1.1 }),
    kit: (timeline, card, at) =>
      rise(timeline, all('.tile', card), at + 0.55, {
        scale: 0.5,
        duration: 0.55,
        stagger: 0.04,
        ease: POP,
      }),
    tidy: (timeline, card, at) => {
      // PostgreSQL was moved by hand: only the others go to their place
      const from = { duration: 0.9, ease: TRAVEL }
      timeline
        .from(
          all('[data-name=Redis]', card),
          { ...from, x: desktop ? 55 : -100, y: desktop ? -62 : -86 },
          at + 1,
        )
        .from(all('[data-name=Stripe]', card), { ...from, x: 41, y: 60 }, at + 1.1)
      rise(timeline, all('.group, .line, .label', card), at + 1.75, {
        duration: 0.6,
        stagger: 0.03,
      })
    },
    export: (timeline, card, at) => {
      timeline.from(
        all('.bg-night-sky', card),
        { opacity: 0, duration: 0.98, ease: ARRIVE },
        at + 1.1,
      )
    },
    draw: (timeline, card, at) => {
      const [circle, arrow, words] = all('.mark', card)
      rise(timeline, circle ?? [], at + 0.95, { scale: 0.8, duration: 0.7 })
      rise(timeline, arrow ?? [], at + 1.45, { duration: 0.6 })
      rise(timeline, words ?? [], at + 1.75, { y: 9, duration: 0.6 })
    },
  }
  all('#features article').forEach((card, index) => {
    const at = phone ? 0 : (index % 2) * 0.13
    const timeline = onSight(card, 'top 80%')
    rise(timeline, card, at, { y: phone ? 70 : desktop ? 90 : 80, scale: 0.97, duration: 1.1 })
    shows[card.id]?.(timeline, card, at)
  })

  const closing = document.querySelector('footer')
  const end = onSight(closing, 'top 60%')
  end.from('footer .horizon-curve', { y: phone ? 200 : 220, duration: 1.8, ease: ARRIVE }, 0)
  write(end, closing?.querySelector('h2') ?? null, 0.3)
  rise(end, closing?.querySelector('.download-button')?.parentElement ?? [], 1.2, { y: 36 })
  rise(end, '#links', 1.6, { y: 16, duration: 0.8 })
  return () => {
    for (const clean of cleaners) clean?.()
  }
}

/** Nothing moves for a person who asked for less motion: the page is complete without this file. */
export async function startMotion() {
  // the words are cut with their real font, but a slow one does not keep the page dark
  await Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, 800))])
  // before the movements: they read here how the page looks at the end
  document.documentElement.classList.remove('splash')
  let hasArrived = false
  gsap.matchMedia().add(
    {
      moves: '(prefers-reduced-motion: no-preference)',
      phone: '(prefers-reduced-motion: no-preference) and (width < 48rem)',
      desktop: '(prefers-reduced-motion: no-preference) and (width >= 64rem)',
    },
    ({ conditions }) => {
      const { moves, phone = false, desktop = false } = conditions ?? {}
      if (!moves) return
      // a turned tablet is another layout, not another visit
      const cleanHero = hasArrived ? undefined : arrive(phone, !phone && !desktop)
      hasArrived = true
      setBehindThePlanet(phone, !phone && !desktop)
      const cleanSections = sections(phone, desktop)
      return () => {
        cleanHero?.()
        cleanSections()
      }
    },
  )
}
