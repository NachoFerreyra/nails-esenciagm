import imageCompression from "browser-image-compression";
import { PORTFOLIO_BUCKET } from "./portfolio";
import { supabase } from "./supabase";

const inputTypes = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};
export const acceptedFormats = [
  ...new Set(Object.values(inputTypes)),
  ...Object.keys(inputTypes).map((extension) => `.${extension}`),
].join(",");
export const maxOriginalPhotoMB = 40;
const maxStoredPhotoBytes = 1.5 * 1024 * 1024;

async function preparePhoto(file) {
  const type = file.type || inputTypes[file.name.split(".").at(-1).toLowerCase()];
  if (!Object.values(inputTypes).includes(type)) {
    throw new Error("Elegí una imagen JPG, PNG, WebP o AVIF.");
  }
  if (file.size > maxOriginalPhotoMB * 1024 * 1024) {
    throw new Error(`La foto supera los ${maxOriginalPhotoMB} MB.`);
  }
  const source = file.type ? file : new File([file], file.name, {
    type, lastModified: file.lastModified,
  });

  // Some browsers decode WebP but return PNG when asked to encode it.
  for (const [fileType, extension] of [["image/webp", "webp"], ["image/jpeg", "jpg"]]) {
    const optimized = await imageCompression(source, {
      maxSizeMB: 0.75,
      maxWidthOrHeight: 1280,
      useWebWorker: false,
      fileType,
      initialQuality: 0.82,
    }).catch(() => null);
    if (optimized?.type === fileType && optimized.size > 0 && optimized.size <= maxStoredPhotoBytes) {
      return { optimized, extension };
    }
  }

  throw new Error("No pudimos procesar la foto. Probá exportarla como JPG y volver a subirla.");
}

export async function isPortfolioAdmin(userId, signal) {
  const query = supabase.from("nails_admin_users").select("user_id").eq("user_id", userId);
  const { data, error } = await (signal ? query.abortSignal(signal) : query).maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

export async function saveCategory(name, id) {
  const categories = supabase.from("nails_categories");
  const query = id ? categories.update({ name }).eq("id", id) : categories.insert({ name });
  const { data, error } = await query.select("id, name").single();
  if (error?.code === "23505") throw new Error("Ya existe una categoría con ese nombre.");
  if (error) throw new Error("No pudimos guardar la categoría. Actualizá el panel y volvé a intentar.");
  return data;
}

export async function deleteCategory(id, expectedPhotos) {
  const { data, error } = await supabase.rpc("nails_remove_category", {
    target_category: id,
    expected_photos: expectedPhotos,
  });
  if (error?.code === "40001") throw new Error("La categoría cambió. Revisá sus fotos antes de volver a confirmar.");
  if (error) throw new Error("No pudimos eliminar la categoría. Actualizá el panel y volvé a intentar.");
  return data;
}

export async function reorderPhotos(categoryId, previousOrder, newOrder) {
  const { error } = await supabase.rpc("nails_reorder_photos", {
    target_category: categoryId,
    previous_order: previousOrder,
    new_order: newOrder,
  });
  if (error?.code === "40001") throw new Error("Cambió la lista de fotos. Revisá el orden y volvé a intentar.");
  if (error) throw new Error("No pudimos guardar el orden de las fotos.");
}

export async function uploadPhoto(categoryId, file) {
  const { optimized, extension } = await preparePhoto(file);
  const path = `uploads/${crypto.randomUUID()}.${extension}`;
  const bucket = supabase.storage.from(PORTFOLIO_BUCKET);
  const { error: uploadError } = await bucket.upload(path, optimized, {
    contentType: optimized.type,
    cacheControl: "3600",
  });
  if (uploadError) {
    await removePhotoFiles([path]).catch(() => {});
    throw new Error("La carga del archivo falló.");
  }

  const { error } = await supabase.from("nails_photos").insert({
    category_id: categoryId,
    storage_path: path,
  });
  if (!error) return;

  // A lost response can follow a committed insert. Check before reporting a failure.
  const { data, error: readError } = await supabase
    .from("nails_photos")
    .select("id")
    .eq("storage_path", path)
    .maybeSingle();
  if (data) return;
  if (readError || !/^[A-Z0-9]{5}$/.test(error.code || "")) {
    throw new Error("No pudimos confirmar la publicación. Revisá la galería antes de repetir la carga.");
  }

  await removePhotoFiles([path]).catch(() => {});
  throw new Error("Se subió el archivo, pero falló la publicación.");
}

export async function unpublishPhoto(id) {
  const { error } = await supabase.from("nails_photos").delete().eq("id", id).select("id").maybeSingle();
  if (error) throw new Error("No pudimos confirmar que la foto se haya quitado de la galería.");
}

export async function removePhotoFiles(paths) {
  for (let index = 0; index < paths.length; index += 100) {
    const { error } = await supabase.storage.from(PORTFOLIO_BUCKET).remove(paths.slice(index, index + 100));
    if (error) throw new Error("El contenido ya no aparece en la galería. Queda pendiente limpiar el almacenamiento.");
  }
}
