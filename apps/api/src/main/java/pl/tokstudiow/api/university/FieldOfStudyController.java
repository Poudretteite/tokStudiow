package pl.tokstudiow.api.university;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
public class FieldOfStudyController {

    private final FieldOfStudyService fieldOfStudyService;

    public FieldOfStudyController(FieldOfStudyService fieldOfStudyService) {
        this.fieldOfStudyService = fieldOfStudyService;
    }

    @GetMapping("/api/faculties/{facultyId}/fields-of-study")
    public List<FieldOfStudyResponse> listForFaculty(@PathVariable UUID facultyId) {
        return fieldOfStudyService.listForFaculty(facultyId);
    }

    // dziekanat: kierunki swojego wydziału

    @PostMapping("/api/dean-office/fields-of-study")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    @ResponseStatus(HttpStatus.CREATED)
    public FieldOfStudyResponse create(@Valid @RequestBody FieldOfStudyRequest request) {
        return fieldOfStudyService.create(request);
    }

    @PutMapping("/api/dean-office/fields-of-study/{id}")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    public FieldOfStudyResponse update(@PathVariable UUID id, @Valid @RequestBody FieldOfStudyRequest request) {
        return fieldOfStudyService.update(id, request);
    }

    @DeleteMapping("/api/dean-office/fields-of-study/{id}")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID id) {
        fieldOfStudyService.delete(id);
    }
}