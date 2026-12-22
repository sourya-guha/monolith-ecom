import { getNavCategories } from '../lib/categories';
import HeaderClient from './HeaderClient';

export default async function Header() {
  const categories = await getNavCategories();
  return <HeaderClient categories={categories} />;
}
