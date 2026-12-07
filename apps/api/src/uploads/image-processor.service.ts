import { Injectable } from '@nestjs/common';
import sharp, { type Metadata } from 'sharp';
import { ApiError } from '../common/errors.js';

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ACCEPTED_FORMATS = new Set(['jpeg', 'png', 'webp']);
/** Refuse decompression bombs: a tiny file that expands to gigabytes of pixels. */
const MAX_INPUT_PIXELS = 40_000_000;

export interface ProcessedImage {
  data: Buffer;
  width: number;
  height: number;
  mimeType: 'image/webp';
  /** Dominant colour as #rrggbb, shown while the image loads. */
  tint: string;
}

/**
 * Every uploaded image is decoded and re-encoded server-side. This:
 *  - proves the bytes are really an image (the declared content type is never trusted),
 *  - strips ALL metadata, including EXIF GPS coordinates that would leak where a photo was taken,
 *  - applies the EXIF orientation, bounds the dimensions and normalises to WebP.
 */
@Injectable()
export class ImageProcessor {
  async process(input: Buffer, kind: 'avatar' | 'chat'): Promise<ProcessedImage> {
    if (input.length === 0 || input.length > MAX_UPLOAD_BYTES) {
      throw ApiError.badRequest('image_too_large', 'Images must be smaller than 10 MB');
    }
    let metadata: Metadata;
    try {
      metadata = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata();
    } catch {
      throw ApiError.badRequest('image_invalid', 'That file is not a supported image');
    }
    if (!metadata.format || !ACCEPTED_FORMATS.has(metadata.format)) {
      throw ApiError.badRequest('image_invalid', 'Upload a JPEG, PNG or WebP image');
    }
    if ((metadata.width ?? 0) < 200 || (metadata.height ?? 0) < 200) {
      throw ApiError.badRequest('image_too_small', 'Images must be at least 200 × 200 pixels');
    }

    try {
      // sharp drops metadata unless .keepMetadata()/.withMetadata() is called: we never call them.
      let pipeline = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).rotate();
      pipeline =
        kind === 'avatar'
          ? pipeline.resize(1080, 1350, { fit: 'cover', position: sharp.strategy.attention })
          : pipeline.resize(1600, 1600, { fit: 'inside', withoutEnlargement: true });
      const { data, info } = await pipeline.webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
      const { dominant } = await sharp(data).stats();
      const hex = (n: number) => n.toString(16).padStart(2, '0');
      return {
        data,
        width: info.width,
        height: info.height,
        mimeType: 'image/webp',
        tint: `#${hex(dominant.r)}${hex(dominant.g)}${hex(dominant.b)}`,
      };
    } catch {
      throw ApiError.badRequest('image_invalid', 'That image could not be processed');
    }
  }

  /**
   * A blurred thumbnail at most 16 pixels on its longer side, as a data URI: enough for colours and
   * rough shapes, never for detail. It is what members without access see of a private photo.
   */
  async preview(processed: Buffer): Promise<string> {
    const data = await sharp(processed).resize(16, 16, { fit: 'inside' }).blur(0.6).webp({ quality: 50 }).toBuffer();
    return `data:image/webp;base64,${data.toString('base64')}`;
  }
}
