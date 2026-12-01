package com.music.bitchord.ui.graphics

import android.graphics.Bitmap
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.palette.graphics.Palette
import coil3.Image
import coil3.request.ImageRequest
import coil3.request.allowHardware
import coil3.toBitmap

actual fun ImageRequest.Builder.forPixelAccess(): ImageRequest.Builder =
    allowHardware(false).memoryCacheKeyExtra("bitchord.pixelAccess", "sw")

actual fun Image.toImageBitmap(): ImageBitmap {
    val bmp = toBitmap()
    val readable = if (bmp.config == Bitmap.Config.HARDWARE) {
        runCatching { bmp.copy(Bitmap.Config.ARGB_8888, false) }.getOrNull() ?: bmp
    } else {
        bmp
    }
    return readable.asImageBitmap()
}

actual fun imageBitmapOf(pixels: IntArray, width: Int, height: Int): ImageBitmap =
    Bitmap.createBitmap(pixels, width, height, Bitmap.Config.ARGB_8888).asImageBitmap()

actual fun paletteSwatches(image: ImageBitmap, maxColors: Int, clearFilters: Boolean): List<Swatch> = runCatching {
    val raw = image.asAndroidBitmap()
    val software = if (raw.config == Bitmap.Config.HARDWARE) {
        raw.copy(Bitmap.Config.ARGB_8888, false) ?: return emptyList()
    } else {
        raw
    }
    val builder = Palette.from(software).maximumColorCount(maxColors)
    if (clearFilters) builder.clearFilters()
    builder.generate().swatches.map { Swatch(it.rgb, it.population) }
}.getOrDefault(emptyList())
