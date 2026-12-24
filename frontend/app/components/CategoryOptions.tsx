// <option>s for category pickers: types only, under their group's heading (FR-47).
// Products belong to types, so a group can never be picked.

export interface PickerCategory {
  _id?: string;
  name: string;
  slug: string;
  parentId?: string | null;
  kind?: 'group' | 'type' | string;
  order?: number;
}

export interface TypeSection<T> { label: string | null; items: T[] }

/** Groups (in the given order) with their types; types without a group come last under `label: null`. */
export function groupTypes<T extends PickerCategory>(cats: T[]): TypeSection<T>[] {
  const groups = cats.filter((c) => c.kind === 'group');
  const types = cats.filter((c) => c.kind !== 'group');
  const groupIds = new Set(groups.map((g) => String(g._id)));
  const sections: TypeSection<T>[] = groups
    .map((g) => ({ label: g.name, items: types.filter((t) => t.parentId && String(t.parentId) === String(g._id)) }))
    .filter((s) => s.items.length);
  const loose = types.filter((t) => !t.parentId || !groupIds.has(String(t.parentId)));
  if (loose.length) sections.push({ label: null, items: loose });
  return sections;
}

/** `valueKey` chooses what the option submits: the slug (finder) or the id (admin). */
export default function CategoryOptions<T extends PickerCategory>({ categories, valueKey }: { categories: T[]; valueKey: '_id' | 'slug' }) {
  const sections = groupTypes(categories);
  const opts = (items: T[]) => items.map((c) => {
    const value = String(c[valueKey] ?? '');
    return <option key={value} value={value}>{c.name}</option>;
  });
  // Only ungrouped types (database not seeded with the tree): a plain list, as before.
  if (sections.length === 1 && sections[0].label === null) return <>{opts(sections[0].items)}</>;
  return (
    <>
      {sections.map((s) => (
        <optgroup key={s.label ?? '_other'} label={s.label ?? 'Other'}>{opts(s.items)}</optgroup>
      ))}
    </>
  );
}
