import { getRssString } from '@astrojs/rss';
import { client } from './sanity';
import { PUBLIC_POST_GROQ_FILTER, isPostPubliclyDistributed, type Post } from './posts';
import { getPostUrl } from './routes.js';
import { publicContentResponse, publicContentUnavailable } from './public-content-response';

export const RSS_ITEM_LIMIT = 50;
export const RSS_SHARED_MAX_AGE = 300;
export const RSS_SITE = 'https://www.retro-gamers.it';
type Language = 'it' | 'en';

// Same published, tokenless CDN client and public-distribution rule as archives.
// A slim projection avoids downloading Portable Text, images and relations.
export const RSS_QUERY = `*[
  _type == "article" && defined(slug.current) &&
  ${PUBLIC_POST_GROQ_FILTER} && !(_id in path("drafts.**")) &&
  coalesce(language, "it") == $language &&
  defined(publishedAt) && dateTime(publishedAt) <= dateTime(now())
] | order(publishedAt desc, _id asc)[0...$limit]{
  _id, title, "slug": slug.current, type, language, isPublic,
  publishedAt, excerpt, cardExcerpt, subtitle
}`;

// Text-only summaries: no embedded markup/scripts and no invalid XML controls.
const xmlText = (value: string) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
const summaryText = (value: string) => xmlText(value)
  .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
  .replace(/<[^>]*>/g, '').trim();
const escapeXml = (value: string) => xmlText(value).replace(/[<>&"']/g, character =>
  ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[character]!);

export function toRssItems(posts: Post[], language: Language, now = Date.now(), limit = RSS_ITEM_LIMIT) {
  const ids = new Set<string>();
  const urls = new Set<string>();
  return [...posts].sort((a, b) =>
    Date.parse(b.publishedAt || '') - Date.parse(a.publishedAt || '') || a._id.localeCompare(b._id)
  ).filter(post => {
    const published = Date.parse(post.publishedAt || '');
    if (!post._id || /^(drafts|versions)\./.test(post._id) || !post.slug || !post.title ||
        !isPostPubliclyDistributed(post) || (post.language || 'it') !== language ||
        !Number.isFinite(published) || published > now) return false;
    const url = getPostUrl(post);
    if (ids.has(post._id) || urls.has(url)) return false;
    ids.add(post._id); urls.add(url);
    return true;
  }).slice(0, limit).map(post => ({
    title: xmlText(post.title),
    link: new URL(getPostUrl(post), RSS_SITE).href,
    pubDate: new Date(post.publishedAt!),
    description: summaryText(post.cardExcerpt || post.excerpt || post.subtitle || post.title),
    // Document identity survives title/slug edits; never depends on _updatedAt.
    customData: `<guid isPermaLink="false">${escapeXml(`${RSS_SITE}/rss/articles/${post._id}`)}</guid>`,
  }));
}

export async function rssResponse(request: Request, language: Language) {
  try {
    const posts = await client.fetch<Post[]>(RSS_QUERY, { language, limit: RSS_ITEM_LIMIT });
    const path = language === 'en' ? '/en/rss.xml' : '/rss.xml';
    const xml = await getRssString({
      title: 'Retro-Gamers.it RSS',
      description: language === 'en'
        ? 'Articles, reviews, news and features from Retro-Gamers.it.'
        : 'Articoli, recensioni, news e speciali di Retro-Gamers.it.',
      site: `${RSS_SITE}${language === 'en' ? '/en/' : '/'}`,
      xmlns: { atom: 'http://www.w3.org/2005/Atom' },
      customData: `<language>${language}</language><atom:link href="${RSS_SITE}${path}" rel="self" type="application/rss+xml"/>`,
      items: toRssItems(posts, language),
    });
    return publicContentResponse(request, xml, 'application/rss+xml; charset=utf-8', RSS_SHARED_MAX_AGE);
  } catch {
    // An upstream outage must not become an empty, cacheable successful feed.
    return publicContentUnavailable();
  }
}
