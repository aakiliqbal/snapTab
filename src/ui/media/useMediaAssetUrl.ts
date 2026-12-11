import { useEffect, useState } from "react";
import { getMediaAsset } from "../../infrastructure/mediaStore";

type ResolvedAssetUrl = {
  mediaId: string;
  url: string;
};

/**
 * Resolves a stored media asset to an object URL. The fallback keeps legacy
 * inline data URLs readable until migration has finished.
 */
export function useMediaAssetUrl(mediaId: string | null | undefined, fallbackUrl?: string | null): string | null {
  const [resolved, setResolved] = useState<ResolvedAssetUrl | null>(null);

  useEffect(() => {
    if (!mediaId) {
      setResolved(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;

    getMediaAsset(mediaId)
      .then((asset) => {
        if (!asset || cancelled) {
          return;
        }

        objectUrl = URL.createObjectURL(asset.blob);
        setResolved({ mediaId, url: objectUrl });
      })
      .catch(() => {
        if (!cancelled) {
          setResolved(null);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [mediaId]);

  const resolvedUrl = resolved && resolved.mediaId === mediaId ? resolved.url : null;
  return resolvedUrl ?? fallbackUrl ?? null;
}
