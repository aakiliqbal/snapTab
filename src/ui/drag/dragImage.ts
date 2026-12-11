const TRANSPARENT_PIXEL_DATA_URL =
  "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==";

let transparentDragImage: HTMLImageElement | null =
  typeof Image !== "undefined" ? createTransparentDragImage() : null;

export function hideNativeDragImage(dataTransfer: DataTransfer) {
  if (typeof Image === "undefined") {
    return;
  }

  transparentDragImage ??= createTransparentDragImage();
  dataTransfer.setDragImage(transparentDragImage, 0, 0);
}

function createTransparentDragImage() {
  const image = new Image();
  image.src = TRANSPARENT_PIXEL_DATA_URL;
  return image;
}
