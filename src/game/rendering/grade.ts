/** One place for the mood: slightly desaturated, darker and cooler. Applied to ground, scenery and the hill, not to people. */
export const GRADE = { fade: 0.22, r: 0.78, g: 0.81, b: 0.88 };
export function grade(c: number): number {
  const r = c >> 16, g = (c >> 8) & 255, b = c & 255, l = (r * 0.3 + g * 0.59 + b * 0.11) * GRADE.fade, k = 1 - GRADE.fade;
  return (Math.round((r * k + l) * GRADE.r) << 16) | (Math.round((g * k + l) * GRADE.g) << 8) | Math.round((b * k + l) * GRADE.b);
}
