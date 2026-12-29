import SwiftUI
import WidgetKit

@main
struct ThreadWidgetsBundle: WidgetBundle {
    var body: some Widget {
        PokeWidget()
        ScheduleWidget()
        CalendarWeekWidget()
        CalendarTwoWeeksWidget()
        CalendarMonthWidget()
        PetWidget()
        WriteWidget()
        MapWidget()
        FoodWidget()
    }
}
