export type WatchlistPostImage = { mime: "image/png" | "image/jpeg"; base64: string };
export type WatchlistPostAttachments = { images: WatchlistPostImage[]; includeGenerated: boolean };

export function readWatchlistPostAttachments(value: unknown): WatchlistPostAttachments | undefined {
  if (value === undefined) return undefined;
  const input = value as WatchlistPostAttachments | null;
  if (!input || typeof input.includeGenerated !== "boolean" || !Array.isArray(input.images) || input.images.length > 2) {
    throw Error("Invalid post image selection.");
  }
  const images = input.images.map(image => {
    if (!image || typeof image.base64 !== "string" || image.base64.length > 699052) throw Error("Invalid post image.");
    const bytes = Buffer.from(image.base64, "base64");
    const validMime = (image.mime === "image/png" && bytes.length >= 33 && bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a")
      || (image.mime === "image/jpeg" && bytes.length >= 5 && bytes.subarray(0, 3).toString("hex") === "ffd8ff" && bytes.subarray(-2).toString("hex") === "ffd9");
    if (!validMime || bytes.length > 524288 || bytes.toString("base64") !== image.base64) throw Error("Invalid post image.");
    return { mime: image.mime, base64: image.base64 };
  });
  return { images, includeGenerated: input.includeGenerated };
}

export function watchlistPostUploadFiles(symbol: string, selection?: WatchlistPostAttachments) {
  return (readWatchlistPostAttachments(selection)?.images ?? []).map((image, index) => ({
    filename: `${symbol}-upload-${index + 1}.${image.mime === "image/jpeg" ? "jpg" : "png"}`,
    bytes: Buffer.from(image.base64, "base64"),
    description: `Image ${index + 1}`,
  }));
}
