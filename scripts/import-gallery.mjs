import { readFile, readdir } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { studioCategories } from "../src/data/studioInfo.js";

const {
  VITE_SUPABASE_URL: url,
  VITE_SUPABASE_PUBLISHABLE_KEY: key,
  NAILS_ADMIN_EMAIL: email,
  NAILS_ADMIN_PASSWORD: password,
} = process.env;

if (!url || !key || !email || !password) {
  throw new Error("Configurá la conexión y las credenciales de una cuenta del panel.");
}

const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const bucket = supabase.storage.from("nails-portfolio");
const root = new URL("../src/assets/gallery/", import.meta.url);

const { data: auth, error: loginError } = await supabase.auth.signInWithPassword({ email, password });
if (loginError) throw new Error("No se pudo iniciar sesión con la cuenta del panel.");
const { data: membership, error: membershipError } = await supabase
  .from("nails_admin_users")
  .select("user_id")
  .eq("user_id", auth.user.id)
  .maybeSingle();
if (membershipError || !membership) throw new Error("La cuenta no está autorizada para importar fotos.");

const { data: categories, error: categoriesError } = await supabase.from("nails_categories").select("id, name");
if (categoriesError) throw new Error(categoriesError.message);

let uploaded = 0;
let alreadyPresent = 0;

for (const category of studioCategories.filter(({ id }) => id !== "all")) {
  const existing = categories.find(({ name }) => name === category.label);
  if (!existing) throw new Error(`Falta la categoría inicial ${category.label}.`);

  const folder = new URL(`${category.id}/`, root);
  for (const filename of (await readdir(folder)).sort()) {
    if (!/^[a-z0-9-]+\.(jpg|png)$/.test(filename)) continue;
    const path = `originales/${filename}`;
    const { data: row, error: lookupError } = await supabase
      .from("nails_photos")
      .select("id, category_id")
      .eq("storage_path", path)
      .maybeSingle();
    if (lookupError) throw new Error(lookupError.message);
    if (row) {
      if (row.category_id !== existing.id) throw new Error(`${filename} ya figura en otra categoría.`);
      alreadyPresent += 1;
      continue;
    }

    const bytes = await readFile(new URL(filename, folder));
    const { error: uploadError } = await bucket.upload(path, bytes, {
      contentType: filename.endsWith(".png") ? "image/png" : "image/jpeg",
      cacheControl: "3600",
    });
    if (uploadError) {
      // Recover a previous import interrupted between the upload and the row insert.
      const { data: stored, error: downloadError } = await bucket.download(path);
      if (downloadError || !bytes.equals(Buffer.from(await stored.arrayBuffer()))) {
        throw new Error(`Falló la carga de ${filename}. ${uploadError.message}`);
      }
    }

    const { error: insertError } = await supabase.from("nails_photos").insert({
      category_id: existing.id,
      storage_path: path,
    });
    if (insertError) throw new Error(`Falló el registro de ${filename}. ${insertError.message}`);
    uploaded += 1;
  }
}

console.log(`Importación finalizada. ${uploaded} fotos incorporadas y ${alreadyPresent} ya registradas.`);
