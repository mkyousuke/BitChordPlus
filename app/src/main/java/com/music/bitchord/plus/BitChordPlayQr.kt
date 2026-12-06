package com.music.bitchord.plus

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import java.io.ByteArrayOutputStream

/**
 * Generates high-contrast QR bitmaps and JPEG byte arrays for BitChord+ Play
 * (used both on the phone ShareSheet card and Android Auto artwork slots).
 */
object BitChordPlayQr {
    private val lock = Any()
    private var cachedContent: String = ""
    private var cachedBitmap: Bitmap? = null
    private var cachedJpegBytes: ByteArray? = null

    fun generateBitmap(content: String, sizePx: Int = 512): Bitmap? {
        if (content.isBlank()) return null
        synchronized(lock) {
            if (content == cachedContent && cachedBitmap != null && cachedBitmap?.width == sizePx) {
                return cachedBitmap
            }
        }
        return runCatching {
            val hints = mapOf(
                EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M,
                EncodeHintType.MARGIN to 1,
                EncodeHintType.CHARACTER_SET to "UTF-8",
            )
            val matrix = QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, sizePx, sizePx, hints)
            val w = matrix.width
            val h = matrix.height
            val pad = (sizePx * 0.08f).toInt()
            val qrSize = sizePx - pad * 2
            val rawQr = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            val pixels = IntArray(w * h)
            for (y in 0 until h) {
                val rowOffset = y * w
                for (x in 0 until w) {
                    pixels[rowOffset + x] = if (matrix[x, y]) Color.BLACK else Color.WHITE
                }
            }
            rawQr.setPixels(pixels, 0, w, 0, 0, w, h)

            val out = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(out)
            canvas.drawColor(Color.parseColor("#111114"))
            val cardPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }
            val radius = sizePx * 0.08f
            canvas.drawRoundRect(
                RectF(pad * 0.4f, pad * 0.4f, sizePx - pad * 0.4f, sizePx - pad * 0.4f),
                radius,
                radius,
                cardPaint,
            )
            canvas.drawBitmap(
                rawQr,
                null,
                RectF(pad.toFloat(), pad.toFloat(), (pad + qrSize).toFloat(), (pad + qrSize).toFloat()),
                null,
            )
            rawQr.recycle()

            val jpeg = ByteArrayOutputStream().use { bos ->
                out.compress(Bitmap.CompressFormat.JPEG, 92, bos)
                bos.toByteArray()
            }
            synchronized(lock) {
                cachedContent = content
                cachedBitmap = out
                cachedJpegBytes = jpeg
            }
            out
        }.getOrNull()
    }

    fun generateJpegBytes(content: String, sizePx: Int = 512): ByteArray? {
        if (content.isBlank()) return null
        synchronized(lock) {
            if (content == cachedContent && cachedJpegBytes != null) {
                return cachedJpegBytes
            }
        }
        generateBitmap(content, sizePx)
        return synchronized(lock) {
            if (content == cachedContent) cachedJpegBytes else null
        }
    }
}
