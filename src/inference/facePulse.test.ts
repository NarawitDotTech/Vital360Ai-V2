import { expect, it } from "vitest";
import { facePulseBpm, type Rgb } from "./facePulse";

function capture(bpm: number, otherBpm = bpm, amplitude = 1) {
  return Array.from({ length: 900 }, (_, i) => {
    const time = (i * 1000) / 30 + 3 * Math.sin(i);
    function cheek(rate: number): Rgb {
      const pulse = amplitude * Math.sin((time * 2 * Math.PI * rate) / 60000);
      const light = 1 + 0.03 * Math.sin(time * 0.008);
      return [135 * light, (90 + pulse) * light, (78 + 0.12 * pulse) * light];
    }
    return { time, cheeks: [cheek(bpm), cheek(otherBpm)] as [Rgb, Rgb] };
  });
}

it.each([54, 72, 96, 118])(
  "recovers a synthetic %i bpm pulse with exposure changes and frame jitter",
  (bpm) => {
    const result = facePulseBpm(capture(bpm));
    expect(result).not.toBeNull();
    expect(Math.abs(result! - bpm)).toBeLessThanOrEqual(2);
  },
);

it("withholds a number for common lighting changes, disagreeing cheeks or missing frames", () => {
  expect(facePulseBpm(capture(72, 72, 0))).toBeNull();
  expect(facePulseBpm(capture(72, 90))).toBeNull();
  expect(
    facePulseBpm(capture(72).filter((_, i) => i < 300 || i > 340)),
  ).toBeNull();
});
