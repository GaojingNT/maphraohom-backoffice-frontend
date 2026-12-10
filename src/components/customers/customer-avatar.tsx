// A customer's profile photo as a circle, or the first letter of their name
// when there is none.
export default function CustomerAvatar({
  name,
  image,
  size = 40,
}: {
  name: string;
  image?: string | null;
  size?: number;
}) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- served by the API's file proxy
      <img
        src={image}
        alt={`รูปของ ${name}`}
        className="flex-none rounded-full border border-line object-cover"
        style={style}
      />
    );
  }
  return (
    <span
      aria-hidden
      className="grid flex-none place-items-center rounded-full bg-sand-100 font-bold text-sand-700"
      style={style}
    >
      {Array.from(name.trim())[0] ?? "?"}
    </span>
  );
}
