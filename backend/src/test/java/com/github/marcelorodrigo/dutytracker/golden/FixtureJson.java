package com.github.marcelorodrigo.dutytracker.golden;

import tools.jackson.core.util.DefaultIndenter;
import tools.jackson.core.util.DefaultPrettyPrinter;
import tools.jackson.core.util.Separators;
import tools.jackson.core.util.Separators.Spacing;
import tools.jackson.databind.cfg.JsonNodeFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * The one mapper the golden suite reads and writes with.
 *
 * <p>Decimals keep the scale the build emitted ({@code 15.0000}, {@code 0.06700}) instead of
 * collapsing to a double, objects are written with sorted keys, and the pretty printer is the
 * fixture style — so regenerating an unchanged build rewrites the same bytes.
 */
final class FixtureJson {

    static final JsonMapper MAPPER = JsonMapper.builder()
            .enable(JsonNodeFeature.USE_BIG_DECIMAL_FOR_FLOATS)
            .enable(JsonNodeFeature.WRITE_PROPERTIES_SORTED)
            .defaultPrettyPrinter(fixtureStyle())
            .build();

    private FixtureJson() {}

    private static DefaultPrettyPrinter fixtureStyle() {
        var separators = Separators.createDefaultInstance()
                .withObjectNameValueSpacing(Spacing.AFTER)
                .withObjectEntrySpacing(Spacing.NONE)
                .withArrayElementSpacing(Spacing.NONE)
                .withObjectEmptySeparator("")
                .withArrayEmptySeparator("");
        var printer = new DefaultPrettyPrinter(separators);
        printer.indentArraysWith(DefaultIndenter.SYSTEM_LINEFEED_INSTANCE);
        return printer;
    }
}
