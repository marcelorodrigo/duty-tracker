import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * The Java half of `scripts/parity.mjs`: every `double` the standby-hours calculation can produce,
 * and what `BigDecimal.valueOf(raw).setScale(4, HALF_UP)` makes of it.
 *
 * Run through the single-file source launcher (`java RoundingProbe.java`), so there is no build step
 * and nothing to keep in sync beyond the formulas below. Each line is `raw|scale-4 value`; the Node
 * script compares its own rounding with the right-hand side.
 *
 * The formulas are copies of `CalculateOnCallDayEntriesUseCase.computeRawHours` and of
 * `src/main/domain/standby-hours.ts`, in the same order of operations: a different order is a
 * different double.
 */
public final class RoundingProbe {

    private static final int[][] WORK_WINDOWS = {{9, 0, 17, 0}, {8, 15, 16, 45}, {0, 0, 12, 0}};

    public static void main(String[] args) {
        StringBuilder rows = new StringBuilder();

        for (int hour = 0; hour < 24; hour++) {
            for (int minute = 0; minute < 60; minute++) {
                double onCall = hour + minute / 60.0;

                // First day of the period: the rest of a non-working day, and the hours outside a
                // working day's window.
                emit(rows, 24.0 - hour - minute / 60.0);

                // Last day of the period: the part of a non-working day, and the part before and
                // after a working day's window.
                emit(rows, hour + minute / 60.0);

                for (int[] window : WORK_WINDOWS) {
                    double workStart = window[0] + window[1] / 60.0;
                    double workEnd = window[2] + window[3] / 60.0;

                    double startPreWork = Math.max(0.0, workStart - onCall);
                    double startPostWork = Math.max(0.0, 24.0 - Math.max(onCall, workEnd));
                    emit(rows, startPreWork + startPostWork);

                    double endPreWork = Math.min(onCall, workStart);
                    double endPostWork = Math.max(0.0, onCall - workEnd);
                    emit(rows, endPreWork + endPostWork);
                }
            }
        }

        // A period that starts and ends on one day: (endMinutes - startMinutes) / 60.0. Every
        // within-day difference appears here; adding whole hours to a difference shifts the value by
        // an integer, which cannot change the rounding at scale 4.
        for (int difference = 1; difference < 24 * 60; difference++) {
            emit(rows, difference / 60.0);
        }

        System.out.print(rows);
    }

    private static void emit(StringBuilder rows, double raw) {
        rows.append(raw)
                .append('|')
                .append(BigDecimal.valueOf(raw).setScale(4, RoundingMode.HALF_UP).toPlainString())
                .append('\n');
    }

    private RoundingProbe() {}
}
