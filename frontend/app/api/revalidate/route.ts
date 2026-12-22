import { timingSafeEqual } from 'node:crypto';
import { revalidatePath } from 'next/cache';

// On-demand ISR, called by the backend after admin saves (backend/services/revalidate.js).
// Body: { paths?: string[] } — defaults to the home page.

function validSecret(given: string | null): boolean {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(secret);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  if (!validSecret(req.headers.get('x-revalidate-secret'))) {
    return Response.json({ message: 'Unauthorized' }, { status: 401 });
  }
  let paths: string[] = ['/'];
  try {
    const body = await req.json();
    if (Array.isArray(body?.paths)) paths = body.paths;
  } catch { /* empty body: default paths */ }
  const valid = [...new Set(paths)]
    .filter((p): p is string => typeof p === 'string' && /^\/[\w\-./%]*$/.test(p) && p.length <= 200)
    .slice(0, 50);
  if (!valid.length) return Response.json({ message: 'No valid paths', field: 'paths' }, { status: 400 });
  for (const p of valid) revalidatePath(p);
  return Response.json({ revalidated: valid, now: Date.now() });
}
