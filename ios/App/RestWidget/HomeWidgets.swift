import SwiftUI
import UIKit
import WidgetKit

// Home-screen and lock-screen widgets. The app writes its data into the shared App Group
// container (App/WidgetDataPlugin.swift, src/widgets.ts); the widgets only read it.
// The recovery map is drawn here natively and keeps fading out hour by hour on its own
// (same model as src/recovery.ts), so it stays right even when the app is not opened.

// MARK: - shared data

private let appGroup = "group.com.vis.fitness"

struct WidgetPayload: Decodable {
    struct Recovery: Decodable {
        struct Group: Decodable { let g: String; let label: String; let hours: Double; let hits: [[Double]] }
        let full: Double
        let ready: Double
        let groups: [Group]
    }
    struct Chart: Decodable { let w: Double; let h: Double }
    struct Today: Decodable {
        let date: String
        let kcal: Double; let kcalGoal: Double?
        let p: Double; let pGoal: Double?
        let c: Double; let cGoal: Double?
        let f: Double; let fGoal: Double?
    }
    struct Week: Decodable {
        struct Last: Decodable { let at: Double; let name: String }
        let start: String
        let done: Int
        let goal: Int
        let streak: Int
        let last: Last?
    }
    let lang: String
    let recovery: Recovery?
    let chart: Chart?
    let today: Today?
    let week: Week?
}

struct ChartRegion: Decodable { let g: String; let d: String }

enum WidgetFiles {
    static var dir: URL? { FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup) }
    static func payload() -> WidgetPayload? {
        guard let url = dir?.appendingPathComponent("widget-data.json"), let data = try? Data(contentsOf: url) else { return nil }
        return try? JSONDecoder().decode(WidgetPayload.self, from: data)
    }
    static func chartImage() -> UIImage? {
        guard let url = dir?.appendingPathComponent("widget-chart.img") else { return nil }
        return UIImage(contentsOfFile: url.path)
    }
    /// traced muscle areas ("M x y x y … Z" polygons), read fresh for every render (the chart
    /// changes when the body type is switched in the app)
    static func regions() -> [(group: String, polys: [[CGPoint]])] {
        guard let url = dir?.appendingPathComponent("widget-regions.json"), let data = try? Data(contentsOf: url),
              let list = try? JSONDecoder().decode([ChartRegion].self, from: data) else { return [] }
        return list.map { ($0.g, parsePolys($0.d)) }
    }

    private static func parsePolys(_ d: String) -> [[CGPoint]] {
        var polys: [[CGPoint]] = []
        var cur: [CGPoint] = []
        var pending: Double?
        func flush() { if cur.count > 2 { polys.append(cur) }; cur = [] }
        var token = ""
        func take() {
            guard !token.isEmpty else { return }
            if let v = Double(token) {
                if let x = pending { cur.append(CGPoint(x: x, y: v)); pending = nil } else { pending = v }
            }
            token = ""
        }
        for ch in d {
            switch ch {
            case "M": take(); flush(); pending = nil
            case "Z", "z": take(); flush()
            case " ", ",", "L": take()
            default: token.append(ch)
            }
        }
        take(); flush()
        return polys
    }
}

private func tr(_ lang: String, _ de: String, _ en: String) -> String { lang == "en" ? en : de }

private enum Palette {
    /// follows the iPhone's appearance: dark widgets in dark mode, white ones in light mode
    private static func dyn(_ dark: UIColor, _ light: UIColor) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? dark : light })
    }
    static let bg = dyn(UIColor(red: 0x0B / 255, green: 0x0B / 255, blue: 0x0C / 255, alpha: 1), .white)
    static let emerald = Color(red: 34 / 255, green: 199 / 255, blue: 132 / 255)
    static let good = dyn(UIColor(red: 0x8F / 255, green: 0xD1 / 255, blue: 0x9E / 255, alpha: 1), UIColor(red: 0.13, green: 0.55, blue: 0.36, alpha: 1))
    static let text2 = dyn(UIColor(white: 0.63, alpha: 1), UIColor(white: 0.43, alpha: 1))
    static let track = dyn(UIColor(white: 1, alpha: 0.12), UIColor(white: 0, alpha: 0.08))
}

private func localDay(_ date: Date) -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: date)
}

private func mondayOf(_ date: Date) -> String {
    var cal = Calendar(identifier: .gregorian)
    cal.firstWeekday = 2
    let start = cal.dateInterval(of: .weekOfYear, for: date)?.start ?? date
    return localDay(start)
}

// MARK: - recovery model (src/recovery.ts)

struct MuscleState { let load: Double; let readyIn: Int }

