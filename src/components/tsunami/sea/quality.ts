// The signed wave spectrum and linear lighting both need renderable RGBA16F.
// MAX_SAMPLES alone only describes the most capable format on a device.
export function supportedSamples(gl: WebGL2RenderingContext) {
  const counts = (format: number): Int32Array =>
    gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES) ?? new Int32Array();
  const depth = counts(gl.DEPTH_COMPONENT24);
  return counts(gl.RGBA16F).reduce(
    (best, count) => (count <= 4 && count > best && depth.includes(count) ? count : best),
    0,
  );
}

export function pixelRatio(width: number, height: number, maxSize: number, deviceRatio: number) {
  const requested = Math.max(1.5, Math.min(2, deviceRatio));
  if (width <= 0 || height <= 0) return requested;
  return Math.min(requested, Math.sqrt(4_400_000 / (width * height)), maxSize / Math.max(width, height));
}
