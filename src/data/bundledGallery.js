import { studioCategories } from "./studioInfo";

const galleryModules = import.meta.glob(
  "/src/assets/gallery/**/*.{jpg,jpeg,png,webp,avif,JPG,JPEG,PNG,WEBP,AVIF}",
  { eager: true, import: "default" },
);

const categoryAliases = { semi: "semipermanente", softgel: "soft-gel", kapping: "kapping-gel" };

export const bundledGallery = {
  categories: studioCategories
    .filter(({ id }) => id !== "all")
    .map(({ id, label }) => ({ id, name: label })),
  photos: Object.entries(galleryModules).map(([path, src]) => {
    const folder = path.split("/").at(-2).toLowerCase().replace(/\s+/g, "-");
    return { id: path, src, categoryId: categoryAliases[folder] || folder };
  }),
};
