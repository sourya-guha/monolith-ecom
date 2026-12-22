'use client';

import Image from 'next/image';
import { useState } from 'react';

export default function ProductGallery({ images, title }: { images: string[]; title: string }) {
  const [active, setActive] = useState(0);
  const main = images[active] || images[0];
  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-2xl border border-teal-deep/10 bg-white shadow-soft">
        {main ? (
          <Image src={main} alt={title} fill priority sizes="(min-width:1024px) 40vw, 100vw" className="object-contain p-6" unoptimized />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-ink-soft">No image</div>
        )}
      </div>
      {images.length > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Product images">
          {images.map((src, i) => (
            <li key={src + i} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(i)}
                aria-label={`Show image ${i + 1} of ${images.length}`}
                aria-pressed={i === active}
                className={`relative block h-16 w-16 overflow-hidden rounded-xl border-2 bg-white ${i === active ? 'border-teal-deep' : 'border-transparent hover:border-teal-deep/30'}`}
              >
                <Image src={src} alt="" fill sizes="64px" className="object-contain p-1" unoptimized />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
