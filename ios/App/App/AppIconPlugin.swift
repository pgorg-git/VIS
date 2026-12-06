import Capacitor
import UIKit

/// Switches the home-screen icon (a Solo / Ultra perk, src/appIcons.ts). The other
/// icons are the AppIcon-<id> sets in Assets.xcassets, listed in the build setting
/// ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES; "default" goes back to AppIcon.
/// iOS shows its own short "you changed the icon" alert after every switch.
@objc(AppIconPlugin)
public class AppIconPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppIconPlugin"
    public let jsName = "AppIcon"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "get", returnType: CAPPluginReturnPromise)
    ]

    private static let ids = ["default", "graphite", "classic", "emerald", "barbell", "noir", "aurora", "chrome", "ocean", "violet", "ember", "gold", "rose"]

    @objc func set(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? "default"
        guard AppIconPlugin.ids.contains(id) else { call.reject("unknown icon"); return }
        DispatchQueue.main.async {
            let app = UIApplication.shared
            guard app.supportsAlternateIcons else { call.reject("not supported"); return }
            let name: String? = id == "default" ? nil : "AppIcon-\(id)"
            if app.alternateIconName == name { call.resolve(); return }
            app.setAlternateIconName(name) { error in
                if let error = error { call.reject(error.localizedDescription) } else { call.resolve() }
            }
        }
    }

    @objc func get(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let name = UIApplication.shared.alternateIconName
            call.resolve(["id": name.map { String($0.dropFirst("AppIcon-".count)) } ?? "default"])
        }
    }
}
