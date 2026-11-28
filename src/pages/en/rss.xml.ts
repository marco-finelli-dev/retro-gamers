import type { APIRoute } from 'astro';
import { rssResponse } from '../../lib/rss';
export const prerender = false;
export const GET: APIRoute = ({ request }) => rssResponse(request, 'en');
