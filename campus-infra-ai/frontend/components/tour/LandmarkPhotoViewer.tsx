import type { LocationPhoto } from "@/lib/constants";

interface LandmarkPhotoViewerProps {
  photo: LocationPhoto;
}

export default function LandmarkPhotoViewer({ photo }: LandmarkPhotoViewerProps) {
  return (
    <figure className="flex h-full w-full flex-col bg-slate-950">
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <img src={photo.src} alt={photo.alt} className="h-full w-full object-contain" />
      </div>
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-700 bg-slate-950 px-4 py-3 text-xs text-slate-200">
        <span>{photo.caption}</span>
        <span>
          {photo.creator ? `Photo by ${photo.creator}` : "Photo provided by user"}
          {photo.licenseName && photo.licenseUrl && (
            <>
              {" · "}
              <a
                href={photo.licenseUrl}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-white"
              >
                {photo.licenseName}
              </a>
            </>
          )}
          {photo.sourceUrl && (
            <>
              {" · "}
              <a
                href={photo.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-2 hover:text-white"
              >
                Wikimedia Commons source
              </a>
            </>
          )}
        </span>
      </figcaption>
    </figure>
  );
}
