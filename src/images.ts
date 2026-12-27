// Only the optional single-file build supplies this table. The hosted
// version keeps cacheable WebP files relative to the Vite base path.
const embedded: Record<string, string> | undefined = import.meta.env.OFFLINE_IMAGES;

export function imageUrl(folder: "catalog" | "studio" | "materials", name: string) {
  const path = `${folder}/${name}.webp`;
  return embedded?.[path] ?? import.meta.env.BASE_URL + path;
}
