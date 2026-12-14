import { defineCloudflareConfig } from '@opennextjs/cloudflare'
import staticAssetsIncrementalCache from '@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache'

// Alle pagina's zijn statisch (getStaticProps zonder revalidate): de voorgerenderde
// pagina's komen uit de Workers-assets, dus geen R2-bucket of KV nodig.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
})
