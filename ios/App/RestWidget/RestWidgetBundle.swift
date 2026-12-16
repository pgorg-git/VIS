import SwiftUI
import WidgetKit

@main
struct RestWidgetBundle: WidgetBundle {
    var body: some Widget {
        RestLiveActivity()
        RecoveryWidget()
        NutritionWidget()
        WeekWidget()
    }
}
