/** WordPress compatibility: section/item feeds now follow the editorial feed.
 * Comment feeds are not recreated; historical /comments/feed/ follows articles.
 */
export function getLegacyRssDestination(url: URL): string | null {
  const path = url.pathname;
  const root = /^\/(en\/)?$/.test(path);
  const legacyPath = /\/(?:feed\/?|feed\.xml)$/.test(path);
  const legacyQuery = root && ['rss', 'rss2', 'rdf', 'atom'].includes(url.searchParams.get('feed') || '');
  if (!legacyPath && !legacyQuery) return null;
  return path.startsWith('/en/') ? '/en/rss.xml' : '/rss.xml';
}
