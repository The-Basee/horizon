// The only way to reach the Rust side. bindings.ts is generated: run `pnpm generate:bindings` after a command changes.
import type { AppError } from './bindings'

export { getCurrentWindow } from '@tauri-apps/api/window'

export {
  type AgentSetup,
  type AppError,
  type AppInfo,
  type AssetData,
  type AssetKey,
  type Backup,
  type BatchResult,
  type Change,
  type Choices,
  type CloudPack,
  type Component,
  type ComponentPatch,
  type ComponentsTable,
  type Connection,
  type ConnectionPatch,
  type Copied,
  type CopiedAsset,
  commands,
  type Diagram,
  type DiagramChanged,
  type DiagramView,
  type Direction,
  type Document,
  type DocumentChanged,
  type Drawn,
  type DroppedFile,
  type Exported,
  events,
  type FileProblem,
  type FilesDragged,
  type FolderState,
  type Format,
  type Group,
  type GroupPatch,
  type HistoryStep,
  type ImportedAsset,
  type ImportProgress,
  type ItemId,
  type Keep,
  type KitHit,
  type KitIcon,
  type KitList,
  type KitPack,
  type Mark,
  type Operation,
  type Placed,
  type Point,
  type ProjectImage,
  type ProjectSummary,
  type Refused,
  type SavedLayout,
  type Template,
  type View,
  type ZipReport,
} from './bindings'

/** Whether a command refused, with a `code` to test and a `message` to show. */
export function isAppError(error: unknown): error is AppError {
  return typeof error === 'object' && error !== null && 'code' in error && 'message' in error
}

/** What to show a person about any error. A refused batch says why in its first problem. */
export function errorMessage(error: unknown): string {
  if (!isAppError(error)) return 'something went wrong: try again'
  return error.problems?.[0]?.message ?? error.message
}
