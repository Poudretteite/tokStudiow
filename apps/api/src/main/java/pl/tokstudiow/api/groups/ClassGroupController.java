package pl.tokstudiow.api.groups;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
public class ClassGroupController {

    private final ClassGroupService groupService;

    public ClassGroupController(ClassGroupService groupService) {
        this.groupService = groupService;
    }

    @PostMapping("/api/dean-office/groups")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    @ResponseStatus(HttpStatus.CREATED)
    public ClassGroupResponse create(@Valid @RequestBody CreateClassGroupRequest request) {
        return groupService.create(request);
    }

    @PostMapping("/api/dean-office/groups/batch")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    @ResponseStatus(HttpStatus.CREATED)
    public List<ClassGroupResponse> createMany(@Valid @RequestBody CreateClassGroupsRequest request) {
        return groupService.createMany(request);
    }

    @GetMapping("/api/dean-office/groups")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    public List<FacultyGroupResponse> listForMyFaculty(@RequestParam UUID academicTermId) {
        return groupService.listForMyFaculty(academicTermId);
    }

    @GetMapping("/api/dean-office/groups/{groupId}")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    public ClassGroupResponse getForMyFaculty(@PathVariable UUID groupId) {
        return groupService.getForMyFaculty(groupId);
    }

    @PutMapping("/api/dean-office/groups/{groupId}")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    public ClassGroupResponse update(@PathVariable UUID groupId, @Valid @RequestBody UpdateClassGroupRequest request) {
        return groupService.update(groupId, request);
    }

    @DeleteMapping("/api/dean-office/groups/{groupId}")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable UUID groupId) {
        groupService.delete(groupId);
    }

    @DeleteMapping("/api/dean-office/groups/{groupId}/enrollments/{enrollmentId}")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unenroll(@PathVariable UUID groupId, @PathVariable UUID enrollmentId) {
        groupService.unenroll(groupId, enrollmentId);
    }

    @PostMapping("/api/dean-office/groups/{groupId}/enrollments/batch")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    @ResponseStatus(HttpStatus.CREATED)
    public List<RosterEntryResponse> enrollBatch(@PathVariable UUID groupId,
                                                 @Valid @RequestBody BatchEnrollRequest request) {
        return groupService.enrollBatch(groupId, request);
    }

    @PostMapping("/api/dean-office/groups/enrollments/split")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    @ResponseStatus(HttpStatus.CREATED)
    public List<RosterEntryResponse> enrollSplit(@Valid @RequestBody SplitEnrollRequest request) {
        return groupService.enrollSplit(request);
    }

    @PostMapping("/api/dean-office/groups/{groupId}/enrollments")
    @PreAuthorize("hasRole('DEAN_OFFICE')")
    @ResponseStatus(HttpStatus.CREATED)
    public RosterEntryResponse enroll(@PathVariable UUID groupId, @Valid @RequestBody EnrollRequest request) {
        return groupService.enroll(groupId, request);
    }

    @GetMapping("/api/groups/{groupId}/students")
    public List<RosterEntryResponse> roster(@PathVariable UUID groupId) {
        return groupService.roster(groupId);
    }

    @GetMapping("/api/lecturer/groups")
    @PreAuthorize("hasRole('LECTURER')")
    public List<ClassGroupResponse> myGroupsAsLecturer() {
        return groupService.myGroupsAsLecturer();
    }

    @GetMapping("/api/me/groups")
    @PreAuthorize("hasRole('STUDENT')")
    public List<ClassGroupResponse> myGroupsAsStudent() {
        return groupService.myGroupsAsStudent();
    }
}
