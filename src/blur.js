export function blurPhotoPixels({ data, width, height }, radius) {
  // Three box passes per axis approximate a Gaussian. Fractional edge weights
  // keep the blur strength continuous, including at subpixel radii.
  const halfWidth = Math.floor((Math.sqrt(1 + 4 * radius ** 2) - 1) / 2);
  const span = 2 * halfWidth + 1;
  const padding = halfWidth + 1;
  const edgeWeight = span * (radius ** 2 - halfWidth * padding) / (2 * (3 * padding ** 2 - radius ** 2));
  const scale = 1 / (span + 2 * edgeWeight);
  const line = new Uint8Array(4 * (Math.max(width, height) + 2 * padding));

  function blurLines(length, count, pixelStep, lineStep) {
    const lineLimit = 4 * (length + 2 * padding);
    const windowSize = 4 * span;

    for (let row = 0; row < count; row++) {
      const start = row * lineStep;
      for (let pass = 0; pass < 3; pass++) {
        // Repeat the first and last pixels so the photo stays opaque at its edges.
        for (let index = 0; index < lineLimit; index += 4) {
          const pixel = Math.max(0, Math.min(length - 1, index / 4 - padding));
          const source = start + pixel * pixelStep;
          line[index] = data[source];
          line[index + 1] = data[source + 1];
          line[index + 2] = data[source + 2];
        }

        let red = 0;
        let green = 0;
        let blue = 0;
        for (let index = 4; index <= windowSize; index += 4) {
          red += line[index];
          green += line[index + 1];
          blue += line[index + 2];
        }

        let target = start;
        for (let left = 0; left < length * 4; left += 4) {
          const right = left + windowSize + 4;
          data[target] = (red + edgeWeight * (line[left] + line[right])) * scale;
          data[target + 1] = (green + edgeWeight * (line[left + 1] + line[right + 1])) * scale;
          data[target + 2] = (blue + edgeWeight * (line[left + 2] + line[right + 2])) * scale;
          red += line[right] - line[left + 4];
          green += line[right + 1] - line[left + 5];
          blue += line[right + 2] - line[left + 6];
          target += pixelStep;
        }
      }
    }
  }

  blurLines(width, height, 4, width * 4);
  blurLines(height, width, width * 4, 4);
}
