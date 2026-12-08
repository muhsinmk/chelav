import { CategoriesView } from "@/components/categories-view";
import { requirePageAuth } from "@/lib/auth";
import { getCategoriesData } from "@/lib/data";

export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  await requirePageAuth();
  const categories = await getCategoriesData();

  return <CategoriesView categories={categories} />;
}
