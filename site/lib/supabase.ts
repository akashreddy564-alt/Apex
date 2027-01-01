/** A picture kept on Apex's server, or null. */
export function pictureUrl(bucket: "avatars", path: string | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return base && path ? `${base.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${path}` : null;
}
