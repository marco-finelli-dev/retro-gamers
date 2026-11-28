# Public RSS (RSS-RESTORE-01)

- Italian: `https://www.retro-gamers.it/rss.xml`
- English: `https://www.retro-gamers.it/en/rss.xml`
- SSR endpoints; no build/webhook needed per publication. The existing tokenless
  Sanity published CDN client and `PUBLIC_POST_GROQ_FILTER` are reused.
- All public `article` types use `getPostUrl`, including memories and hardware.
  Drafts, release versions, private documents, future dates, missing/invalid
  publication dates and duplicate IDs/URLs are excluded. Missing language is IT,
  consistent with existing archives. Missing dates are not replaced by edit dates.
- `RSS_ITEM_LIMIT` in `src/lib/rss.ts` controls the initial 50 items per language.
  GUIDs use immutable Sanity document identity, even after URL/title changes.
- Guest responses: `public, max-age=0, s-maxage=300, must-revalidate`; readers
  revalidate, shared caches retain at most five minutes without stale extensions.
  Publication is visible after CDN propagation plus this TTL and reader polling.
  Sanity's `now()` cache can add up to 120 seconds for scheduled visibility.
  Credentialed requests remain `private, no-store`; feeds never read identity.
  Sanity failure returns 503/no-store/Retry-After:60, not an empty successful feed.

## Historical compatibility

Git history (`c70eba9`, `ce6ef5f`) and the pre-fix production responses establish
`/feed/`, `/en/feed/`, `/comments/feed/`, and `/*/feed/` legacy redirects to HTML.
This includes news, recensione, guida, speciale, intervista, sviluppatore and
publisher feeds. These now permanently redirect directly to the respective
language's **site-wide editorial** feed; old per-item/category/comment streams
are not recreated as separate feeds. `/feed.xml` and `/en/feed.xml` previously
returned 404: added as compatibility aliases, not claimed as proven subscriptions.
WordPress root `?feed=rss|rss2|rdf|atom` aliases also resolve to RSS 2.0 (previously
HTML); no claim that a particular reader used them. Vercel rules precede legacy
category/author/singular route redirects; Astro handles aliases locally too.
Existing subscribers may receive recent entries again: original WordPress GUIDs
are not available in this repository, so exact historical deduplication cannot
be guaranteed.

## Validation

`node --test tests/rss.test.mjs`, full `node --test tests/*.test.mjs`,
`npm run build`, `git diff --check`. Regression fixtures simulate publication,
withdrawal and edits without writing CMS data; these are not real production
publication tests. Verify both public XML feeds, aliases, RSS autodiscovery and
footer links after the normal Git deployment. No Supabase or Auth change.
