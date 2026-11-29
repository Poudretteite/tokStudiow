package pl.tokstudiow.api.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Zadania okresowe: sprzątanie liczników nieudanych logowań i wygasłych refresh tokenów. */
@Configuration
@EnableScheduling
public class SchedulingConfig {
}
