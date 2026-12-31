// What the Worker is given by cloudflare.config.ts. Only the parts of `env` the site reads are typed here.
declare module 'cloudflare:workers' {
  /** The Worker's own cache of its responses (Workers Cache) */
  export const cache: {
    purge(options: { tags: string[] }): Promise<{ success: boolean; errors: { message: string }[] }>
  }

  export const env: {
    /** The D1 database holding the posts table */
    DB: import('drizzle-orm/d1').AnyD1Database
    /** The R2 bucket the guides' images are copied to */
    BUCKET: {
      head(key: string): Promise<object | null>
      put(key: string, body: Uint8Array, options: { httpMetadata: { contentType: string; cacheControl: string } }): Promise<unknown>
    }
    /** Where the bucket's files are served from */
    R2_PUBLIC_URL?: string
  }
}
