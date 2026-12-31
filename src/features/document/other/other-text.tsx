import { Button } from '@/components/ui/button'
import { Dialog, DialogTrigger } from '@/components/ui/dialog'
import { useDocumentStore } from '../stores/document-store'
import { CompareDialog } from './compare-dialog'

interface OtherTextProps {
  /** The buttons are about to leave, and one of them has the focus. */
  onAnswered: () => void
}

/** Asks which text to keep, when something else saved the document while the person was typing. */
export function OtherText({ onAnswered }: OtherTextProps) {
  const { text, other, keepMine, takeOther } = useDocumentStore()
  const answer = async (choose: () => Promise<void>) => {
    await choose()
    onAnswered()
  }

  return (
    // always there, so that a screen reader says the text when it arrives
    <div role="status" className="shrink-0">
      {other ? (
        <div className="flex flex-wrap items-center gap-2 border-y bg-card px-7 py-2">
          <p className="w-full">This document changed outside the editor.</p>
          <Button variant="secondary" size="sm" onClick={() => answer(keepMine)}>
            Keep mine
          </Button>
          <Button variant="secondary" size="sm" onClick={() => answer(takeOther)}>
            Use the other
          </Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm">
                Compare
              </Button>
            </DialogTrigger>
            <CompareDialog mine={text ?? ''} other={other.markdown} />
          </Dialog>
        </div>
      ) : null}
    </div>
  )
}
