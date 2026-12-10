package hotel;

import static hotel.Domain.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class PasswordChangeTests {
    private Repository repo;
    private HotelService service;
    private final AppConfig.PasswordHasher hasher = new AppConfig.PasswordHasher();
    private final User admin = new User(1L, "admin", Role.ADMIN, "Hotel", "Administrator", null, null, null);

    @BeforeEach
    void setup() {
        repo = mock(Repository.class);
        service = new HotelService(repo, hasher);
    }

    @Test
    void starterPasswordBlocksAdminActionsUntilDatabasePasswordChanges() {
        when(repo.passwordHash("admin")).thenReturn(hasher.hash("admin"));
        when(repo.clientState(admin, true)).thenReturn(Map.of("mustChangePassword", true));
        assertEquals(true, service.state(admin).get("mustChangePassword"));
        assertThrows(ApiException.class, () -> service.createEmployee(admin,
                new EmployeeInput("staff", "staffpass123", "Front", "Desk")));
        verify(repo, never()).createEmployee(any(), anyString());
        assertThrows(ApiException.class, () -> service.setPrice(admin, null));
        service.changePassword(admin, new PasswordChange("admin", "replacement-password"));
        verify(repo).changePassword(admin.id(), hasher.hash("replacement-password"));

        when(repo.passwordHash("admin")).thenReturn(hasher.hash("replacement-password"));
        // A new service instance has no previous sessions or browser cache.
        HotelService restarted = new HotelService(repo, hasher);
        when(repo.clientState(admin, false)).thenReturn(Map.of("mustChangePassword", false));
        assertEquals(false, restarted.state(admin).get("mustChangePassword"));
        assertDoesNotThrow(() -> restarted.createEmployee(admin,
                new EmployeeInput("staff", "staffpass123", "Front", "Desk")));
    }

    @Test
    void invalidChangesNeverUpdateTheDatabase() {
        when(repo.passwordHash("admin")).thenReturn(hasher.hash("existing-password"));
        assertThrows(ApiException.class, () -> service.changePassword(admin,
                new PasswordChange("wrong", "replacement-password")));
        for (String password : new String[] { "short", "        ", "x".repeat(129), "existing-password" }) {
            assertThrows(ApiException.class, () -> service.changePassword(admin,
                    new PasswordChange("existing-password", password)));
        }
        verify(repo, never()).changePassword(anyLong(), anyString());
    }
}
