import { cn } from 'cn'
import { createContext, memo, useContext, useMemo, useRef, useState } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ItemId } from '@/ipc'
import { useDiagramStore } from '@/stores/diagram-store'
import { componentOf, MISSING } from '../links'
import { isOutside } from './address'
import { directions } from './directions'
import { OpenLink } from './open-link'
import { type LivePicture, Picture } from './picture'

/** The look of a document in the design: titles in white, the text behind them, 24 between the parts. */
const LOOK = [
  'space-y-1.5 text-muted-foreground wrap-anywhere',
  '[&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold [&_:is(h1,h2,h3,h4,h5,h6)]:text-foreground',
  '[&_h1]:text-2xl [&_h2]:text-base [&>:is(h1,h2):not(:first-child)]:mt-6',
  '[&>:is(h3,h4,h5,h6):not(:first-child)]:mt-4',
  '[&_strong]:font-semibold [&_strong]:text-foreground',
  '[&_:is(ul,ol)]:space-y-1.5 [&_:is(ul,ol)]:ps-5 [&_ul]:list-disc [&_ol]:list-decimal',
  '[&_li]:marker:text-tertiary-foreground [&_li_:is(ul,ol)]:mt-1.5',
  '[&_ul.contains-task-list]:list-none [&_ul.contains-task-list]:ps-0',
  '[&_li>input]:me-2 [&_li>input]:align-[-2px]',
  '[&_blockquote]:space-y-1.5 [&_blockquote]:border-s-2 [&_blockquote]:ps-3.5',
  '[&_hr]:my-6 [&_code]:font-mono [&_code]:text-xs [&_code]:text-foreground',
  '[&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_pre]:wrap-normal',
  '[&_:is(th,td)]:px-2 [&_:is(th,td)]:py-1.5 [&_:is(th,td)]:text-start',
  '[&_th]:font-medium [&_th]:text-tertiary-foreground [&_th]:text-xs',
  '[&_td:first-child]:font-medium [&_td:first-child]:text-foreground',
].join(' ')

interface PreviewProps {
  text: string
  live: LivePicture | null
  /** Shows a component on the canvas. */
  onShow: (id: ItemId) => void
  className?: string
}

type Around = {
  live: LivePicture | null
  /** The components of the diagram. `null` until it is there. */
  components: Set<ItemId> | null
  onOpen: (address: string, link: HTMLElement) => void
}

/** What links and pictures need. Through a context, a new diagram does not make each of them again. */
const AroundContext = createContext<Around>({ live: null, components: null, onOpen: () => {} })

const COMPONENTS: Components = {
  a: function Link({ href = '', children }) {
    const { components, onOpen } = useContext(AroundContext)
    const component = componentOf(href)
    if (component && components && !components.has(component)) {
      return (
        <span
          title={MISSING}
          className="underline decoration-destructive decoration-wavy underline-offset-2"
        >
          {children}
          <span className="sr-only"> ({MISSING})</span>
        </span>
      )
    }
    if (!component && !isOutside(href)) return <span title={href}>{children}</span>
    return (
      // not a real link: the window of the app must never go to another page. A button would not break between lines
      // biome-ignore lint/a11y/useSemanticElements: see above
      <span
        role="link"
        tabIndex={0}
        title={component ? 'Show on the canvas' : href}
        data-component={component ?? undefined}
        onClick={({ currentTarget }) => onOpen(href, currentTarget)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return
          // or the same key also presses the first button of the question
          event.preventDefault()
          onOpen(href, event.currentTarget)
        }}
        className="cursor-pointer rounded-sm text-foreground underline underline-offset-2 outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
      >
        {children}
      </span>
    )
  },
  img: function Image({ src, alt = '' }) {
    const { live } = useContext(AroundContext)
    return <Picture address={typeof src === 'string' ? src : ''} alt={alt} live={live} />
  },
  table: ({ children }) => (
    <div className="overflow-x-auto">
      <table className="w-full">{children}</table>
    </div>
  ),
}

/** The document as GitHub shows it. HTML is left out, so nothing in the text can run. */
export function Preview({ text, live, onShow, className }: PreviewProps) {
  const diagram = useDiagramStore((state) => state.diagram)
  const [address, setAddress] = useState<string | null>(null)
  const opener = useRef<HTMLElement>(null)
  const around = useMemo<Around>(
    () => ({
      live,
      components: diagram && new Set(diagram.components?.map(({ id }) => id)),
      onOpen: (next, link) => {
        const component = componentOf(next)
        if (component) return onShow(component)
        opener.current = link
        setAddress(next)
      },
    }),
    [live, diagram, onShow],
  )

  return (
    <AroundContext value={around}>
      <Text text={text} className={className} />
      {address ? (
        <OpenLink
          address={address}
          onClose={() => setAddress(null)}
          onClosed={() => opener.current?.focus()}
        />
      ) : null}
    </AroundContext>
  )
}

const Text = memo(function Text({ text, className }: Pick<PreviewProps, 'text' | 'className'>) {
  return (
    <div className={cn(LOOK, className)}>
      <Markdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[directions]}
        skipHtml
        // each address is checked where it is used
        urlTransform={(url) => url}
        components={COMPONENTS}
      >
        {text}
      </Markdown>
    </div>
  )
})
