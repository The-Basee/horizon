import type { ReactNode } from 'react'

interface FieldProps {
  label: string
  /** The control that the label names. A list of choices uses `labelId` instead. */
  htmlFor?: string
  labelId?: string
  /** At the end of the line of the label. */
  detail?: ReactNode
  children: ReactNode
}

/** A label over its control, as every line of the panel. */
export function Field({ label, htmlFor, labelId, detail, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between gap-2 font-medium text-muted-foreground text-xs">
        {htmlFor ? (
          <label id={labelId} htmlFor={htmlFor}>
            {label}
          </label>
        ) : (
          <span id={labelId}>{label}</span>
        )}
        {detail}
      </div>
      {children}
    </div>
  )
}
