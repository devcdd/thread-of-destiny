import SwiftUI
import WidgetKit

@main
struct ThreadWidgetsBundle: WidgetBundle {
    var body: some Widget {
        PokeWidget()
        ScheduleWidget()
        PetWidget()
        WriteWidget()
        MapWidget()
        FoodWidget()
    }
}
