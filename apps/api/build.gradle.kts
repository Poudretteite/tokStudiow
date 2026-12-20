plugins {
    java
    jacoco
    id("org.springframework.boot") version "4.1.1"
    id("io.spring.dependency-management") version "1.1.7"
}

group = "pl.tokstudiow"
version = "0.0.1-SNAPSHOT"
description = "api"

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(21)
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation("org.springframework.boot:spring-boot-starter-data-jpa")
    implementation("org.springframework.boot:spring-boot-starter-security")
    implementation("org.springframework.boot:spring-boot-starter-validation")
    implementation("org.springframework.boot:spring-boot-starter-webmvc")
    runtimeOnly("org.postgresql:postgresql")
    testImplementation("org.springframework.boot:spring-boot-starter-data-jpa-test")
    testImplementation("org.springframework.boot:spring-boot-starter-security-test")
    testImplementation("org.springframework.boot:spring-boot-starter-validation-test")
    testImplementation("org.springframework.boot:spring-boot-starter-webmvc-test")
    testRuntimeOnly("org.junit.platform:junit-platform-launcher")
    implementation("org.springframework.boot:spring-boot-starter-flyway")
    implementation("org.flywaydb:flyway-database-postgresql")
    implementation("org.springframework.boot:spring-boot-starter-oauth2-resource-server")
    // dokumentacja API (OpenAPI + Swagger UI) – włączona tylko w profilu dev, zob. application.yaml
    implementation("org.springdoc:springdoc-openapi-starter-webmvc-ui:3.3.0")
    testImplementation("org.springframework.boot:spring-boot-testcontainers")
    testImplementation("org.testcontainers:testcontainers-postgresql")
}

tasks.withType<Test> {
    useJUnitPlatform()
}

// Pokrycie kodu testami (JaCoCo): raport po ./gradlew test w build/reports/jacoco/test/html/index.html
jacoco {
    toolVersion = "0.8.16"
}
tasks.named<Test>("test") {
    finalizedBy(tasks.named("jacocoTestReport"))
}
tasks.named<JacocoReport>("jacocoTestReport") {
    dependsOn(tasks.named("test"))
    reports {
        xml.required = true
        html.required = true
    }
    // dane pokazowe dla trybu dev nie są logiką systemu – nie zaniżają ani nie zawyżają wyniku
    classDirectories.setFrom(files(classDirectories.files.map {
        fileTree(it) { exclude("pl/tokstudiow/api/dev/**") }
    }))
}

// Szybkie testy jednostkowe, bez bazy i Dockera: ./gradlew unitTest (./gradlew test uruchamia wszystkie)
tasks.register<Test>("unitTest") {
    description = "Runs unit tests only (no database, no Docker)."
    group = "verification"
    testClassesDirs = sourceSets["test"].output.classesDirs
    classpath = sourceSets["test"].runtimeClasspath
    useJUnitPlatform { excludeTags("integration") }
}

// Jeden plik do obrazu Docker o stałej nazwie (bez zwykłego „-plain.jar”)
tasks.named<org.springframework.boot.gradle.tasks.bundling.BootJar>("bootJar") {
    archiveFileName.set("app.jar")
}
tasks.named<Jar>("jar") {
    enabled = false
}

tasks.named<org.springframework.boot.gradle.tasks.run.BootRun>("bootRun") {
    systemProperty("spring.profiles.active", "dev")
}
