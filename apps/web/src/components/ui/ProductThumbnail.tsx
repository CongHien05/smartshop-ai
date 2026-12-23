"use client";

type ProductThumbnailProps = {
  name: string;
  thumbnailUrl: string | null;
  initialClassName?: string;
};

export default function ProductThumbnail({ name, thumbnailUrl, initialClassName = 'text-5xl' }: ProductThumbnailProps) {
  return (
    <span className="relative flex h-full w-full items-center justify-center overflow-hidden">
      <span className={`${initialClassName} font-black text-indigo-200 select-none`} aria-hidden="true">
        {name.charAt(0)}
      </span>
      {thumbnailUrl && (
        // Signed storage URLs should be loaded directly; keep the initial visible if the URL expires.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={thumbnailUrl}
          src={thumbnailUrl}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
          onError={event => { event.currentTarget.style.display = 'none'; }}
        />
      )}
    </span>
  );
}
