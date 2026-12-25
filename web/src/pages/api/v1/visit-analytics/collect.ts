import type { APIRoute } from 'astro';
import { forwardAnalytics } from '../../../../utils/visit-analytics-ingress';

export const prerender = false;
export const POST: APIRoute = async ({ request, clientAddress }) =>
 forwardAnalytics(request, clientAddress, process.env);
