// On-demand ISR: ask the Next.js frontend to re-render pages after catalog changes.
// Fire-and-forget; does nothing unless REVALIDATE_SECRET and FRONTEND_URL are set.

function revalidateFrontend(paths = []) {
  const secret = process.env.REVALIDATE_SECRET;
  const base = process.env.FRONTEND_URL;
  const list = [...new Set(paths.filter((p) => typeof p === 'string' && p.startsWith('/')))];
  if (!secret || !base || !list.length || typeof fetch !== 'function') return false;
  fetch(`${base.replace(/\/+$/, '')}/api/revalidate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-revalidate-secret': secret },
    body: JSON.stringify({ paths: list }),
    signal: AbortSignal.timeout(5000),
  })
    .then((res) => { if (!res.ok) console.warn(`[revalidate] frontend answered ${res.status}`); })
    .catch((err) => console.warn('[revalidate] failed:', err.message));
  return true;
}

module.exports = { revalidateFrontend };
