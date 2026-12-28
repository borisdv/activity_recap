// Turns an on-page SVG into a PNG. An SVG drawn as an image can't use the
// page's fonts, so the bundled Outfit files are embedded into it first.

import latin from '@fontsource-variable/outfit/files/outfit-latin-wght-normal.woff2?url';
import latinExt from '@fontsource-variable/outfit/files/outfit-latin-ext-wght-normal.woff2?url';

const FACES = [
  // the split Outfit is published in: basic Latin, and č ď ľ ň ř š ť ž and friends
  [latin, 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215'],
  [latinExt, 'U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+2113'],
];

let fontCss = null;

async function embeddedFonts() {
  if (fontCss) return fontCss;
  const faces = await Promise.all(
    FACES.map(async ([url, range]) => {
      const blob = await (await fetch(url)).blob();
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(blob);
      });
      return `@font-face{font-family:'Outfit Variable';font-weight:100 900;src:url(${data}) format('woff2');unicode-range:${range};}`;
    }),
  );
  fontCss = faces.join('');
  return fontCss;
}

/** @returns {Promise<Blob>} PNG, `width` pixels wide */
export async function svgToPng(svg, width) {
  const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number);
  const copy = svg.cloneNode(true);
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  copy.setAttribute('width', w);
  copy.setAttribute('height', h);
  const style = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  style.textContent = await embeddedFonts();
  copy.prepend(style);

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = Math.round((width * h) / w);
    const ctx = canvas.getContext('2d');
    // Safari paints embedded fonts only from the second draw on
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    await new Promise((resolve) => setTimeout(resolve, 60));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('no image');
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
