/**
 * Where a guide is in its writing, as Notion's Status property names it. Only guides that are Done are shown on the site.
 * An object rather than a TypeScript `enum`, because Node runs the seed script with its type stripping, which cannot read `enum`.
 */
export const PostStatus = {
  NotStarted: 'Not started',
  InProgress: 'In progress',
  Done: 'Done'
} as const

export type PostStatus = (typeof PostStatus)[keyof typeof PostStatus]

/** Every status, in the order a guide moves through them */
export const postStatuses = Object.values(PostStatus) as [PostStatus, ...PostStatus[]]
