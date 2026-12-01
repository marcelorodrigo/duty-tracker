package com.github.marcelorodrigo.dutytracker.gateway.postgres.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.github.marcelorodrigo.dutytracker.configuration.BusinessClock;
import com.github.marcelorodrigo.dutytracker.gateway.postgres.entity.HolidayEntity;
import com.github.marcelorodrigo.dutytracker.gateway.postgres.entity.IncidentEntity;
import com.github.marcelorodrigo.dutytracker.gateway.postgres.entity.OnCallPeriodEntity;
import com.github.marcelorodrigo.dutytracker.gateway.postgres.repository.EngineerProfileJpaRepository;
import com.github.marcelorodrigo.dutytracker.gateway.postgres.repository.HolidayJpaRepository;
import com.github.marcelorodrigo.dutytracker.gateway.postgres.repository.IncidentJpaRepository;
import com.github.marcelorodrigo.dutytracker.gateway.postgres.repository.OnCallPeriodJpaRepository;
import com.github.marcelorodrigo.dutytracker.testsupport.DockerAvailableCondition;
import jakarta.persistence.EntityManager;
import java.io.UnsupportedEncodingException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ExtendWith(DockerAvailableCondition.class)
@Transactional
@DisplayName("Export round trip against PostgreSQL")
class ExportRoundTripTest {

    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>(DockerImageName.parse("postgres:16-alpine"));

    /**
     * {@code working_days} is a set stored as sorted, comma-separated text; the export normalises it
     * to Monday-first day names, so the comparison canonicalises it instead of pretending it is a
     * meaningful string order.
     */
    private static final String SELECT_PROFILE = """
            SELECT id,
                   (SELECT string_agg(day, ',' ORDER BY day)
                      FROM unnest(string_to_array(working_days, ',')) AS day) AS working_days,
                   work_start_time, work_end_time, hourly_rate,
                   standby_weekday_saturday_pct, standby_sunday_holiday_pct, calendar_feed_url, created_at
            FROM engineer_profile ORDER BY id
            """;

    private static final String SELECT_COMPENSATION_RATES = """
            SELECT id, rate_category, overtime_day_type, label, time_from, time_to, percentage
            FROM compensation_rate ORDER BY id
            """;
    private static final String SELECT_ON_CALL_PERIODS =
            "SELECT id, start_date_time, end_date_time, created_at FROM on_call_period ORDER BY id";
    private static final String SELECT_HOLIDAYS = "SELECT id, on_call_period_id, date, name FROM holiday ORDER BY id";
    private static final String SELECT_INCIDENTS = """
            SELECT id, on_call_period_id, name, start_date_time, end_date_time, created_at
            FROM incident ORDER BY id
            """;

