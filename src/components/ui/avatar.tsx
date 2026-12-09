import { UserRound } from "lucide-react";

// Round profile picture, or a person icon when there's none. Plain <img>
// like the app's other uploaded images (served by the /api/v1/files proxy).
export default function Avatar({
  src,
  size = 40,
  alt = "",
}: {
  src?: string | null;
  size?: number;
  alt?: string;
}) {
  return (
    <span
      className="inline-grid flex-none place-items-center overflow-hidden rounded-full bg-(--sand-100) text-(--sand-700)"
      style={{ width: size, height: size }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <UserRound size={Math.round(size * 0.55)} />
      )}
    </span>
  );
}
