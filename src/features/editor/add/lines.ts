/** The line that is not an icon. The space keeps it apart from the keys of the kit. */
export const GENERIC = 'add generic'

/** The name of a line for cmdk. The results of a new text are new lines, or a screen reader would keep the old choice. */
export const lineOf = (line: string, searched: string) => `${line} for ${searched}`
