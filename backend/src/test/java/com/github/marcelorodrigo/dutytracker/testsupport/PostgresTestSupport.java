package com.github.marcelorodrigo.dutytracker.testsupport;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * The PostgreSQL container and Spring wiring the container-backed suites share, so the image and the
 * datasource properties are stated once instead of in every suite.
 *
 * <p>Each suite still owns its container instance and starts it in its own {@code @BeforeAll}: a
 * container shared across classes would have to survive their independent lifecycles.
 */
public final class PostgresTestSupport {

    private static final String IMAGE = "postgres:16-alpine";

    private PostgresTestSupport() {}

    public static PostgreSQLContainer<?> newContainer() {
        return new PostgreSQLContainer<>(DockerImageName.parse(IMAGE));
    }

    /**
     * Points the application at the container. Flyway owns the schema and {@code ddl-auto} stays out
     * of its way, so the suites test the migrations the application actually ships.
     */
    public static void registerProperties(DynamicPropertyRegistry registry, PostgreSQLContainer<?> container) {
        registry.add("spring.datasource.url", container::getJdbcUrl);
        registry.add("spring.datasource.username", container::getUsername);
        registry.add("spring.datasource.password", container::getPassword);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "none");
        registry.add("spring.flyway.enabled", () -> "true");
    }
}
