package com.melody.mediastoreaudio

import android.content.ContentUris
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Log
import android.util.Size
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.FileNotFoundException
import java.io.FileOutputStream
import java.io.IOException

private const val LOG_TAG = "MediaStoreAudioModule"
private const val ARTWORK_SIZE = 384
private const val ARTWORK_QUALITY = 85
private const val ARTWORK_FILE_PREFIX = "melody-album-art-"

class MediaStoreAudioModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MediaStoreAudio")

    AsyncFunction("getAudioAssets") Coroutine { ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      queryAudioAssets(context)
    }

    // Artwork is extracted on demand so the initial MediaStore scan returns song
    // metadata immediately. The UI asks for artwork for the albums it renders.
    AsyncFunction("getAlbumArtwork") Coroutine { albumIds: List<String> ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val ids = albumIds.mapNotNull { it.toLongOrNull() }.toSet()
      queryAlbumArtwork(context, ids)
    }
  }

  private fun queryAudioAssets(context: Context): List<Map<String, Any?>> {
    val resolver = context.contentResolver
    val collection = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)
    } else {
      MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
    }
    val projection = arrayOf(
      MediaStore.Audio.Media._ID,
      MediaStore.Audio.Media.DISPLAY_NAME,
      MediaStore.Audio.Media.TITLE,
      MediaStore.Audio.Media.ARTIST,
      MediaStore.Audio.Media.ALBUM,
      MediaStore.Audio.Media.DURATION,
      MediaStore.Audio.Media.DATE_ADDED,
      MediaStore.Audio.Media.ALBUM_ID
    )
    val albumIdByAsset = mutableListOf<Long?>()
    // IS_MUSIC keeps ringtones, notifications, and voice recordings out of the
    // library. The format is intentionally not restricted: MediaStore already
    // knows which audio files the platform can play (MP3, M4A/AAC, FLAC, OGG,
    // WAV, and others), and the native player supports them all.
    val musicSelection = "${MediaStore.Audio.Media.IS_MUSIC} != 0"
    val cursor = resolver.query(
      collection,
      projection,
      musicSelection,
      null,
      "${MediaStore.Audio.Media.DATE_ADDED} DESC, ${MediaStore.Audio.Media._ID} ASC"
    ) ?: throw IllegalStateException("Android MediaStore did not return the audio library.")

    val assets = cursor.use { result ->
      val idColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
      val filenameColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Media.DISPLAY_NAME)
      val titleColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
      val artistColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
      val albumColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
      val durationColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
      val addedColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Media.DATE_ADDED)
      val albumIdColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID)
      val assets = mutableListOf<MutableMap<String, Any?>>()

      while (result.moveToNext()) {
        val filename = result.getString(filenameColumn) ?: continue
        val id = result.getLong(idColumn)
        val albumId = if (result.isNull(albumIdColumn)) null else result.getLong(albumIdColumn)
        val dateAddedSeconds = if (result.isNull(addedColumn)) null else result.getLong(addedColumn)
        val durationMillis = if (result.isNull(durationColumn)) null else result.getLong(durationColumn)

        assets.add(
          mutableMapOf(
            "id" to id.toString(),
            "uri" to ContentUris.withAppendedId(collection, id).toString(),
            "filename" to filename,
            "title" to result.getString(titleColumn),
            "artist" to result.getString(artistColumn),
            "album" to result.getString(albumColumn),
            "albumId" to albumId?.toString(),
            "duration" to durationMillis?.takeIf { it >= 0L }?.div(1000.0),
            "artworkUri" to null,
            "dateAdded" to dateAddedSeconds?.takeIf { it > 0L }?.times(1000L)
          )
        )
        albumIdByAsset.add(albumId)
      }

      assets
    }

    // Only artwork files that already exist are reported during the scan. Missing
    // artwork is fetched later through getAlbumArtwork, so a large library does not
    // block the home screen while thumbnails are decoded and encoded.
    val cachedArtwork = readCachedArtwork(context, albumIdByAsset.filterNotNull().toSet())
    assets.forEachIndexed { index, asset ->
      asset["artworkUri"] = albumIdByAsset[index]?.let { cachedArtwork[it] }
    }

    return assets
  }

  private fun artworkFile(context: Context, albumId: Long): File =
    File(context.cacheDir, "$ARTWORK_FILE_PREFIX$albumId")

  private fun readCachedArtwork(context: Context, albumIds: Set<Long>): Map<Long, String> {
    val artworkByAlbumId = mutableMapOf<Long, String>()
    for (albumId in albumIds) {
      val artworkFile = artworkFile(context, albumId)
      if (artworkFile.isFile && artworkFile.length() > 0L && artworkFile.canRead()) {
        artworkByAlbumId[albumId] = Uri.fromFile(artworkFile).toString()
      }
    }
    return artworkByAlbumId
  }

  private fun queryAlbumArtwork(context: Context, albumIds: Set<Long>): Map<String, String> {
    if (albumIds.isEmpty()) {
      return emptyMap()
    }

    val artworkByAlbumId = readCachedArtwork(context, albumIds).toMutableMap()
    val missingAlbumIds = albumIds.filter { it !in artworkByAlbumId }
    if (missingAlbumIds.isEmpty()) {
      return artworkByAlbumId.mapKeys { it.key.toString() }
    }

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      loadThumbnailArtwork(context, missingAlbumIds, artworkByAlbumId)
    } else {
      readLegacyAlbumArtwork(context, missingAlbumIds, artworkByAlbumId)
    }

    return artworkByAlbumId.mapKeys { it.key.toString() }
  }

  private fun loadThumbnailArtwork(
    context: Context,
    albumIds: List<Long>,
    artworkByAlbumId: MutableMap<Long, String>
  ) {
    val collection = MediaStore.Audio.Albums.getContentUri(MediaStore.VOLUME_EXTERNAL)
    for (albumId in albumIds) {
      val albumUri = ContentUris.withAppendedId(collection, albumId)
      try {
        val bitmap = context.contentResolver.loadThumbnail(
          albumUri,
          Size(ARTWORK_SIZE, ARTWORK_SIZE),
          null
        )
        try {
          artworkByAlbumId[albumId] = saveBitmapArtwork(context, albumId, bitmap)
        } finally {
          bitmap.recycle()
        }
      } catch (error: FileNotFoundException) {
        // The album has no embedded artwork; nothing to cache.
      } catch (error: IOException) {
        Log.w(LOG_TAG, "Could not write artwork for album $albumId.", error)
      } catch (error: SecurityException) {
        Log.w(LOG_TAG, "Could not read artwork for album $albumId.", error)
      } catch (error: Exception) {
        Log.w(LOG_TAG, "Could not load artwork for album $albumId.", error)
      }
    }
  }

  @Suppress("DEPRECATION")
  private fun readLegacyAlbumArtwork(
    context: Context,
    albumIds: List<Long>,
    artworkByAlbumId: MutableMap<Long, String>
  ) {
    val collection = MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI
    val selection = "${MediaStore.Audio.Albums._ID} IN (${albumIds.joinToString(",") { "?" }})"
    val selectionArgs = albumIds.map { it.toString() }.toTypedArray()
    val cursor = context.contentResolver.query(
      collection,
      arrayOf(MediaStore.Audio.Albums._ID, MediaStore.Audio.Albums.ALBUM_ART),
      selection,
      selectionArgs,
      null
    )

    if (cursor == null) {
      Log.w(LOG_TAG, "MediaStore did not return album artwork metadata; continuing without artwork.")
      return
    }

    cursor.use { result ->
      val idColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Albums._ID)
      val artworkColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Albums.ALBUM_ART)

      while (result.moveToNext()) {
        val albumId = result.getLong(idColumn)
        val artworkPath = if (result.isNull(artworkColumn)) null else result.getString(artworkColumn)
        if (artworkPath == null) {
          continue
        }

        val sourceFile = File(artworkPath)
        if (!sourceFile.isFile || !sourceFile.canRead()) {
          continue
        }

        val artworkFile = artworkFile(context, albumId)
        try {
          sourceFile.inputStream().use { input ->
            FileOutputStream(artworkFile).use { output -> input.copyTo(output) }
          }
          artworkByAlbumId[albumId] = Uri.fromFile(artworkFile).toString()
        } catch (error: IOException) {
          artworkFile.delete()
          Log.w(LOG_TAG, "Could not write artwork for album $albumId.", error)
        } catch (error: SecurityException) {
          artworkFile.delete()
          Log.w(LOG_TAG, "Could not read artwork for album $albumId.", error)
        }
      }
    }
  }

  private fun saveBitmapArtwork(context: Context, albumId: Long, bitmap: Bitmap): String {
    val artworkFile = artworkFile(context, albumId)
    try {
      FileOutputStream(artworkFile).use { output ->
        if (!bitmap.compress(Bitmap.CompressFormat.JPEG, ARTWORK_QUALITY, output)) {
          throw IOException("Could not encode album artwork.")
        }
      }
    } catch (error: Exception) {
      artworkFile.delete()
      throw error
    }

    if (!artworkFile.isFile || artworkFile.length() == 0L) {
      artworkFile.delete()
      throw IOException("Album artwork was not written.")
    }

    return Uri.fromFile(artworkFile).toString()
  }
}
