package hotel;

import static hotel.Domain.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class EmployeePasswordResetTests {
    private Repository repo;
    private HotelService service;
    private final AppConfig.PasswordHasher hasher = new AppConfig.PasswordHasher();
    private final User admin = new User(1L, "admin", Role.ADMIN, "Hotel", "Administrator", null, null, null);
    private final User employee = new User(2L, "frontdesk", Role.EMPLOYEE, "Alex", "Morgan", null, null, null);
    private final User customer = new User(3L, "guest", Role.CUSTOMER, "Taylor", "River", null, null, null);

    @BeforeEach
    void setup() {
        repo = mock(Repository.class);
        service = new HotelService(repo, hasher);
        when(repo.passwordHash("admin")).thenReturn(hasher.hash("admin-password"));
    }

    @Test
    void replacementIsHashedAndPersistsForFutureLogins() {
        AtomicReference<String> savedHash = new AtomicReference<>(hasher.hash("old-staff-password"));
        when(repo.findUser(employee.id())).thenReturn(Optional.of(employee));
        when(repo.findUserByLogin(employee.login())).thenReturn(Optional.of(employee));
        when(repo.passwordHash(employee.login())).thenAnswer(call -> savedHash.get());
        doAnswer(call -> { savedHash.set(call.getArgument(1)); return null; })
                .when(repo).changePassword(eq(employee.id()), anyString());

        service.resetEmployeePassword(admin, employee.id(), new EmployeePasswordReset("new-staff-password"));
        verify(repo).changePassword(employee.id(), hasher.hash("new-staff-password"));
        assertNotEquals("new-staff-password", savedHash.get());
        HotelService restarted = new HotelService(repo, hasher);
        assertThrows(ApiException.class, () -> restarted.login(new LoginRequest(employee.login(), "old-staff-password")));
        assertEquals(employee.id(), restarted.login(new LoginRequest(employee.login(), "new-staff-password")).id());
    }

    @Test
    void onlyAdminsWhoChangedTheirStarterPasswordCanResetPasswords() {
        for (User actor : new User[] { employee, customer }) {
            assertThrows(ApiException.class, () -> service.resetEmployeePassword(actor, employee.id(),
                    new EmployeePasswordReset("new-staff-password")));
        }
        when(repo.passwordHash("admin")).thenReturn(hasher.hash("admin"));
        assertThrows(ApiException.class, () -> service.resetEmployeePassword(admin, employee.id(),
                new EmployeePasswordReset("new-staff-password")));
        verify(repo, never()).changePassword(anyLong(), anyString());
    }

    @Test
    void resetsCannotTargetCustomersAdminsOrMissingAccounts() {
        when(repo.findUser(admin.id())).thenReturn(Optional.of(admin));
        when(repo.findUser(customer.id())).thenReturn(Optional.of(customer));
        for (long id : new long[] { admin.id(), customer.id(), 999L }) {
            assertThrows(ApiException.class, () -> service.resetEmployeePassword(admin, id,
                    new EmployeePasswordReset("new-staff-password")));
        }
        verify(repo, never()).changePassword(anyLong(), anyString());
    }

    @Test
    void invalidPasswordsNeverUpdateTheDatabase() {
        for (String password : new String[] { null, "", "short", "        ", "x".repeat(129) }) {
            assertThrows(ApiException.class, () -> service.resetEmployeePassword(admin, employee.id(),
                    new EmployeePasswordReset(password)));
        }
        verify(repo, never()).changePassword(anyLong(), anyString());
    }

    @Test
    void passwordEndpointRequiresAdminSessionAndValidInput() throws Exception {
        when(repo.findUserByLogin(admin.login())).thenReturn(Optional.of(admin));
        when(repo.findUserByLogin(employee.login())).thenReturn(Optional.of(employee));
        when(repo.passwordHash(employee.login())).thenReturn(hasher.hash("staff-password"));
        when(repo.findUser(employee.id())).thenReturn(Optional.of(employee));
        String adminToken = service.login(new LoginRequest(admin.login(), "admin-password")).token();
        String employeeToken = service.login(new LoginRequest(employee.login(), "staff-password")).token();
        var mvc = MockMvcBuilders.standaloneSetup(new ApiController(service))
                .setControllerAdvice(new ApiErrorHandler()).build();
        String path = "/api/admin/employees/2/password";
        String body = "{\"newPassword\":\"new-staff-password\"}";
        mvc.perform(put(path).contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest());
        mvc.perform(put(path).header("X-Session-Token", employeeToken).contentType(MediaType.APPLICATION_JSON)
                .content(body)).andExpect(status().isBadRequest());
        mvc.perform(put(path).header("X-Session-Token", adminToken).contentType(MediaType.APPLICATION_JSON)
                .content("{\"newPassword\":\"short\"}")).andExpect(status().isBadRequest());
        verify(repo, never()).changePassword(anyLong(), anyString());
        mvc.perform(put(path).header("X-Session-Token", adminToken).contentType(MediaType.APPLICATION_JSON)
                .content(body)).andExpect(status().isNoContent());
        verify(repo).changePassword(employee.id(), hasher.hash("new-staff-password"));
    }
}
