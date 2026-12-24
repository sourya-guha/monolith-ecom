import { ImageResponse } from 'next/og';

// Home-screen icon for iPhone/iPad (and a PNG fallback for crawlers): the Sanavia logo mark.
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', background: '#1F4E4A' }}>
        <svg width="180" height="180" viewBox="0 0 40 40" fill="none">
          <path d="M12 26c0-8 5-13 15-13 0 9-4 15-11 15-1.6 0-3-.5-4-2z" fill="#8FBF9C" />
          <path d="M10.5 30c4-1 6-4 8-8s5-6 9.5-7" stroke="#FAF7F2" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="29" cy="14" r="2" fill="#F2A65A" />
        </svg>
      </div>
    ),
    size,
  );
}
