import { plain, supabase } from "./supabase";

/** Shrinks a picture on this device. Drawing it again also drops where it was taken. */
async function shrink(file: File, widest: number, square: boolean): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(image.width, image.height);
  const [sw, sh] = square ? [side, side] : [image.width, image.height];
  const scale = Math.min(1, widest / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#f5f1e8";
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, (image.width - sw) / 2, (image.height - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("empty"))), "image/jpeg", 0.84));
}

export async function putClubPicture(club: string, file: File, kind: "logo" | "cover"): Promise<{ path: string } | { problem: string }> {
  let blob: Blob;
  try {
    blob = await shrink(file, kind === "logo" ? 512 : 2000, kind === "logo");
  } catch {
    return { problem: "That picture can’t be opened here. Try a JPEG or PNG." };
  }
  const path = `${club}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase().storage.from("club-images").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
  return error ? { problem: plain(error) } : { path };
}

/** A club goes when its last member does, and then nobody may remove its pictures. */
export async function dropPicturesOfLast(clubs: { role: string | null; members: number | null; logo_path: string | null; cover_path: string | null }[]) {
  for (const c of clubs)
    if (c.role === "owner" && c.members === 1) {
      await dropClubPicture(c.logo_path);
      await dropClubPicture(c.cover_path);
    }
}

export async function dropClubPicture(path: string | null) {
  if (path) await supabase().storage.from("club-images").remove([path]);
}
