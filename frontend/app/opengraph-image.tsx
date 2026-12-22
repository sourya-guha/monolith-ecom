import { ImageResponse } from 'next/og';

export const alt = 'Sanavia — the healthy way to choose';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: 96,
          background: '#FAF7F2',
          borderLeft: '24px solid #5E8C6A',
        }}
      >
        <div style={{ fontSize: 120, fontWeight: 700, color: '#5E8C6A' }}>Sanavia</div>
        <div style={{ marginTop: 16, fontSize: 48, color: '#2B3A33' }}>The healthy way to choose</div>
        <div style={{ marginTop: 32, fontSize: 30, color: '#6B7A72' }}>
          Health &amp; wellbeing products, scored and priced across trusted Indian stores
        </div>
      </div>
    ),
    size,
  );
}
