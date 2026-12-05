package com.music.bitchord.playback

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.util.BitmapLoader
import androidx.media3.common.util.UnstableApi
import androidx.media3.common.util.Util
import coil3.SingletonImageLoader
import coil3.request.ErrorResult
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.toBitmap
import com.google.common.util.concurrent.ListenableFuture
import com.music.bitchord.data.model.youTubeThumbnailFallback
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.guava.future
import java.io.ByteArrayOutputStream

/**
 * Media3 [BitmapLoader] backed by Coil's shared disk/memory cache and software
 * bitmap decoding so Android Auto and lock-screen controllers reliably receive
 * album artwork even when high-res YouTube thumbnails need `hqdefault` fallback.
 */
@OptIn(UnstableApi::class)
class CoilBitmapLoader(context: Context) : BitmapLoader {
    private val appContext = context.applicationContext
    private val ioScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun supportsMimeType(mimeType: String): Boolean =
        Util.isBitmapFactorySupportedMimeType(mimeType)

    override fun decodeBitmap(data: ByteArray): ListenableFuture<Bitmap> =
        ioScope.future {
            val opts = BitmapFactory.Options().apply {
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
            BitmapFactory.decodeByteArray(data, 0, data.size, opts)
                ?: throw IllegalArgumentException("Could not decode image byte array")
        }

    override fun loadBitmap(uri: Uri): ListenableFuture<Bitmap> =
        ioScope.future {
            loadSoftwareBitmap(appContext, uri)
                ?: throw IllegalStateException("Could not load artwork for $uri")
        }

    companion object {
        private const val AUTO_ARTWORK_MAX_PX = 512

        suspend fun loadSoftwareBitmap(context: Context, uri: Uri): Bitmap? {
            val appCtx = context.applicationContext
            val rawUrl = uri.toString()
            if (rawUrl.isBlank()) return null

            val first = fetchCoilBitmap(appCtx, rawUrl)
            if (first != null) return first

            val fallback = youTubeThumbnailFallback(rawUrl)
            if (!fallback.isNullOrBlank() && fallback != rawUrl) {
                return fetchCoilBitmap(appCtx, fallback)
            }
            return null
        }

        suspend fun loadArtworkJpegBytes(context: Context, uri: Uri): ByteArray? {
            val bmp = loadSoftwareBitmap(context, uri) ?: return null
            return runCatching {
                ByteArrayOutputStream().use { baos ->
                    bmp.compress(Bitmap.CompressFormat.JPEG, 85, baos)
                    val bytes = baos.toByteArray()
                    if (bytes.isNotEmpty()) bytes else null
                }
            }.getOrNull()
        }

        private suspend fun fetchCoilBitmap(context: Context, data: Any): Bitmap? {
            val loader = SingletonImageLoader.get(context)
            val request = ImageRequest.Builder(context)
                .data(data)
                .size(AUTO_ARTWORK_MAX_PX, AUTO_ARTWORK_MAX_PX)
                .allowHardware(false)
                .build()
            return when (val result = loader.execute(request)) {
                is SuccessResult -> {
                    val bmp = result.image.toBitmap()
                    if (bmp.config == Bitmap.Config.HARDWARE) {
                        bmp.copy(Bitmap.Config.ARGB_8888, false)
                    } else if (!bmp.isRecycled) {
                        bmp.copy(Bitmap.Config.ARGB_8888, false)
                    } else {
                        null
                    }
                }
                is ErrorResult -> null
            }
        }
    }
}
