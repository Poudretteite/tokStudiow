# syntax=docker/dockerfile:1
# Obraz backendu: budowanie w JDK, uruchamianie w samym JRE jako zwykły użytkownik (nie root).

FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /src
# najpierw sama konfiguracja Gradle – zależności trafiają do warstwy, która nie zmienia się przy każdej zmianie kodu
COPY gradlew settings.gradle.kts build.gradle.kts ./
COPY gradle gradle
RUN chmod +x gradlew && ./gradlew --no-daemon dependencies > /dev/null
COPY src src
# testy uruchamia CI (potrzebują Dockera), tu tylko budowanie
RUN ./gradlew --no-daemon bootJar -x test

FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S app && adduser -S -G app app
WORKDIR /app
COPY --from=build /src/build/libs/app.jar app.jar
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "/app/app.jar"]
