import { getSupabaseAdmin } from "@/lib/supabase/admin";

export interface CategorySummary {
  id: string;
  name: string;
  description: string | null;
}

export interface ProductSummary {
  id: string;
  name: string;
  description: string;
}

export interface VariantSummary {
  id: string;
  name: string;
  price: number;
  availableStock: number;
}

export interface ProductDetails {
  product: ProductSummary;
  variants: VariantSummary[];
}

export async function listActiveCategories(): Promise<CategorySummary[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("categories")
    .select("id, name, description")
    .eq("is_active", true)
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) throw new Error("Could not load product categories");
  return (data ?? []) as CategorySummary[];
}

export async function listActiveProducts(categoryId: string): Promise<ProductSummary[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("products")
    .select("id, name, description")
    .eq("category_id", categoryId)
    .eq("is_active", true)
    .order("name", { ascending: true });

  if (error) throw new Error("Could not load products");
  return (data ?? []) as ProductSummary[];
}

export async function getActiveProductDetails(productId: string): Promise<ProductDetails | null> {
  const supabase = getSupabaseAdmin();
  const { data: product, error: productError } = await supabase
    .from("products")
    .select("id, name, description, categories!inner(is_active)")
    .eq("id", productId)
    .eq("is_active", true)
    .eq("categories.is_active", true)
    .maybeSingle();

  if (productError) throw new Error("Could not load product details");
  if (!product) return null;

  const { data: variants, error: variantsError } = await supabase
    .from("product_variants")
    .select("id, name, price")
    .eq("product_id", productId)
    .eq("is_active", true)
    .order("price", { ascending: true });

  if (variantsError) throw new Error("Could not load product packages");

  const withStock = await Promise.all((variants ?? []).map(async (variant) => {
    const { count, error } = await supabase
      .from("product_stocks")
      .select("id", { count: "exact", head: true })
      .eq("variant_id", variant.id)
      .eq("status", "available");

    if (error) throw new Error("Could not load stock availability");
    return {
      id: variant.id as string,
      name: variant.name as string,
      price: Number(variant.price),
      availableStock: count ?? 0,
    };
  }));

  return {
    product: {
      id: product.id as string,
      name: product.name as string,
      description: product.description as string,
    },
    variants: withStock,
  };
}

export async function getActiveVariant(variantId: string): Promise<{
  id: string;
  name: string;
  productName: string;
  price: number;
  availableStock: number;
} | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("product_variants")
    .select("id, name, price, products!inner(name, is_active, categories!inner(is_active))")
    .eq("id", variantId)
    .eq("is_active", true)
    .eq("products.is_active", true)
    .eq("products.categories.is_active", true)
    .maybeSingle();

  if (error) throw new Error("Could not load product package");
  if (!data) return null;

  const { count, error: stockError } = await supabase
    .from("product_stocks")
    .select("id", { count: "exact", head: true })
    .eq("variant_id", variantId)
    .eq("status", "available");
  if (stockError) throw new Error("Could not load stock availability");

  const productData = data.products as unknown as { name: string };
  return {
    id: data.id as string,
    name: data.name as string,
    productName: productData.name,
    price: Number(data.price),
    availableStock: count ?? 0,
  };
}
