import { createElement } from "react";
import { renderToReadableStream } from "react-dom/server.edge";
import { safePreviewLogoSource } from "./previewImage";
import sharp from "sharp";
import { CandyPreview } from "@/app/quote/CandyPreview";

type LegacyCandyPreviewOrder = Record<string, unknown>;

const value = (input: unknown, fallback = "") =>
  typeof input === "string" && input.trim() ? input.trim() : fallback;

function weddingNames(value: string) {
  const parts = value.split(/\s*(?:♥|❤️|❤|\+)\s*/u).map((part) => part.trim());
  return { lineOne: parts[0] ?? "", lineTwo: parts[1] ?? "" };
}

function mergeCandyPreviewSvg(markup: string) {
  const svgs = markup.match(/<svg\b[^>]*>[\s\S]*?<\/svg>/g) ?? [];
  const [base, ...overlays] = svgs;
  if (!base) throw new Error("Candy preview did not render an SVG.");

  return overlays.reduce((combined, overlay) => {
    const content = overlay
      .replace(/^<svg\b[^>]*>/, "")
      .replace(/<\/svg>$/, "");
    return combined.replace(/<\/svg>$/, `${content}</svg>`);
  }, base);
}

/**
 * Renders the same faceted legacy CandyPreview used by the site into a
 * mail-safe PNG. Studio artwork has its own exact snapshot renderer.
 */
export async function legacyCandyPreviewPng(order: LegacyCandyPreviewOrder) {
  const categoryId = value(order.category_id).toLowerCase();
  const designType = value(order.design_type).toLowerCase();
  const branded = categoryId === "branded" || designType === "branded";
  let logoUrl: string | undefined;
  if (branded) {
    const raw = value(order.logo_url);
    try {
      let bytes: Buffer;
      if (safePreviewLogoSource(raw))
        bytes = Buffer.from(raw.split(",")[1], "base64");
      else {
        const url = new URL(raw);
        const storage = new URL(
          process.env.NEXT_PUBLIC_SUPABASE_URL ||
            process.env.SUPABASE_URL ||
            "",
        );
        if (
          url.origin !== storage.origin ||
          !url.pathname.startsWith("/storage/v1/object/")
        )
          return null;
        const response = await fetch(url, {
          redirect: "error",
          signal: AbortSignal.timeout(8000),
        });
        if (
          !response.ok ||
          !response.headers.get("content-type")?.startsWith("image/")
        )
          return null;
        bytes = Buffer.from(await response.arrayBuffer());
      }
      if (bytes.length > 10_000_000) return null;
      const png = await sharp(bytes, { limitInputPixels: 36000000 })
        .rotate()
        .resize(900, 900, { fit: "inside" })
        .png()
        .toBuffer();
      logoUrl = "data:image/png;base64," + png.toString("base64");
    } catch {
      return null;
    }
  }

  const jacket =
    `${value(order.jacket_type)} ${value(order.jacket)}`.toLowerCase();
  const mode = jacket.includes("rainbow")
    ? "rainbow"
    : jacket.includes("two_colour")
      ? "two_colour"
      : jacket.includes("pinstripe")
        ? "pinstripe"
        : "";
  const sourceText = value(order.design_text, value(order.title));
  const isWedding =
    categoryId.startsWith("weddings") || designType.startsWith("weddings");
  const { lineOne, lineTwo } = isWedding
    ? weddingNames(sourceText)
    : { lineOne: "", lineTwo: "" };
  const isInitials =
    categoryId === "weddings-initials" || designType === "weddings-initials";
  const customTextVariant =
    categoryId === "custom-1-6"
      ? "short"
      : categoryId === "custom-7-14"
        ? "long"
        : undefined;

  const stream = await renderToReadableStream(
    createElement(CandyPreview, {
      mode,
      logoUrl,
      showPinstripe: jacket.includes("pinstripe"),
      colorOne: value(order.jacket_color_one, "#b7b7b7"),
      colorTwo: value(
        order.jacket_color_two,
        value(order.jacket_color_one, "#b7b7b7"),
      ),
      fillColor: value(order.candy_fill_color, "#ffffff"),
      pinstripeColor: value(order.pinstripe_color, "#ffffff"),
      textColor: value(order.text_color, "#b7b7b7"),
      heartColor: value(order.heart_color, value(order.text_color, "#b7b7b7")),
      designText: isWedding ? undefined : sourceText,
      lineOne,
      lineTwo,
      showHeart: isWedding,
      isInitials,
      customTextVariant,
      dimensions: { width: 709, height: 520 },
    }),
  );
  const markup = (await new Response(stream).text()).replace(
    /<image href=/g,
    '<image xmlns:xlink="http://www.w3.org/1999/xlink" xlink:href=',
  );

  return sharp(Buffer.from(mergeCandyPreviewSvg(markup)))
    .resize(1418, 1040)
    .flatten({ background: "#ffffff" })
    .png()
    .toBuffer();
}
