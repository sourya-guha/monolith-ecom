import Link from 'next/link';

// Placeholder hero. T5.4 builds the real home page.
export default function HomePage() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-24 text-center sm:px-6">
      <h1 className="font-heading text-4xl font-semibold tracking-tight text-teal-deep sm:text-5xl">
        Find the right health product for you
      </h1>
      <p className="mx-auto mt-4 max-w-xl text-lg text-ink-soft">
        Scored, compared and priced across trusted Indian stores.
      </p>
      <Link
        href="/products"
        className="mt-8 inline-flex h-12 items-center rounded-xl bg-apricot px-6 font-semibold text-ink shadow-soft hover:brightness-95"
      >
        Open the finder
      </Link>
    </section>
  );
}
