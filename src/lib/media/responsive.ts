// Smaller, modern-format variants for Cloudinary images. Other hosts have no resize endpoint, so their URL is left as is.
const WIDTHS = [160, 320, 480, 640, 960, 1280, 1920];
const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/?#]+\/image\/upload\/)([^?#]+)$/;
// A first path segment such as "w_200,c_fill" means the URL is already transformed: do not override it.
const TRANSFORM_SEGMENT = /^[a-z]{1,3}_[^/]+\//;

export function responsive(url: string, sizes = "100vw"): { src: string; srcSet?: string; sizes?: string } {
  const m = CLOUDINARY_UPLOAD.exec(url);
  if (!m || TRANSFORM_SEGMENT.test(m[2]) || /\.(svg|gif)$/i.test(m[2])) return { src: url };
  const at = (w: number) => `${m[1]}f_auto,q_auto,c_limit,w_${w}/${m[2]}`;
  return { src: at(1280), srcSet: WIDTHS.map((w) => `${at(w)} ${w}w`).join(", "), sizes };
}
