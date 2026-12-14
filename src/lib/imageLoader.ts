// Next's image component calls this for every width it wants. Product photos live on Wix, which resizes and converts them
// itself, so they never go through Vercel's image optimiser: its free allowance ran out and photos stopped loading.
// Everything else (the site's own files) is served as it is.

const WIX_HOST = "static.wixstatic.com";
// /media/<id>, optionally followed by a resize Wix has already applied.
const MEDIA_PATH = /^\/media\/([^/]+)(?:\/v1\/(fit|fill)\/([^/]+)\/([^/]+))?$/;
const RESIZABLE = /\.(jpe?g|png|webp)$/i;

export default function imageLoader({ src, width, quality }: { src: string; width: number; quality?: number }): string {
  let url: URL;
  try {
    url = new URL(src);
  } catch {
    return src;
  }
  if (url.protocol !== "https:" || url.hostname !== WIX_HOST) return src;

  const [, id, mode, params, filename] = url.pathname.match(MEDIA_PATH) ?? [];
  const type = id && (filename ?? id).match(RESIZABLE)?.[1];
  if (!type) return src;

  // A tall box, so that the width alone decides the size and the photo keeps its shape.
  let resize = `fit/w_${width},h_${width * 4}`;
  if (mode === "fill") {
    const size = params.match(/^w_(\d+),h_(\d+)/);
    if (!size) return src;
    resize = `fill/w_${width},h_${Math.round((width * Number(size[2])) / Number(size[1]))},al_c`;
  }
  return `https://${WIX_HOST}/media/${id}/v1/${resize},q_${quality ?? 75},enc_auto/image.${type}`;
}
