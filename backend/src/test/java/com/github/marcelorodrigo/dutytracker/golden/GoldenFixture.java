package com.github.marcelorodrigo.dutytracker.golden;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;

/**
 * One committed golden fixture: the state to seed, the request to make against it, and the exact
 * response the Java build produced.
 *
 * <p>Everything the desktop port needs to reproduce the case is in the file — the profile, the
 * on-call periods with their holidays and incidents, and the request — so the fixture is a
 * self-contained statement of input and expected output rather than a pointer into this test.
 */
record GoldenFixture(Path file, JsonNode document) {

    static GoldenFixture read(Path file) {
        try {
            return new GoldenFixture(file, FixtureJson.MAPPER.readTree(Files.readString(file)));
        } catch (IOException e) {
            throw new UncheckedIOException("unreadable golden fixture at " + file.toAbsolutePath(), e);
        }
    }

    String name() {
        return file.getFileName().toString().replaceFirst("\\.json$", "");
    }

    String description() {
        return required("description").asString();
    }

    /**
     * The profile the fixture starts from, created through the API before its request; {@code null}
     * for a fixture that starts with no profile at all (a create, or the read's refusal).
     */
    ObjectNode profile() {
        var value = requiredObject("given").get("profile");
        if (value == null || value.isNull()) {
            return null;
        }
        if (!value.isObject()) {
            throw new IllegalStateException(name() + " needs \"given.profile\" to be an object or null");
        }
        return (ObjectNode) value;
    }

    List<JsonNode> periods() {
        return children(requiredObject("given").get("onCallPeriods"));
    }

    String method() {
        return requiredObject("request").get("method").asString();
    }

    String requestPath() {
        return requiredObject("request").get("path").asString();
    }

    /** Present only for requests that carry a body; {@code null} otherwise. */
    JsonNode requestBody() {
        return requiredObject("request").get("body");
    }

    JsonNode expected() {
        return required("expected");
    }

    private ObjectNode requiredObject(String field) {
        var value = required(field);
        if (!value.isObject()) {
            throw new IllegalStateException("golden fixture " + name() + " needs \"" + field + "\" to be an object");
        }
        return (ObjectNode) value;
    }

    private JsonNode required(String field) {
        var value = document.get(field);
        if (value == null || value.isNull()) {
            throw new IllegalStateException("golden fixture " + name() + " has no \"" + field + "\"");
        }
        return value;
    }

    private static List<JsonNode> children(JsonNode array) {
        List<JsonNode> children = new ArrayList<>();
        if (array != null) {
            array.forEach(children::add);
        }
        return children;
    }
}
