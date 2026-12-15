package com.vis.fitness

import android.content.Intent
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import androidx.health.connect.client.units.Energy
import androidx.health.connect.client.units.Mass
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId

/**
 * Health Connect for the web app (src/health.ts) – Samsung Health, Google Fit,
 * Garmin Connect and others share their data through it. Same calls as the iOS
 * Apple Health plugin. Records VIS writes carry a clientRecordId
 * ("vis-weight-2026-11-28", "vis-food-…", "vis-workout-<id>"), so writing again
 * replaces them instead of adding duplicates.
 */
@CapacitorPlugin(name = "Health")
class HealthPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val zone: ZoneId get() = ZoneId.systemDefault()

    private val permissions = setOf(
        HealthPermission.getReadPermission(WeightRecord::class),
        HealthPermission.getWritePermission(WeightRecord::class),
        HealthPermission.getWritePermission(NutritionRecord::class),
        HealthPermission.getWritePermission(ExerciseSessionRecord::class),
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
    )

    private fun status() = HealthConnectClient.getSdkStatus(context)
    private fun client(): HealthConnectClient? =
        if (status() == HealthConnectClient.SDK_AVAILABLE) HealthConnectClient.getOrCreate(context) else null

    /** runs a suspending job and turns errors into a rejected call */
    private fun launch(call: PluginCall, job: suspend (HealthConnectClient) -> Unit) {
        val c = client() ?: return call.reject("Health Connect not available")
        scope.launch {
            try { job(c) } catch (e: Exception) { call.reject(e.message ?: e.toString()) }
        }
    }

    @PluginMethod
    fun isAvailable(call: PluginCall) {
        val s = status()
        val out = JSObject()
        out.put("available", s == HealthConnectClient.SDK_AVAILABLE)
        out.put("platform", "healthconnect")
        out.put("reason", when (s) {
            HealthConnectClient.SDK_AVAILABLE -> ""
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "install"
            else -> "unsupported"
        })
        call.resolve(out)
    }

    @PluginMethod
    fun requestAuthorization(call: PluginCall) {
        launch(call) { c ->
            val granted = c.permissionController.getGrantedPermissions()
            if (granted.containsAll(permissions)) {
                call.resolve(JSObject().put("granted", true))
            } else {
                val intent: Intent = PermissionController.createRequestPermissionResultContract().createIntent(context, permissions)
                startActivityForResult(call, intent, "onPermissions")
            }
        }
    }

    @ActivityCallback
    private fun onPermissions(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        launch(call) { c ->
            // usable as soon as anything was allowed; each sync part fails quietly without its permission
            val granted = c.permissionController.getGrantedPermissions()
            call.resolve(JSObject().put("granted", granted.any { it in permissions }))
        }
    }

    // ---------------------------------------------------------------- weight

    @PluginMethod
    fun readWeights(call: PluginCall) {
        launch(call) { c ->
            val since = call.getString("since")?.let { LocalDate.parse(it) } ?: LocalDate.now().minusDays(60)
            val res = c.readRecords(ReadRecordsRequest(
                recordType = WeightRecord::class,
                timeRangeFilter = TimeRangeFilter.after(since.atStartOfDay(zone).toInstant()),
            ))
            val out = JSArray()
            for (r in res.records) {
                if (r.metadata.dataOrigin.packageName == context.packageName) continue
                val day = r.time.atZone(r.zoneOffset ?: zone.rules.getOffset(r.time)).toLocalDate()
                out.put(JSObject().put("date", day.toString()).put("kg", r.weight.inKilograms))
            }
            call.resolve(JSObject().put("samples", out))
        }
    }

    @PluginMethod
    fun writeWeights(call: PluginCall) {
        launch(call) { c ->
            val items = call.getArray("items") ?: JSArray()
            for (i in 0 until items.length()) {
                val o = items.getJSONObject(i)
                val date = LocalDate.parse(o.getString("date"))
                val id = "vis-weight-$date"
                if (o.isNull("kg")) {
                    c.deleteRecords(WeightRecord::class, emptyList(), listOf(id))
                    continue
                }
                val at = if (date == LocalDate.now()) Instant.now() else date.atTime(8, 0).atZone(zone).toInstant()
                c.insertRecords(listOf(WeightRecord(
                    time = at,
                    zoneOffset = zone.rules.getOffset(at),
                    weight = Mass.kilograms(o.getDouble("kg")),
                    metadata = Metadata.manualEntry(clientRecordId = id, clientRecordVersion = System.currentTimeMillis()),
                )))
            }
            call.resolve()
        }
    }

    // ---------------------------------------------------------------- workouts

    @PluginMethod
    fun saveWorkout(call: PluginCall) {
        launch(call) { c ->
            val id = call.getString("id") ?: return@launch call.reject("id missing")
            val start = Instant.ofEpochMilli((call.getDouble("start") ?: 0.0).toLong())
            var end = Instant.ofEpochMilli((call.getDouble("end") ?: 0.0).toLong())
            if (!end.isAfter(start)) end = start.plusSeconds(60)
            c.insertRecords(listOf(ExerciseSessionRecord(
                startTime = start,
                startZoneOffset = zone.rules.getOffset(start),
                endTime = end,
                endZoneOffset = zone.rules.getOffset(end),
                exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
                title = call.getString("title") ?: "VIS",
                metadata = Metadata.manualEntry(clientRecordId = "vis-workout-$id", clientRecordVersion = 1),
            )))
            call.resolve()
        }
    }

    // ---------------------------------------------------------------- nutrition

    @PluginMethod
    fun writeNutrition(call: PluginCall) {
        launch(call) { c ->
            val days = call.getArray("days") ?: JSArray()
            for (i in 0 until days.length()) {
                val o = days.getJSONObject(i)
                val date = LocalDate.parse(o.getString("date"))
                val id = "vis-food-$date"
                val kcal = o.optDouble("kcal", 0.0)
                if (kcal <= 0) {
                    c.deleteRecords(NutritionRecord::class, emptyList(), listOf(id))
                    continue
                }
                val start = date.atStartOfDay(zone).toInstant()
                val end = if (date == LocalDate.now()) Instant.now() else date.plusDays(1).atStartOfDay(zone).toInstant().minusSeconds(1)
                c.insertRecords(listOf(NutritionRecord(
                    startTime = start,
                    startZoneOffset = zone.rules.getOffset(start),
                    endTime = end,
                    endZoneOffset = zone.rules.getOffset(end),
                    energy = Energy.kilocalories(kcal),
                    protein = Mass.grams(o.optDouble("p", 0.0)),
                    totalCarbohydrate = Mass.grams(o.optDouble("c", 0.0)),
                    totalFat = Mass.grams(o.optDouble("f", 0.0)),
                    name = "VIS",
                    metadata = Metadata.manualEntry(clientRecordId = id, clientRecordVersion = System.currentTimeMillis()),
                )))
            }
            call.resolve()
        }
    }

    // ---------------------------------------------------------------- activity

    @PluginMethod
    fun readActivity(call: PluginCall) {
        launch(call) { c ->
            val n = (call.getInt("days") ?: 42).coerceIn(1, 120).toLong()
            val first = LocalDate.now().minusDays(n - 1)
            val groups = c.aggregateGroupByPeriod(AggregateGroupByPeriodRequest(
                metrics = setOf(StepsRecord.COUNT_TOTAL, ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL),
                timeRangeFilter = TimeRangeFilter.between(first.atStartOfDay(), LocalDate.now().plusDays(1).atStartOfDay()),
                timeRangeSlicer = Period.ofDays(1),
            ))
            val out = JSArray()
            for (g in groups) {
                out.put(JSObject()
                    .put("date", g.startTime.toLocalDate().toString())
                    .put("steps", g.result[StepsRecord.COUNT_TOTAL] ?: 0L)
                    .put("activeKcal", (g.result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories ?: 0.0).toInt()))
            }
            call.resolve(JSObject().put("days", out))
        }
    }

    // ---------------------------------------------------------------- sleep

    /**
     * Hours asleep per night, dated by the wake-up day. Awake / out-of-bed stages are
     * left out; sessions from several apps (watch + phone) are merged, not added up.
     */
    @PluginMethod
    fun readSleep(call: PluginCall) {
        launch(call) { c ->
            val n = (call.getInt("days") ?: 28).coerceIn(1, 120).toLong()
            val res = c.readRecords(ReadRecordsRequest(
                recordType = SleepSessionRecord::class,
                timeRangeFilter = TimeRangeFilter.after(LocalDate.now().minusDays(n).atStartOfDay(zone).toInstant()),
            ))
            val awake = setOf(SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_OUT_OF_BED)
            val byDay = sortedMapOf<String, MutableList<Pair<Instant, Instant>>>()
            for (r in res.records) {
                val day = r.endTime.atZone(zone).toLocalDate().toString()
                val parts = if (r.stages.isNotEmpty()) r.stages.filter { it.stage !in awake }.map { it.startTime to it.endTime }
                            else listOf(r.startTime to r.endTime)
                byDay.getOrPut(day) { mutableListOf() }.addAll(parts)
            }
            val out = JSArray()
            for ((day, parts) in byDay) {
                if (parts.isEmpty()) continue
                val sorted = parts.sortedBy { it.first }
                var total = 0L
                var from = sorted[0].first
                var to = sorted[0].second
                for ((a, b) in sorted.drop(1)) {
                    if (a.isAfter(to)) {
                        total += Duration.between(from, to).toMinutes()
                        from = a
                        to = b
                    } else if (b.isAfter(to)) to = b
                }
                total += Duration.between(from, to).toMinutes()
                out.put(JSObject().put("date", day).put("hours", Math.round(total / 6.0) / 10.0))
            }
            call.resolve(JSObject().put("nights", out))
        }
    }
}
