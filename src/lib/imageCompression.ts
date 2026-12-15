export async function compressSquareImageFile(
  file: File,
  options?: { maxChars?: number; label?: string },
): Promise<string> {
  const maxChars = options?.maxChars ?? 36_000;
  const label = options?.label ?? "this vinyl";

  if (!file.type || !file.type.startsWith("image/")) {
    throw new Error("Please select an image file (PNG, JPEG, or WebP).");
  }
  if (file.type === "image/svg+xml") {
    throw new Error(
      `SVG images are not supported for ${label}. Please upload PNG, JPEG, or WebP.`,
    );
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Image file is too large (max 20 MB).");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () =>
        reject(new Error("Could not decode the selected image."));
      element.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error("Invalid image dimensions.");
    }

    const cropSide = Math.min(srcW, srcH);
    const cropX = Math.floor((srcW - cropSide) / 2);
    const cropY = Math.floor((srcH - cropSide) / 2);

    const sizes = [280, 224, 180, 144];
    const qualities = [0.84, 0.72, 0.6, 0.48];
    const mimes = ["image/webp", "image/jpeg"];

    for (const targetDim of sizes) {
      const canvas = document.createElement("canvas");
      canvas.width = targetDim;
      canvas.height = targetDim;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Image processing is unavailable in this browser.");
      }
      ctx.fillStyle = "#16121F";
      ctx.fillRect(0, 0, targetDim, targetDim);
      ctx.drawImage(
        img,
        cropX,
        cropY,
        cropSide,
        cropSide,
        0,
        0,
        targetDim,
        targetDim,
      );

      for (const mime of mimes) {
        for (const quality of qualities) {
          const dataUrl = canvas.toDataURL(mime, quality);
          if (
            dataUrl.length <= maxChars &&
            (dataUrl.startsWith("data:image/webp;base64,") ||
              dataUrl.startsWith("data:image/jpeg;base64,"))
          ) {
            return dataUrl;
          }
        }
      }
    }

    throw new Error(
      `Could not compress image under size limit for ${label}. Try a simpler image.`,
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
