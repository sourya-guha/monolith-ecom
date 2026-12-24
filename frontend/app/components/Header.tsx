import { getNavTree } from '../lib/categories';
import HeaderClient from './HeaderClient';

export default async function Header() {
  const tree = await getNavTree();
  return <HeaderClient tree={tree} />;
}
