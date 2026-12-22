export default function ValueMetricChip({ value, label }: { value: number | null; label: string | null }) {
  if (value == null || !label) return null;
  return (
    <span className="inline-flex items-center rounded-full bg-mist px-3 py-1 text-xs font-medium text-teal-deep tabular-nums">
      ₹{Number.isInteger(value) ? value : value.toFixed(1)} {label.replace(/^₹\s*/, '')}
    </span>
  );
}
