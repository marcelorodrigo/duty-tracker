package com.github.marcelorodrigo.dutytracker.golden;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * One committed golden fixture: the state to seed, the request to make against it, and the exact
 * response the Java build produced.
 *
 * <p>Everything the desktop port needs to reproduce the case is in the file — the profile, the
 * on-call periods with their holidays and incidents, and the request — so the fixture is a
 * self-contained statement of input and expected output rather than a pointer into this test.
 */
record GoldenFixture(Path path, JsonNode document) {

    static GoldenFixture read(Path path, JsonMapper json) {
        try {
            return new GoldenFixture(path, json.readTree(Files.readString(path)));
        } catch (IOException e) {
            throw new UncheckedIOException("unreadable golden fixture at " + path.toAbsolutePath(), e);
        }
    }

    String name() {
        return path.getFileName().toString().replaceFirst("\\.json$", "");
    }

    String description() {
        return required("description").asString();
    }

    JsonNode given() {
        return required("given");
    }

    JsonNode request() {
        return required("request");
    }

    JsonNode expected() {
        return required("expected");
    }

    private JsonNode required(String field) {
        var value = document.get(field);
        if (value == null || value.isNull()) {
            throw new IllegalStateException("golden fixture " + name() + " has no \"" + field + "\"");
        }
        return value;
    }
}
