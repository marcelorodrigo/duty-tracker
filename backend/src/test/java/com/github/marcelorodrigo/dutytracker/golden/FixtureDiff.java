package com.github.marcelorodrigo.dutytracker.golden;

import java.util.ArrayList;
import java.util.List;
import tools.jackson.databind.JsonNode;

/**
 * Compares a golden fixture's expected response with the one the build just produced, and describes
 * every difference by its JSON path.
 *
 * <p>The comparison is field-by-field rather than a string diff, so a failure says
 * {@code expected.standbyLines[1].hours: golden value 15.0000 but the build produced 24.0000}
 * instead of pointing at a wall of text.
 *
 * <p>Numbers are compared as written, not as values: the wire format carries the scale of every
 * decimal ({@code 15.0000}, {@code 0.06700}), and losing it is a real regression even though
 * {@code 24.0 == 24.0000}.
 */
final class FixtureDiff {

    private FixtureDiff() {}

    static List<String> between(JsonNode expected, JsonNode actual) {
        List<String> differences = new ArrayList<>();
        compare("expected", expected, actual, differences);
        return List.copyOf(differences);
    }

    private static void compare(String path, JsonNode expected, JsonNode actual, List<String> differences) {
        if (expected.isObject() && actual.isObject()) {
            compareObjects(path, expected, actual, differences);
        } else if (expected.isArray() && actual.isArray()) {
            compareArrays(path, expected, actual, differences);
        } else if (expected.isNumber() && actual.isNumber()) {
            if (!expected.asString().equals(actual.asString())) {
                differences.add(differing(path, expected, actual));
            }
        } else if (!expected.equals(actual)) {
            differences.add(differing(path, expected, actual));
        }
    }

    private static void compareObjects(String path, JsonNode expected, JsonNode actual, List<String> differences) {
        for (var property : expected.properties()) {
            var name = property.getKey();
            var childPath = path + "." + name;
            var actualValue = actual.get(name);
            if (actualValue == null) {
                differences.add(childPath + ": missing from the response");
            } else {
                compare(childPath, property.getValue(), actualValue, differences);
            }
        }
        for (var property : actual.properties()) {
            if (expected.get(property.getKey()) == null) {
                differences.add(path + "." + property.getKey() + ": not present in the golden fixture");
            }
        }
    }

    private static void compareArrays(String path, JsonNode expected, JsonNode actual, List<String> differences) {
        var shared = Math.min(expected.size(), actual.size());
        for (var index = 0; index < shared; index++) {
            compare(path + "[" + index + "]", expected.get(index), actual.get(index), differences);
        }
        if (expected.size() != actual.size()) {
            differences.add(path + ": golden fixture has " + expected.size() + " entries but the build produced "
                    + actual.size());
        }
    }

    private static String differing(String path, JsonNode expected, JsonNode actual) {
        return path + ": golden value " + describe(expected) + " but the build produced " + describe(actual);
    }

    private static String describe(JsonNode node) {
        if (node.isNull()) {
            return "null";
        }
        if (node.isObject()) {
            return "an object";
        }
        if (node.isArray()) {
            return "an array";
        }
        if (node.isString()) {
            return "the string \"" + node.asString() + "\"";
        }
        return node.asString();
    }
}
