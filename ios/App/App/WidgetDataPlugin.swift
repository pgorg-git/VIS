import Capacitor
import Foundation
import WidgetKit

/// Hands the data for the home-screen widgets (RestWidget/HomeWidgets.swift) to the widget
/// extension: files in the shared App Group container, then asks WidgetKit to redraw.
/// The web app calls `update` a few seconds after changes and when it goes to the background
/// (src/widgets.ts). The body chart (drawing + traced areas) is only sent when it changed.
@objc(WidgetDataPlugin)
public class WidgetDataPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetDataPlugin"
    public let jsName = "WidgetData"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise)
    ]

    static let group = "group.com.vis.fitness"

    @objc func update(_ call: CAPPluginCall) {
        guard let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.group) else {
            call.reject("App Group \(Self.group) missing – enable it for App and RestWidget in Xcode (Signing & Capabilities)")
            return
        }
        do {
            if let data = call.getString("data") {
                try Data(data.utf8).write(to: dir.appendingPathComponent("widget-data.json"), options: .atomic)
            }
            if let image = call.getString("chartImage"), let bytes = Data(base64Encoded: image) {
                try bytes.write(to: dir.appendingPathComponent("widget-chart.img"), options: .atomic)
            }
            if let regions = call.getString("chartRegions") {
                try Data(regions.utf8).write(to: dir.appendingPathComponent("widget-regions.json"), options: .atomic)
            }
            WidgetCenter.shared.reloadAllTimelines()
            call.resolve()
        } catch {
            call.reject(error.localizedDescription)
        }
    }
}
