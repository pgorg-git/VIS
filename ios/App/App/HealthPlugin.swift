import Capacitor
import Foundation
import HealthKit

/// Apple Health for the web app (src/health.ts). Same calls as the Android
/// Health Connect plugin:
///   isAvailable, requestAuthorization,
///   readWeights { since }            weigh-ins from other apps / scales (not our own)
///   writeWeights { items }           one sample per day, null removes VIS' sample
///   saveWorkout { id, start, end }   strength training, once per VIS workout id
///   writeNutrition { days }          day totals: kcal, protein, carbs, fat
///   readActivity { days }            steps + active kcal per day
///   readSleep { days }               hours asleep per night (wake-up day)
/// Everything VIS writes can be told apart by its source (this app), so rewriting
/// a day deletes only our own samples.
@objc(HealthPlugin)
public class HealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HealthPlugin"
    public let jsName = "Health"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isAvailable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readWeights", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "writeWeights", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveWorkout", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "writeNutrition", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readActivity", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readSleep", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()
    private let mass = HKQuantityType(.bodyMass)
    private let kcalIn = HKQuantityType(.dietaryEnergyConsumed)
    private let protein = HKQuantityType(.dietaryProtein)
    private let carbs = HKQuantityType(.dietaryCarbohydrates)
    private let fat = HKQuantityType(.dietaryFatTotal)
    private let steps = HKQuantityType(.stepCount)
    private let active = HKQuantityType(.activeEnergyBurned)
    private let sleep = HKCategoryType(.sleepAnalysis)

    private var calendar: Calendar { Calendar.current }
    private let dayFormat: DateFormatter = {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZone.current
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()
    private func day(_ s: String) -> Date? { dayFormat.date(from: s) }
    private func dayString(_ d: Date) -> String { dayFormat.string(from: d) }
    /// samples written by this app
    private var mine: NSPredicate { HKQuery.predicateForObjects(from: HKSource.default()) }

    @objc func isAvailable(_ call: CAPPluginCall) {
        let ok = HKHealthStore.isHealthDataAvailable()
        call.resolve(["available": ok, "platform": "apple", "reason": ok ? "" : "unsupported"])
    }

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else {
            call.resolve(["granted": false])
            return
        }
        let share: Set<HKSampleType> = [mass, kcalIn, protein, carbs, fat, HKObjectType.workoutType()]
        let read: Set<HKObjectType> = [mass, steps, active, sleep]
        store.requestAuthorization(toShare: share, read: read) { ok, _ in
            // HealthKit does not reveal read permissions; "ok" means the sheet was answered
            call.resolve(["granted": ok])
        }
    }

    // MARK: - weight

    @objc func readWeights(_ call: CAPPluginCall) {
        let since = day(call.getString("since") ?? "") ?? Date().addingTimeInterval(-60 * 86400)
        let notMine = NSCompoundPredicate(notPredicateWithSubpredicate: mine)
        let pred = NSCompoundPredicate(andPredicateWithSubpredicates: [
            HKQuery.predicateForSamples(withStart: since, end: nil), notMine
        ])
        let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)
        let q = HKSampleQuery(sampleType: mass, predicate: pred, limit: HKObjectQueryNoLimit, sortDescriptors: [sort]) { _, samples, error in
            if let error { call.reject(error.localizedDescription); return }
            let out: [[String: Any]] = (samples as? [HKQuantitySample] ?? []).map {
                ["date": self.dayString($0.startDate), "kg": $0.quantity.doubleValue(for: .gramUnit(with: .kilo))]
            }
            call.resolve(["samples": out])
        }
        store.execute(q)
    }

    @objc func writeWeights(_ call: CAPPluginCall) {
        let items = call.getArray("items", JSObject.self) ?? []
        Task {
            do {
                for item in items {
                    guard let ds = item["date"] as? String, let d = day(ds) else { continue }
                    try await deleteMine(of: [mass], on: d)
                    if let kg = item["kg"] as? Double, kg > 0 {
                        let at = calendar.isDateInToday(d) ? Date() : d.addingTimeInterval(8 * 3600)
                        let q = HKQuantity(unit: .gramUnit(with: .kilo), doubleValue: kg)
                        try await store.save(HKQuantitySample(type: mass, quantity: q, start: at, end: at))
                    }
                }
                call.resolve()
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    // MARK: - workouts

    @objc func saveWorkout(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let startMs = call.getDouble("start"), let endMs = call.getDouble("end") else {
            call.reject("id, start, end missing")
            return
        }
        let start = Date(timeIntervalSince1970: startMs / 1000)
        let end = max(Date(timeIntervalSince1970: endMs / 1000), start.addingTimeInterval(60))
        let title = call.getString("title") ?? "VIS"
        Task {
            do {
                // once per VIS workout
                let existing = HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeyExternalUUID, allowedValues: [id])
                if try await count(HKObjectType.workoutType(), existing) > 0 {
                    call.resolve()
                    return
                }
                let config = HKWorkoutConfiguration()
                config.activityType = .traditionalStrengthTraining
                config.locationType = .indoor
                let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: nil)
                try await builder.beginCollection(at: start)
                try await builder.addMetadata([HKMetadataKeyExternalUUID: id, HKMetadataKeyWorkoutBrandName: "VIS", "VISTitle": title])
                try await builder.endCollection(at: end)
                _ = try await builder.finishWorkout()
                call.resolve()
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    // MARK: - nutrition

    @objc func writeNutrition(_ call: CAPPluginCall) {
        let days = call.getArray("days", JSObject.self) ?? []
        Task {
            do {
                for item in days {
                    guard let ds = item["date"] as? String, let d = day(ds) else { continue }
                    try await deleteMine(of: [kcalIn, protein, carbs, fat], on: d)
                    let kcal = (item["kcal"] as? Double) ?? 0
                    guard kcal > 0 else { continue }
                    // one sample per value for the whole day, as a day total
                    let start = calendar.startOfDay(for: d)
                    let end = calendar.isDateInToday(d) ? Date() : start.addingTimeInterval(86399)
                    let meta: [String: Any] = [HKMetadataKeyFoodType: "VIS"]
                    var samples: [HKQuantitySample] = [
                        HKQuantitySample(type: kcalIn, quantity: HKQuantity(unit: .kilocalorie(), doubleValue: kcal), start: start, end: end, metadata: meta)
                    ]
                    for (type, key) in [(protein, "p"), (carbs, "c"), (fat, "f")] {
                        let g = (item[key] as? Double) ?? 0
                        if g > 0 { samples.append(HKQuantitySample(type: type, quantity: HKQuantity(unit: .gram(), doubleValue: g), start: start, end: end, metadata: meta)) }
                    }
                    try await store.save(samples)
                }
                call.resolve()
            } catch {
                call.reject(error.localizedDescription)
            }
        }
    }

    // MARK: - activity

    @objc func readActivity(_ call: CAPPluginCall) {
        let n = max(1, min(120, call.getInt("days") ?? 42))
        let end = Date()
        let start = calendar.startOfDay(for: end.addingTimeInterval(-Double(n - 1) * 86400))
        Task {
            async let s = dailySums(steps, unit: .count(), from: start, to: end)
            async let a = dailySums(active, unit: .kilocalorie(), from: start, to: end)
            let (stepsByDay, kcalByDay) = await (s, a)
            var out: [[String: Any]] = []
            var d = start
            while d <= end {
                let key = dayString(d)
                out.append(["date": key, "steps": Int(stepsByDay[key] ?? 0), "activeKcal": Int(kcalByDay[key] ?? 0)])
                guard let next = calendar.date(byAdding: .day, value: 1, to: d) else { break }
                d = next
            }
            call.resolve(["days": out])
        }
    }

    // MARK: - sleep

    /// Hours asleep per night, dated by the wake-up day. Only asleep samples count (not
    /// "in bed" / awake); overlapping samples from watch and phone are merged, not added.
    @objc func readSleep(_ call: CAPPluginCall) {
        let n = max(1, min(120, call.getInt("days") ?? 28))
        let start = calendar.startOfDay(for: Date().addingTimeInterval(-Double(n) * 86400))
        let asleep: Set<Int>
        if #available(iOS 16.0, *) {
            asleep = Set(HKCategoryValueSleepAnalysis.allAsleepValues.map(\.rawValue))
        } else {
            asleep = [HKCategoryValueSleepAnalysis.asleep.rawValue]
        }
        let pred = HKQuery.predicateForSamples(withStart: start, end: nil)
        let sort = NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)
        let q = HKSampleQuery(sampleType: sleep, predicate: pred, limit: HKObjectQueryNoLimit, sortDescriptors: [sort]) { _, samples, _ in
            var byDay: [String: [(Date, Date)]] = [:]
            for case let s as HKCategorySample in samples ?? [] where asleep.contains(s.value) {
                byDay[self.dayString(s.endDate), default: []].append((s.startDate, s.endDate))
            }
            var out: [[String: Any]] = []
            for (day, parts) in byDay.sorted(by: { $0.key < $1.key }) {
                let sorted = parts.sorted { $0.0 < $1.0 }
                var total: TimeInterval = 0
                var (from, to) = sorted[0]
                for (a, b) in sorted.dropFirst() {
                    if a > to {
                        total += to.timeIntervalSince(from)
                        from = a
                        to = b
                    } else if b > to {
                        to = b
                    }
                }
                total += to.timeIntervalSince(from)
                out.append(["date": day, "hours": (total / 360).rounded() / 10])
            }
            call.resolve(["nights": out])
        }
        store.execute(q)
    }

    // MARK: - helpers

    /// sums per day (all sources, de-duplicated by HealthKit); empty when not allowed
    private func dailySums(_ type: HKQuantityType, unit: HKUnit, from: Date, to: Date) async -> [String: Double] {
        await withCheckedContinuation { cont in
            let q = HKStatisticsCollectionQuery(
                quantityType: type,
                quantitySamplePredicate: HKQuery.predicateForSamples(withStart: from, end: to),
                options: .cumulativeSum,
                anchorDate: from,
                intervalComponents: DateComponents(day: 1))
            q.initialResultsHandler = { _, results, _ in
                var out: [String: Double] = [:]
                results?.enumerateStatistics(from: from, to: to) { stat, _ in
                    if let v = stat.sumQuantity()?.doubleValue(for: unit) { out[self.dayString(stat.startDate)] = v }
                }
                cont.resume(returning: out)
            }
            store.execute(q)
        }
    }

    private func deleteMine(of types: [HKSampleType], on d: Date) async throws {
        let start = calendar.startOfDay(for: d)
        let end = start.addingTimeInterval(86400)
        let pred = NSCompoundPredicate(andPredicateWithSubpredicates: [
            HKQuery.predicateForSamples(withStart: start, end: end), mine
        ])
        for type in types {
            if try await count(type, pred) > 0 {
                _ = try await store.deleteObjects(of: type, predicate: pred)
            }
        }
    }

    private func count(_ type: HKSampleType, _ pred: NSPredicate) async throws -> Int {
        try await withCheckedThrowingContinuation { cont in
            let q = HKSampleQuery(sampleType: type, predicate: pred, limit: 1, sortDescriptors: nil) { _, samples, error in
                if let error { cont.resume(throwing: error) } else { cont.resume(returning: samples?.count ?? 0) }
            }
            store.execute(q)
        }
    }
}