func recoveryAt(_ r: WidgetPayload.Recovery, _ date: Date) -> [String: MuscleState] {
    let now = date.timeIntervalSince1970 * 1000
    var out: [String: MuscleState] = [:]
    for g in r.groups {
        func load(_ t: Double) -> Double {
            g.hits.reduce(0) { sum, h in
                guard h.count == 2, h[0] <= t else { return sum }
                return sum + h[1] * max(0, 1 - (t - h[0]) / 36e5 / g.hours)
            } / r.full
        }
        let l = min(1, load(now))
        guard l > 0 else { continue }
        var readyIn = 0
        while load(now + Double(readyIn) * 36e5) > r.ready && readyIn < 96 { readyIn += 1 }
        out[g.g] = MuscleState(load: l, readyIn: readyIn)
    }
    return out
}

/// amber while it wears off, red while still very tired (MuscleMap.tsx)
private func recoveryColor(_ s: MuscleState?) -> Color? {
    guard let s, s.readyIn > 0 else { return nil }
    return s.load < 0.5
        ? Color(red: 1, green: 176 / 255, blue: 32 / 255).opacity(0.35 + s.load)
        : Color(red: 1, green: 96 / 255, blue: 72 / 255).opacity(0.45 + 0.5 * s.load)
}

// MARK: - VIS mark

/// "VIS" in the chrome look of the app, small, at the bottom centre of every home-screen widget
/// (not on the lock screen, where widgets are tiny and drawn in one colour).
struct Branded<Content: View>: View {
    @Environment(\.widgetFamily) var family
    @ViewBuilder let content: Content
    @Environment(\.colorScheme) var scheme

    /// silver on dark widgets, darker steel on white ones (like the app's light mode)
    private var chrome: [Color] {
        scheme == .dark
            ? [Color(white: 0.96), Color(white: 0.62), Color(white: 0.9), Color(white: 0.55)]
            : [Color(white: 0.56), Color(white: 0.17), Color(white: 0.63), Color(white: 0.23)]
    }

    var body: some View {
        switch family {
        case .systemSmall, .systemMedium, .systemLarge, .systemExtraLarge:
            content
                .padding(.bottom, 8)
                .overlay(alignment: .bottom) {
                    Text("VIS")
                        .font(.system(size: 9, weight: .black))
                        .tracking(2.6)
                        .foregroundStyle(LinearGradient(
                            colors: chrome,
                            startPoint: .topLeading, endPoint: .bottomTrailing))
                        .offset(y: 6)
                        .accessibilityHidden(true)
                }
        default:
            content
        }
    }
}

// MARK: - timeline

struct VISEntry: TimelineEntry {
    let date: Date
    let payload: WidgetPayload?
}