    @BeforeAll
    static void startContainer() {
        POSTGRES.start();
    }

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.jpa.hibernate.ddl-auto", () -> "none");
        registry.add("spring.flyway.enabled", () -> "true");
    }

    @TestConfiguration
    static class FixedClockConfiguration {

        @Bean
        @Primary
        Clock fixedClock() {
            return Clock.fixed(Instant.parse("2026-01-05T13:00:30Z"), BusinessClock.BUSINESS_ZONE);
        }
    }

    private final MockMvcTester mvc;
    private final ObjectMapper objectMapper;
    private final EntityManager entityManager;
    private final JdbcTemplate jdbcTemplate;
    private final EngineerProfileJpaRepository profileRepository;
    private final OnCallPeriodJpaRepository onCallPeriodRepository;
    private final HolidayJpaRepository holidayRepository;
    private final IncidentJpaRepository incidentRepository;
    private final ExportDocumentImporter importer;

    @Autowired
    ExportRoundTripTest(
            MockMvcTester mvc,
            ObjectMapper objectMapper,
            EntityManager entityManager,
            JdbcTemplate jdbcTemplate,
            EngineerProfileJpaRepository profileRepository,
            OnCallPeriodJpaRepository onCallPeriodRepository,
            HolidayJpaRepository holidayRepository,
            IncidentJpaRepository incidentRepository) {
        this.mvc = mvc;
        this.objectMapper = objectMapper;
        this.entityManager = entityManager;
        this.jdbcTemplate = jdbcTemplate;
        this.profileRepository = profileRepository;
        this.onCallPeriodRepository = onCallPeriodRepository;
        this.holidayRepository = holidayRepository;
        this.incidentRepository = incidentRepository;
        this.importer = new ExportDocumentImporter(jdbcTemplate, objectMapper);
    }

    private void seedUserData() {
        var firstPeriod = onCallPeriodRepository.save(new OnCallPeriodEntity(
                null, LocalDateTime.of(2026, 1, 5, 0, 0, 17), LocalDateTime.of(2026, 1, 11, 23, 59, 43)));
        var secondPeriod = onCallPeriodRepository.save(new OnCallPeriodEntity(
                null, LocalDateTime.of(2026, 1, 12, 0, 0), LocalDateTime.of(2026, 1, 18, 23, 59, 59)));

        holidayRepository.save(new HolidayEntity(null, firstPeriod, LocalDate.of(2026, 1, 6), "Epiphany"));
        holidayRepository.save(new HolidayEntity(null, secondPeriod, LocalDate.of(2026, 1, 13), "Company day"));

        incidentRepository.save(new IncidentEntity(
                null,
                firstPeriod,
                "Pager storm",
                LocalDateTime.of(2026, 1, 5, 14, 0, 7, 250_000_000),
                LocalDateTime.of(2026, 1, 5, 15, 30, 12),
                LocalDateTime.of(2026, 1, 5, 14, 5, 44)));
        incidentRepository.save(new IncidentEntity(
                null,
                secondPeriod,
                "Disk full",
                LocalDateTime.of(2026, 1, 14, 3, 0),
                LocalDateTime.of(2026, 1, 14, 4, 0),
                LocalDateTime.of(2026, 1, 14, 3, 5)));
    }

    private String exportDocument() throws UnsupportedEncodingException {
        var result = mvc.get().uri("/api/v1/export").exchange();
        assertThat(result.getResponse().getStatus()).isEqualTo(200);
        return result.getResponse().getContentAsString();
    }

    private List<List<Map<String, Object>>> databaseSnapshot() {
        return List.of(
                jdbcTemplate.queryForList(SELECT_PROFILE),
                jdbcTemplate.queryForList(SELECT_COMPENSATION_RATES),
                jdbcTemplate.queryForList(SELECT_ON_CALL_PERIODS),
                jdbcTemplate.queryForList(SELECT_HOLIDAYS),
                jdbcTemplate.queryForList(SELECT_INCIDENTS));
    }

    @Test
    @DisplayName("should preserve every row when the exported document is imported into an empty schema")
    void shouldPreserveEveryRowWhenExportedDocumentIsImportedIntoEmptySchema() throws Exception {
        // given a schema with the seeded reference data plus on-call history
        seedUserData();
        entityManager.flush();
        // read from the database from here on: in-memory timestamps carry nanoseconds that PostgreSQL
        // rounds to microseconds, and the two exports must see the same values
        entityManager.clear();
        var stateBefore = databaseSnapshot();

        // when
        var firstExport = exportDocument();
        importer.importInto(firstExport);
        entityManager.clear();
        var secondExport = exportDocument();

        // then the export describes the rows that were there, and re-importing it changes nothing
        assertThat(firstExport).contains("\"Pager storm\"", "\"Epiphany\"", "\"Disk full\"", "\"Company day\"");
        assertThat(databaseSnapshot()).isEqualTo(stateBefore);
        assertThat(secondExport).isEqualTo(firstExport);
    }

    @Test
    @DisplayName("should export the seeded state when no periods exist yet")
    void shouldExportSeededStateWhenNoPeriodsExistYet() throws Exception {
        // given a freshly migrated database: one profile and the reference rates, no on-call history

        // when
        var document = objectMapper.readTree(exportDocument());

        // then
        assertThat(document.get("formatVersion").asInt()).isEqualTo(1);
        assertThat(document.get("exportedAt").asString()).isEqualTo("2026-01-05T14:00");
        assertThat(document.get("profile").get("workingDays").size()).isEqualTo(5);
        assertThat(document.get("compensationRates").size()).isEqualTo(75);
        assertThat(document.get("onCallPeriods").isEmpty()).isTrue();
        assertThat(document.get("holidays").isEmpty()).isTrue();
        assertThat(document.get("incidents").isEmpty()).isTrue();
    }

    @Test
    @DisplayName("should round trip an export that has no profile")
    void shouldRoundTripExportWithoutProfile() throws Exception {
        // given
        profileRepository.deleteAll();
        entityManager.flush();
        entityManager.clear();
        var stateBefore = databaseSnapshot();

        // when
        var firstExport = exportDocument();
        importer.importInto(firstExport);
        entityManager.clear();
        var secondExport = exportDocument();

        // then
        assertThat(firstExport).contains("\"profile\":null");
        assertThat(databaseSnapshot()).isEqualTo(stateBefore);
        assertThat(secondExport).isEqualTo(firstExport);
    }
}
