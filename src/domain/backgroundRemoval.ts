const defaultTolerance = 40;

/**
 * Makes the background of an icon transparent.
 *
 * If the icon already has a transparent edge it is left alone. Otherwise the
 * average colour of the four corners is treated as the background, and every
 * pixel connected to the edge that is close to that colour becomes transparent.
 * Pixels just outside the tolerance get a partial alpha so the cut-out edge is
 * soft rather than jagged.
 *
 * Returns true when a background was removed.
 */
export function removeEdgeBackground(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  tolerance = defaultTolerance
): boolean {
  if (width < 2 || height < 2 || data.length < width * height * 4) {
    return false;
  }

  const indexAt = (x: number, y: number) => (y * width + x) * 4;

  for (let x = 0; x < width; x += 1) {
    if (data[indexAt(x, 0) + 3] < 200 || data[indexAt(x, height - 1) + 3] < 200) {
      return false;
    }
  }

  for (let y = 0; y < height; y += 1) {
    if (data[indexAt(0, y) + 3] < 200 || data[indexAt(width - 1, y) + 3] < 200) {
      return false;
    }
  }

  const corners = [indexAt(0, 0), indexAt(width - 1, 0), indexAt(0, height - 1), indexAt(width - 1, height - 1)];
  const background = [0, 1, 2].map((channel) =>
    Math.round(corners.reduce((sum, index) => sum + data[index + channel], 0) / corners.length)
  );
  const distance = (index: number) =>
    Math.hypot(data[index] - background[0], data[index + 1] - background[1], data[index + 2] - background[2]);

  const removed = new Uint8Array(width * height);
  const stack: number[] = [];

  const seed = (x: number, y: number) => {
    const pixel = y * width + x;
    if (!removed[pixel] && distance(pixel * 4) <= tolerance) {
      removed[pixel] = 1;
      stack.push(pixel);
    }
  };

  for (let x = 0; x < width; x += 1) {
    seed(x, 0);
    seed(x, height - 1);
  }

  for (let y = 0; y < height; y += 1) {
    seed(0, y);
    seed(width - 1, y);
  }

  const cleared: number[] = [];
  while (stack.length > 0) {
    const pixel = stack.pop() as number;
    cleared.push(pixel);
    const x = pixel % width;
    const y = (pixel - x) / width;

    if (x > 0) {
      seed(x - 1, y);
    }
    if (x < width - 1) {
      seed(x + 1, y);
    }
    if (y > 0) {
      seed(x, y - 1);
    }
    if (y < height - 1) {
      seed(x, y + 1);
    }
  }

  for (const pixel of cleared) {
    data[pixel * 4 + 3] = 0;
  }

  // Soft edge: pixels next to the cut-out that are only slightly different from
  // the background fade out instead of ending in a hard, jagged line.
  const softLimit = tolerance * 1.8;
  for (const pixel of cleared) {
    const x = pixel % width;
    const y = (pixel - x) / width;
    const neighbours = [
      [x - 1, y],
      [x + 1, y],
      [x, y - 1],
      [x, y + 1]
    ];

    for (const [neighbourX, neighbourY] of neighbours) {
      if (neighbourX < 0 || neighbourY < 0 || neighbourX >= width || neighbourY >= height) {
        continue;
      }

      const neighbour = neighbourY * width + neighbourX;
      if (removed[neighbour]) {
        continue;
      }

      const neighbourDistance = distance(neighbour * 4);
      if (neighbourDistance < softLimit) {
        const alpha = Math.round((255 * (neighbourDistance - tolerance)) / (softLimit - tolerance));
        data[neighbour * 4 + 3] = Math.min(data[neighbour * 4 + 3], Math.max(0, alpha));
      }
    }
  }

  return true;
}
