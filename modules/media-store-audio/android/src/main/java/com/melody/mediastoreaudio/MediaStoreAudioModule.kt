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

class MediaStoreAudioModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MediaStoreAudio")

    AsyncFunction("getAudioAssets") Coroutine { ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      queryAudioAssets(context)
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
    val albumIdsByAsset = mutableListOf<Long?>()
    val musicSelection =
      "${MediaStore.Audio.Media.DISPLAY_NAME} LIKE ? COLLATE NOCASE AND ${MediaStore.Audio.Media.IS_MUSIC} != 0"
    val cursor = resolver.query(
      collection,
      projection,
      musicSelection,
      arrayOf("%.mp3"),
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
        if (!filename.endsWith(".mp3", ignoreCase = true)) {
          continue
        }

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
            "duration" to durationMillis?.takeIf { it >= 0L }?.div(1000.0),
            "artworkUri" to null,
            "dateAdded" to dateAddedSeconds?.takeIf { it > 0L }?.times(1000L)
          )
        )
        albumIdsByAsset.add(albumId)
      }

      assets
    }

    val artworkByAlbumId = queryAlbumArtwork(context, albumIdsByAsset.filterNotNull().toSet())
    assets.forEachIndexed { index, asset ->
      asset["artworkUri"] = albumIdsByAsset[index]?.let { artworkByAlbumId[it] }
    }

    return assets
  }

  @Suppress("DEPRECATION")
  private fun queryAlbumArtwork(context: Context, albumIds: Set<Long>): Map<Long, String> {
    if (albumIds.isEmpty()) {
      return emptyMap()
    }

    val collection = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      MediaStore.Audio.Albums.getContentUri(MediaStore.VOLUME_EXTERNAL)
    } else {
      MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI
    }
    val projection = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      arrayOf(MediaStore.Audio.Albums._ID)
    } else {
      arrayOf(MediaStore.Audio.Albums._ID, MediaStore.Audio.Albums.ALBUM_ART)
    }
    val cursor = context.contentResolver.query(collection, projection, null, null, null)
    if (cursor == null) {
      Log.w(LOG_TAG, "MediaStore did not return album artwork metadata; continuing without artwork.")
      return emptyMap()
    }

    return cursor.use { result ->
      val idColumn = result.getColumnIndexOrThrow(MediaStore.Audio.Albums._ID)
      val artworkColumn = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
        result.getColumnIndexOrThrow(MediaStore.Audio.Albums.ALBUM_ART)
      } else {
        -1
      }
      val artworkByAlbumId = mutableMapOf<Long, String>()
      var missingArtworkCount = 0
      var unreadableArtworkCount = 0

      while (result.moveToNext()) {
        val albumId = result.getLong(idColumn)
        if (albumId !in albumIds) {
          continue
        }

        val artworkFile = File(context.cacheDir, "melody-album-art-$albumId")
        if (!artworkFile.isFile || artworkFile.length() == 0L) {
          try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
              val albumUri = ContentUris.withAppendedId(collection, albumId)
              val bitmap = context.contentResolver.loadThumbnail(albumUri, Size(512, 512), null)
              try {
                FileOutputStream(artworkFile).use { output ->
                  if (!bitmap.compress(Bitmap.CompressFormat.JPEG, 90, output)) {
                    throw IOException("Could not encode album artwork.")
                  }
                }
              } finally {
                bitmap.recycle()
              }
            } else {
              val artworkPath = if (result.isNull(artworkColumn)) {
                null
              } else {
                result.getString(artworkColumn)
              }
              if (artworkPath == null) {
                missingArtworkCount += 1
                continue
              }

              val sourceFile = File(artworkPath)
              if (!sourceFile.isFile || !sourceFile.canRead()) {
                missingArtworkCount += 1
                continue
              }
              sourceFile.inputStream().use { input ->
                FileOutputStream(artworkFile).use { output -> input.copyTo(output) }
              }
            }
          } catch (error: FileNotFoundException) {
            artworkFile.delete()
            missingArtworkCount += 1
            continue
          } catch (error: IOException) {
            artworkFile.delete()
            unreadableArtworkCount += 1
            continue
          } catch (error: SecurityException) {
            artworkFile.delete()
            unreadableArtworkCount += 1
            continue
          }
        }

        if (artworkFile.isFile && artworkFile.length() > 0L && artworkFile.canRead()) {
          artworkByAlbumId[albumId] = Uri.fromFile(artworkFile).toString()
        } else {
          artworkFile.delete()
          unreadableArtworkCount += 1
        }
      }

      if (missingArtworkCount > 0) {
        Log.i(LOG_TAG, "No album artwork was available for $missingArtworkCount album(s).")
      }
      if (unreadableArtworkCount > 0) {
        Log.w(LOG_TAG, "Could not read artwork for $unreadableArtworkCount album(s).")
      }

      artworkByAlbumId
    }
  }
}