struct VISProvider: TimelineProvider {
    func placeholder(in context: Context) -> VISEntry { VISEntry(date: Date(), payload: nil) }
    func getSnapshot(in context: Context, completion: @escaping (VISEntry) -> Void) {
        completion(VISEntry(date: Date(), payload: WidgetFiles.payload()))
    }
    /// one entry per hour for a day: the recovery keeps fading, "today" rolls over at midnight
    func getTimeline(in context: Context, completion: @escaping (Timeline<VISEntry>) -> Void) {
        let payload = WidgetFiles.payload()
        let cal = Calendar.current
        let start = cal.date(bySetting: .minute, value: 0, of: Date()) ?? Date()
        var entries = [VISEntry(date: Date(), payload: payload)]
        for h in 1...24 {
            if let d = cal.date(byAdding: .hour, value: h, to: start) { entries.append(VISEntry(date: d, payload: payload)) }
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

// MARK: - recovery map widget

/// polygons in chart pixels, scaled to the frame they are drawn in
private struct RegionShape: Shape {
    let polys: [[CGPoint]]
    let chartWidth: Double
    func path(in rect: CGRect) -> Path {
        let k = rect.width / chartWidth
        var path = Path()
        for poly in polys {
            path.addLines(poly.map { CGPoint(x: rect.minX + $0.x * k, y: rect.minY + $0.y * k) })
            path.closeSubpath()
        }
        return path
    }
}

struct RecoveryChart: View {
    let states: [String: MuscleState]
    let chart: WidgetPayload.Chart
    let regions: [(group: String, polys: [[CGPoint]])]

    var body: some View {
        // only the areas that are still recovering get a colour
        let tinted = regions.compactMap { r in recoveryColor(states[r.group]).map { (r.polys, $0) } }
        ZStack {
            if let img = WidgetFiles.chartImage() {
                Image(uiImage: img).resizable()
            }
            ForEach(tinted.indices, id: \.self) { i in
                RegionShape(polys: tinted[i].0, chartWidth: chart.w).fill(tinted[i].1)
            }
        }
        .aspectRatio(chart.w / chart.h, contentMode: .fit)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

struct RecoveryWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: VISEntry

    var body: some View {
        let p = entry.payload
        let lang = p?.lang ?? "de"
        let regions = WidgetFiles.regions()
        if let p, let rec = p.recovery, let chart = p.chart, !regions.isEmpty {
            let states = recoveryAt(rec, entry.date)
            let resting = rec.groups
                .compactMap { g in states[g.g].flatMap { $0.readyIn > 0 ? (g.label, $0.readyIn) : nil } }
                .sorted { $0.1 > $1.1 }
            switch family {
            case .systemSmall:
                VStack(alignment: .leading, spacing: 4) {
                    RecoveryChart(states: states, chart: chart, regions: regions)
                    Text(resting.isEmpty ? tr(lang, "Alles erholt", "All recovered") : tr(lang, "\(resting.count) erholen sich", "\(resting.count) recovering"))
                        .font(.caption2.weight(.semibold)).foregroundStyle(Palette.text2).lineLimit(1)
                }
            default:
                HStack(spacing: 12) {
                    RecoveryChart(states: states, chart: chart, regions: regions)
                        .offset(x: -4, y: 5)
                    VStack(alignment: .leading, spacing: 5) {
                        Text(tr(lang, "Erholung", "Recovery")).font(.headline)
                        if resting.isEmpty {
                            Text(tr(lang, "Alles erholt – bereit für jedes Training", "All recovered – ready for anything"))
                                .font(.caption).foregroundStyle(Palette.good)
                        } else {
                            ForEach(Array(resting.prefix(family == .systemLarge ? 10 : 4)), id: \.0) { name, hours in
                                HStack {
                                    Text(name).font(.caption).lineLimit(1)
                                    Spacer(minLength: 4)
                                    Text(hours >= 24 ? "\(Int((Double(hours) / 24).rounded())) d" : "\(hours) h")
                                        .font(.caption.monospacedDigit()).foregroundStyle(Palette.text2)
                                }
                            }
                        }
                        Spacer(minLength: 0)
                    }
                    .frame(maxWidth: 150)
                }
            }
        } else {
            EmptyHint(lang: lang)
        }
    }
}

struct RecoveryWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "VISRecovery", provider: VISProvider()) { entry in
            Branded { RecoveryWidgetView(entry: entry) }
                .containerBackground(Palette.bg, for: .widget)
        }
        .configurationDisplayName("Erholung")
        .description("Welche Muskeln sich noch erholen – wird stündlich aktualisiert.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

// MARK: - nutrition widget

struct NutritionWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: VISEntry

    var body: some View {
        let lang = entry.payload?.lang ?? "de"
        let t = entry.payload?.today
        // a new day: nothing eaten yet, same targets
        let fresh = t?.date == localDay(entry.date)
        let kcal = fresh ? t?.kcal ?? 0 : 0
        let goal = t?.kcalGoal
        let left = goal.map { $0 - kcal }
        let frac = goal.map { min(1, kcal / max(1, $0)) } ?? 0
        switch family {
        case .accessoryCircular:
            Gauge(value: frac) {
                Image(systemName: "fork.knife")
            } currentValueLabel: {
                Text(left.map { "\(Int($0.rounded()))" } ?? "\(Int(kcal))").font(.system(size: 12, weight: .semibold)).minimumScaleFactor(0.6)
            }
            .gaugeStyle(.accessoryCircular)
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Text(left.map { tr(lang, "\(Int($0.rounded())) kcal übrig", "\(Int($0.rounded())) kcal left") } ?? "\(Int(kcal)) kcal")
                    .font(.headline).widgetAccentable()
                Text(tr(lang, "Eiweiß \(Int(fresh ? t?.p ?? 0 : 0)) / \(Int(t?.pGoal ?? 0)) g", "Protein \(Int(fresh ? t?.p ?? 0 : 0)) / \(Int(t?.pGoal ?? 0)) g"))
                    .font(.caption)
                ProgressView(value: frac)
            }
        default:
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text(tr(lang, "Heute", "Today")).font(.caption.weight(.semibold)).foregroundStyle(Palette.text2)
                    Spacer()
                    Image(systemName: "fork.knife").font(.caption).foregroundStyle(Palette.text2)
                }
                ZStack {
                    Circle().stroke(Palette.track, lineWidth: 9)
                    Circle().trim(from: 0, to: frac).stroke(kcal > (goal ?? .infinity) ? Color.orange : Palette.emerald, style: StrokeStyle(lineWidth: 9, lineCap: .round)).rotationEffect(.degrees(-90))
                    VStack(spacing: 0) {
                        Text(left.map { "\(Int(abs($0).rounded()))" } ?? "\(Int(kcal))").font(.title3.weight(.bold)).monospacedDigit().minimumScaleFactor(0.6)
                        Text(left.map { $0 >= 0 ? tr(lang, "kcal übrig", "kcal left") : tr(lang, "kcal drüber", "kcal over") } ?? "kcal")
                            .font(.system(size: 9)).foregroundStyle(Palette.text2)
                    }
                }
                if family != .systemSmall, let t {
                    HStack(spacing: 10) {
                        MacroBar(label: tr(lang, "Eiweiß", "Protein"), value: fresh ? t.p : 0, goal: t.pGoal)
                        MacroBar(label: tr(lang, "Kohlenh.", "Carbs"), value: fresh ? t.c : 0, goal: t.cGoal)
                        MacroBar(label: tr(lang, "Fett", "Fat"), value: fresh ? t.f : 0, goal: t.fGoal)
                    }
                } else if let t {
                    Text(tr(lang, "Eiweiß \(Int(fresh ? t.p : 0))/\(Int(t.pGoal ?? 0)) g", "Protein \(Int(fresh ? t.p : 0))/\(Int(t.pGoal ?? 0)) g"))
                        .font(.caption2).foregroundStyle(Palette.text2).lineLimit(1)
                }
            }
        }
    }
}

