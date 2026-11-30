import type { ShowcaseBackground } from '@/lib/types';

export function ShowcaseBackgroundLayer({ background }: { background: ShowcaseBackground | null }) {
  if (!background) return null;

  const { image_data_url, opacity, x, y, rotation, scale, fit } = background;

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <img
        src={image_data_url}
        alt=""
        draggable={false}
        className="block h-full w-full"
        style={{
          objectFit: fit,
          opacity: opacity / 100,
          transform: `translate(${x}%, ${y}%) rotate(${rotation}deg) scale(${scale / 100})`,
        }}
      />
    </div>
  );
}
