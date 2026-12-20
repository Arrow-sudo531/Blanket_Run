/** Describes a module that is planned but not built. */
export interface PlannedModule {
  title: string
  phase: number
  summary: string
  /** What is already there for it to use. */
  buildsOn: string
}
