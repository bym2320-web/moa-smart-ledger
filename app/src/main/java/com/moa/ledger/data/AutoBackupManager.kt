package com.moa.ledger.data

import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.nio.charset.StandardCharsets
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

object AutoBackupManager {

    private const val PREFS_NAME = "moa_auto_backup_prefs"
    private const val KEY_ENABLED = "auto_backup_enabled"
    private const val KEY_URI = "auto_backup_uri"
    private const val KEY_LAST_TIME = "auto_backup_last_time"
    private const val KEY_LAST_COUNT = "auto_backup_last_count"
    private const val FILE_NAME = "moa_auto_backup.json"
    private const val SUB_FOLDER = "MOA_Ledger"

    private val executor = Executors.newSingleThreadExecutor()

    fun isEnabled(context: Context): Boolean {
        return context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getBoolean(KEY_ENABLED, true)
    }

    fun setEnabled(context: Context, enabled: Boolean) {
        context.applicationContext
            .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_ENABLED, enabled)
            .apply()
        if (enabled) {
            backupAsync(context)
        }
    }

    fun backupAsync(context: Context) {
        val appCtx = context.applicationContext
        if (!isEnabled(appCtx)) return
        executor.execute {
            performBackupNow(appCtx)
        }
    }

    @Synchronized
    fun performBackupNow(context: Context): Boolean {
        val appCtx = context.applicationContext
        return try {
            val db = LedgerDatabaseHelper.getInstance(appCtx)
            val all = db.getAllTransactions()
            val fixedRaw = db.getFixedDataJson()
            var fixedItems = JSONArray()
            var fixedChecks = JSONObject()
            if (fixedRaw.isNotBlank()) {
                try {
                    val fObj = JSONObject(fixedRaw)
                    fixedItems = fObj.optJSONArray("items") ?: JSONArray()
                    fixedChecks = fObj.optJSONObject("checks") ?: JSONObject()
                } catch (_: Exception) {
                }
            }
            // 빈 상태로는 기존 자동 백업을 덮어쓰지 않음 (데이터 보호)
            if (all.isEmpty() && fixedItems.length() == 0) return false

            val arr = JSONArray()
            for (tx in all) {
                arr.put(tx.toJson())
            }
            val now = System.currentTimeMillis()
            val iso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.KOREA).format(Date(now))
            val payload = JSONObject().apply {
                put("exportedAt", iso)
                put("appName", "똑똑가계부")
                put("autoBackup", true)
                put("cycleStartDay", db.getCycleStartDay())
                put("monthlySalary", db.getMonthlySalary())
                put("monthlyBudget", db.getMonthlyBudget())
                put("savingsGoal", db.getSavingsGoal())
                put("count", all.size)
                put("transactions", arr)
                put("fixedExpenses", fixedItems)
                put("fixedChecks", fixedChecks)
            }.toString(2)

            val ok = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                writeToMediaStoreDownloads(appCtx, payload)
            } else {
                writeToLegacyAppExternal(appCtx, payload)
            }

            if (ok) {
                appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putLong(KEY_LAST_TIME, now)
                    .putInt(KEY_LAST_COUNT, all.size)
                    .apply()
            }
            ok
        } catch (_: Exception) {
            false
        }
    }

    fun readReadableAutoBackupJson(context: Context): String? {
        val appCtx = context.applicationContext
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val uri = findExistingMediaStoreUri(appCtx) ?: return null
                appCtx.contentResolver.openInputStream(uri)?.use { stream ->
                    stream.readBytes().toString(StandardCharsets.UTF_8)
                }
            } else {
                val dir = appCtx.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS) ?: return null
                val file = File(File(dir, SUB_FOLDER), FILE_NAME)
                if (file.exists()) file.readText(StandardCharsets.UTF_8) else null
            }
        } catch (_: Exception) {
            null
        }
    }

    fun getStatusJson(context: Context): String {
        val appCtx = context.applicationContext
        val prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val enabled = prefs.getBoolean(KEY_ENABLED, true)
        val lastTime = prefs.getLong(KEY_LAST_TIME, 0L)
        val lastCount = prefs.getInt(KEY_LAST_COUNT, 0)
        val lastTimeText = if (lastTime > 0L) {
            SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.KOREA).format(Date(lastTime))
        } else {
            ""
        }

        val readableJson = readReadableAutoBackupJson(appCtx)
        var readableCount = 0
        if (!readableJson.isNullOrBlank()) {
            try {
                val obj = JSONObject(readableJson)
                readableCount = obj.optJSONArray("transactions")?.length() ?: 0
            } catch (_: Exception) {
            }
        }

        val locationText = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            "내 파일 > 다운로드 > $SUB_FOLDER > $FILE_NAME"
        } else {
            "앱 외부 문서 폴더 > $SUB_FOLDER > $FILE_NAME"
        }

        return JSONObject().apply {
            put("enabled", enabled)
            put("lastBackupTime", lastTimeText)
            put("lastBackupCount", lastCount)
            put("location", locationText)
            put("hasReadableBackup", readableCount > 0)
            put("readableBackupCount", readableCount)
        }.toString()
    }

    private fun writeToMediaStoreDownloads(context: Context, payload: String): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
        val resolver = context.contentResolver
        val bytes = payload.toByteArray(StandardCharsets.UTF_8)

        // 1) 기존에 이 앱이 만든 자동 백업 파일이 있으면 그대로 덮어쓰기 (중복 파일 방지)
        val existingUri = findExistingMediaStoreUri(context)
        if (existingUri != null) {
            try {
                resolver.openOutputStream(existingUri, "wt")?.use { out ->
                    out.write(bytes)
                }
                return true
            } catch (_: Exception) {
                // 파일이 삭제되었거나 접근 불가하면 새로 생성
            }
        }

        // 2) 새 자동 백업 파일 생성 (다운로드/MOA_Ledger/moa_auto_backup.json)
        val relPath = "${Environment.DIRECTORY_DOWNLOADS}/$SUB_FOLDER"
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, FILE_NAME)
            put(MediaStore.MediaColumns.MIME_TYPE, "application/json")
            put(MediaStore.MediaColumns.RELATIVE_PATH, relPath)
        }
        val newUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return false
        resolver.openOutputStream(newUri, "wt")?.use { out ->
            out.write(bytes)
        }
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_URI, newUri.toString())
            .apply()
        return true
    }

    private fun findExistingMediaStoreUri(context: Context): Uri? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
        val resolver = context.contentResolver
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val savedUriStr = prefs.getString(KEY_URI, null)
        if (!savedUriStr.isNullOrBlank()) {
            try {
                val uri = Uri.parse(savedUriStr)
                resolver.query(uri, arrayOf(MediaStore.MediaColumns._ID), null, null, null)?.use { c ->
                    if (c.moveToFirst()) return uri
                }
            } catch (_: Exception) {
            }
        }

        // SharedPreferences가 비어 있어도 MediaStore에서 이 앱이 만든 자동 백업 파일 탐색
        val projection = arrayOf(MediaStore.MediaColumns._ID)
        val selection = "${MediaStore.MediaColumns.DISPLAY_NAME} LIKE ? AND ${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ?"
        val selectionArgs = arrayOf("moa_auto_backup%.json", "%$SUB_FOLDER%")
        resolver.query(
            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
            projection,
            selection,
            selectionArgs,
            "${MediaStore.MediaColumns.DATE_MODIFIED} DESC"
        )?.use { cursor ->
            if (cursor.moveToFirst()) {
                val id = cursor.getLong(0)
                val found = ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id)
                prefs.edit().putString(KEY_URI, found.toString()).apply()
                return found
            }
        }
        return null
    }

    private fun writeToLegacyAppExternal(context: Context, payload: String): Boolean {
        val baseDir = context.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS) ?: return false
        val targetDir = File(baseDir, SUB_FOLDER)
        if (!targetDir.exists()) targetDir.mkdirs()
        val targetFile = File(targetDir, FILE_NAME)
        targetFile.writeText(payload, StandardCharsets.UTF_8)
        return true
    }
}
