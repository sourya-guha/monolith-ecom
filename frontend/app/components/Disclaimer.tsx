import { Info } from 'lucide-react';

const TEXT = {
  general: 'Information on Sanavia is for general guidance and is not medical advice. Consult a doctor for medical decisions.',
  supplement:
    'Supplements are not a substitute for a balanced diet. Check the label, and talk to a doctor or dietitian before starting one, especially if you are pregnant, on medication or have a health condition.',
  device:
    'Home health devices give readings for general monitoring and do not replace a clinical diagnosis. Discuss your readings with a doctor.',
} as const;

export type DisclaimerVariant = keyof typeof TEXT;

export default function Disclaimer({ variant = 'general' }: { variant?: DisclaimerVariant }) {
  return (
    <aside className="flex gap-3 rounded-2xl border border-teal-deep/10 bg-mist p-4 text-sm leading-relaxed text-ink-soft" role="note">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal-deep" aria-hidden="true" />
      <p>
        <strong className="font-semibold text-teal-deep">Not medical advice. </strong>
        {TEXT[variant]}
      </p>
    </aside>
  );
}

export function AffiliateDisclosure() {
  return (
    <p className="text-xs text-ink-soft">
      Sanavia earns a commission when you buy through links on this site, at no extra cost to you.
    </p>
  );
}
