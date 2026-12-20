import { describe, expect, it } from "vitest";
import imageLoader from "@/lib/imageLoader";
import config from "../../next.config.mjs";

const BASE = "https://static.wixstatic.com/media";
const load = (src: string, width = 640, quality?: number) => imageLoader({ src, width, quality });

describe("imageLoader", () => {
  it("asks Wix to resize a product photo to the width wanted, in the best format the browser takes", () => {
    expect(load(`${BASE}/8a1647_ab~mv2.png`)).toBe(`${BASE}/8a1647_ab~mv2.png/v1/fit/w_640,h_2560,q_75,enc_auto/image.png`);
    expect(load(`${BASE}/4a17f5_cd~mv2.jpg`, 1080, 90)).toBe(`${BASE}/4a17f5_cd~mv2.jpg/v1/fit/w_1080,h_4320,q_90,enc_auto/image.jpg`);
  });

  it("resizes from the original when Wix hands over an already-shrunk copy", () => {
    expect(load(`${BASE}/8a1647_ab~mv2.jpg/v1/fit/w_800,h_800,q_90/file.webp`, 1200)).toBe(
      `${BASE}/8a1647_ab~mv2.jpg/v1/fit/w_1200,h_4800,q_75,enc_auto/image.webp`
    );
  });

  it("keeps the shape of a cropped thumbnail, such as the ones in the cart", () => {
    expect(load(`${BASE}/8a1647_ab~mv2.jpg/v1/fill/w_100,h_130,al_c,q_85,usm_0.66_1.00_0.01/file.jpg`, 256)).toBe(
      `${BASE}/8a1647_ab~mv2.jpg/v1/fill/w_256,h_333,al_c,q_75,enc_auto/image.jpg`
    );
  });

  it("leaves the site's own files and other hosts alone", () => {
    for (const src of ["/cart.png", "/solar/solar-technician-hero.jpg", "https://example.com/media/a.jpg", "data:image/png;base64,AA=="]) {
      expect(load(src)).toBe(src);
    }
  });

  it("leaves alone what Wix should not rework: animations, vectors, hand-cropped copies and unknown shapes", () => {
    for (const path of ["a.gif", "a.svg", "a~mv2.jpg/v1/crop/x_1,y_1,w_5,h_5/file.jpg", "a~mv2.jpg/v1/fill/q_85/file.jpg", "noextension"]) {
      expect(load(`${BASE}/${path}`)).toBe(`${BASE}/${path}`);
    }
  });

  it("is the loader the site is built with, so no photo goes through Vercel's optimiser", () => {
    expect(config.images).toMatchObject({ loader: "custom", loaderFile: "./src/lib/imageLoader.ts" });
  });
});