private struct MacroBar: View {
    let label: String
    let value: Double
    let goal: Double?
    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            Text(label).font(.caption2).foregroundStyle(Palette.text2)
            ProgressView(value: min(1, value / max(1, goal ?? value))).tint(Palette.emerald)
            Text(goal.map { "\(Int(value))/\(Int($0)) g" } ?? "\(Int(value)) g").font(.caption2.monospacedDigit())
        }
    }
}

struct NutritionWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "VISNutrition", provider: VISProvider()) { entry in
            Branded { NutritionWidgetView(entry: entry) }
                .containerBackground(Palette.bg, for: .widget)
        }
        .configurationDisplayName("Ernährung heute")
        .description("Kalorien übrig und Makros von heute.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

// MARK: - training week widget

struct WeekWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: VISEntry

    var body: some View {
        let lang = entry.payload?.lang ?? "de"
        let w = entry.payload?.week
        let done = w?.start == mondayOf(entry.date) ? w?.done ?? 0 : 0
        let goal = max(1, w?.goal ?? 3)
        let lastText: String? = w?.last.map { last in
            let days = Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: Date(timeIntervalSince1970: last.at / 1000)), to: Calendar.current.startOfDay(for: entry.date)).day ?? 0
            let when = days <= 0 ? tr(lang, "heute", "today") : days == 1 ? tr(lang, "gestern", "yesterday") : tr(lang, "vor \(days) Tagen", "\(days) days ago")
            return "\(last.name) · \(when)"
        }
        switch family {
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Text(tr(lang, "\(done)/\(goal) Workouts", "\(done)/\(goal) workouts")).font(.headline).widgetAccentable()
                if let lastText { Text(lastText).font(.caption).lineLimit(1) }
                if let s = w?.streak, s > 1 { Text(tr(lang, "\(s) Wochen Serie", "\(s)-week streak")).font(.caption2) }
            }
        default:
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text(tr(lang, "Diese Woche", "This week")).font(.caption.weight(.semibold)).foregroundStyle(Palette.text2)
                    Spacer()
                    Image(systemName: "dumbbell.fill").font(.caption).foregroundStyle(Palette.text2)
                }
                Text("\(done)").font(.system(size: 40, weight: .bold)).monospacedDigit()
                    + Text(" / \(goal)").font(.title3.weight(.semibold)).foregroundColor(Palette.text2)
                HStack(spacing: 4) {
                    ForEach(0..<goal, id: \.self) { i in
                        Capsule().fill(i < done ? Palette.emerald : Palette.track).frame(height: 6)
                    }
                }
                Spacer(minLength: 0)
                if let s = w?.streak, s > 1 {
                    Text(tr(lang, "🔥 \(s) Wochen Serie", "🔥 \(s)-week streak")).font(.caption2.weight(.semibold))
                }
                if let lastText { Text(lastText).font(.caption2).foregroundStyle(Palette.text2).lineLimit(1) }
            }
        }
    }
}

struct WeekWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "VISWeek", provider: VISProvider()) { entry in
            Branded { WeekWidgetView(entry: entry) }
                .containerBackground(Palette.bg, for: .widget)
        }
        .configurationDisplayName("Training diese Woche")
        .description("Workouts der Woche, Serie und letztes Training.")
        .supportedFamilies([.systemSmall, .accessoryRectangular])
    }
}

private struct EmptyHint: View {
    let lang: String
    var body: some View {
        VStack(spacing: 6) {
            Image(systemName: "figure.strengthtraining.traditional").font(.title2).foregroundStyle(Palette.emerald)
            Text(tr(lang, "VIS einmal öffnen", "Open VIS once")).font(.caption.weight(.semibold))
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
