import { supabase } from "./supabase";

export const PORTFOLIO_BUCKET = "nails-portfolio";

async function listRows(table, columns, signal, orderBy = []) {
  const pageSize = 200;
  const rows = [];

  for (let cursor = 0; ; cursor += pageSize) {
    let request = supabase
      .from(table)
      .select(columns);
    for (const column of orderBy) request = request.order(column, { nullsFirst: false });
    request = request
      .order("created_at")
      .order("id")
      .range(cursor, cursor + pageSize - 1);
    const { data, error } = await (signal ? request.abortSignal(signal) : request);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

export async function getPortfolio(signal) {
  const [categories, photos] = await Promise.all([
    listRows("nails_categories", "id, name", signal),
    listRows("nails_photos", "id, category_id, storage_path", signal, ["sort_order"]),
  ]);
  const bucket = supabase.storage.from(PORTFOLIO_BUCKET);

  const photosByCategory = new Map();
  for (const { id, category_id, storage_path } of photos) {
    if (!photosByCategory.has(category_id)) photosByCategory.set(category_id, []);
    photosByCategory.get(category_id).push({
      id,
      categoryId: category_id,
      path: storage_path,
      src: bucket.getPublicUrl(storage_path).data.publicUrl,
    });
  }
  return {
    categories,
    photos: categories.flatMap(({ id }) => photosByCategory.get(id) ?? []),
  };
}
