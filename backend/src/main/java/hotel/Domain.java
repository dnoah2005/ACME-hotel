package hotel;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class Domain {
    private Domain() {
    }

    public enum Role {
        ADMIN, EMPLOYEE, CUSTOMER
    }

    public enum ViewType {
        OCEAN, POOL
    }

    public enum BedType {
        SINGLE_KING, DOUBLE_QUEEN
    }

    public record LoginRequest(@NotBlank String login, @NotBlank String password) {
    }

    public record LoginResponse(String token, long id, String login, Role role, String firstName, String lastName) {
    }

    public record CustomerRegistration(@NotBlank String login, @NotBlank @Size(min = 4) String password,
            @NotBlank String firstName, @NotBlank String lastName, @Email @NotBlank String email,
            @NotBlank String postalAddress, @NotBlank String creditCardNumber, @NotBlank String cardExpiration,
            @NotBlank String cardCrc) {
    }

    public record EmployeeInput(@NotBlank String login, @NotBlank @Size(min = 4) String password,
            @NotBlank String firstName, @NotBlank String lastName) {
    }

    public record PasswordChange(@NotBlank String oldPassword, @NotBlank @Size(min = 4) String newPassword) {
    }

    public record EmployeePasswordReset(@NotBlank @Size(min = 8, max = 128) String newPassword) {
    }

    public record ReservationInput(@NotNull LocalDate startDate, @NotNull LocalDate endDate, @NotNull ViewType view,
            @NotNull BedType bedType) {
    }

    public record PriceInput(String roomNumber, @NotNull LocalDate startDate, @NotNull LocalDate endDate,
            @NotNull @DecimalMin("0.00") BigDecimal nightlyPrice) {
    }

    public record ChargeInput(@NotBlank String description, @NotNull @DecimalMin("0.00") BigDecimal amount) {
    }

    public record User(long id, String login, Role role, String firstName, String lastName, String email,
            String postalAddress, String creditCardNumber) {
    }

    public record Reservation(long id, String roomNumber, LocalDate startDate, LocalDate endDate, String status,
            String guestName) {
    }

    public record BillLine(String description, BigDecimal amount) {
    }

    public record Bill(long reservationId, String roomNumber, List<BillLine> items, BigDecimal total) {
    }
}
