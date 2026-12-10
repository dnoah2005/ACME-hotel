package hotel;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static hotel.Domain.*;

@Service
public class HotelService {
    private final Repository repo;
    private final AppConfig.PasswordHasher hasher;
    private final Map<String, User> sessions = new ConcurrentHashMap<>();

    public HotelService(Repository repo, AppConfig.PasswordHasher hasher) {
        this.repo = repo;
        this.hasher = hasher;
    }

    public LoginResponse login(LoginRequest request) {
        User user = repo.findUserByLogin(request.login())
                .orElseThrow(() -> new ApiException("Invalid login or password"));
        if (!hasher.hash(request.password()).equals(repo.passwordHash(request.login())))
            throw new ApiException("Invalid login or password");
        String token = UUID.randomUUID().toString();
        sessions.put(token, user);
        return new LoginResponse(token, user.id(), user.login(), user.role(), user.firstName(), user.lastName());
    }

    public void register(CustomerRegistration input) {
        if (repo.findUserByLogin(input.login()).isPresent())
            throw new ApiException("Login is already in use");
        repo.createCustomer(input, hasher.hash(input.password()));
    }

    public User require(String token, Role... roles) {
        User user = sessions.get(token);
        if (user == null)
            throw new ApiException("Sign in is required");
        for (Role role : roles)
            if (user.role() == role)
                return user;
        throw new ApiException("You are not authorized for this action");
    }

    public Map<String, Object> state(User requester) {
        return repo.clientState(requester, mustChangePassword(requester));
    }

    private boolean mustChangePassword(User user) {
        return user.role() == Role.ADMIN && hasher.hash("admin").equals(repo.passwordHash(user.login()));
    }

    public void changePassword(User user, PasswordChange input) {
        if (!hasher.hash(input.oldPassword()).equals(repo.passwordHash(user.login())))
            throw new ApiException("Current password is incorrect");
        validateNewPassword(input.newPassword());
        if (input.newPassword().equals(input.oldPassword()))
            throw new ApiException("Choose a different password from your current password");
        repo.changePassword(user.id(), hasher.hash(input.newPassword()));
    }

    public void createEmployee(User admin, EmployeeInput x) {
        requireRole(admin, Role.ADMIN);
        if (repo.findUserByLogin(x.login()).isPresent())
            throw new ApiException("Login is already in use");
        repo.createEmployee(x, hasher.hash(x.password()));
    }

    public void resetEmployeePassword(User admin, long employeeId, EmployeePasswordReset input) {
        requireRole(admin, Role.ADMIN);
        validateNewPassword(input.newPassword());
        User employee = repo.findUser(employeeId)
                .filter(user -> user.role() == Role.EMPLOYEE)
                .orElseThrow(() -> new ApiException("Select a valid employee account"));
        repo.changePassword(employee.id(), hasher.hash(input.newPassword()));
    }

    private void validateNewPassword(String password) {
        if (password == null || password.isBlank() || password.length() < 8 || password.length() > 128)
            throw new ApiException("New password must contain 8 to 128 characters");
    }

    @Transactional
    public Reservation createReservation(User customer, ReservationInput x) {
        requireRole(customer, Role.CUSTOMER);
        if (!x.endDate().isAfter(x.startDate()))
            throw new ApiException("End date must be after start date");
        String room = repo.availableRoom(x.startDate(), x.endDate(), x.view(), x.bedType())
                .orElseThrow(() -> new ApiException("No matching room is available for those dates"));
        long id = repo.createReservation(customer.id(), room, x.startDate(), x.endDate());
        return repo.reservation(id).orElseThrow();
    }

    public List<Reservation> myReservations(User customer) {
        requireRole(customer, Role.CUSTOMER);
        return repo.reservationsForCustomer(customer.id());
    }

    public void cancel(User customer, long reservationId) {
        Reservation r = owned(customer, reservationId);
        if (!"BOOKED".equals(r.status()) || !LocalDate.now().isBefore(r.startDate()))
            throw new ApiException("Reservations can only be cancelled before their start date");
        repo.cancel(reservationId, customer.id());
    }

    public void setPrice(User admin, PriceInput x) {
        requireRole(admin, Role.ADMIN);
        if (!x.endDate().isBefore(x.startDate())) {
            if (x.roomNumber() == null || x.roomNumber().isBlank()) {
                for (String room : repo.allRoomNumbers())
                    repo.addPrice(room, x.startDate(), x.endDate(), x.nightlyPrice());
            } else if (!repo.allRoomNumbers().contains(x.roomNumber()))
                throw new ApiException("Unknown room number");
            else
                repo.addPrice(x.roomNumber(), x.startDate(), x.endDate(), x.nightlyPrice());
        } else
            throw new ApiException("End date must not precede start date");
    }

    public Reservation checkIn(User employee, String guestName) {
        requireRole(employee, Role.EMPLOYEE);
        Reservation r = repo.reservationForCheckIn(guestName)
                .orElseThrow(() -> new ApiException("No check-in reservation for that guest today"));
        repo.setReservationStatus(r.id(), "CHECKED_IN");
        return r;
    }

    public void addCharge(User employee, long reservationId, ChargeInput charge) {
        requireRole(employee, Role.EMPLOYEE);
        Reservation r = repo.reservation(reservationId).orElseThrow(() -> new ApiException("Reservation not found"));
        if (!"CHECKED_IN".equals(r.status()))
            throw new ApiException("Charges can only be added to checked-in guests");
        repo.addCharge(reservationId, charge);
    }

    @Transactional
    public Bill checkOut(User employee, long reservationId) {
        requireRole(employee, Role.EMPLOYEE);
        Reservation r = repo.reservation(reservationId).orElseThrow(() -> new ApiException("Reservation not found"));
        if (!"CHECKED_IN".equals(r.status()))
            throw new ApiException("Guest is not checked in");
        if (LocalDate.now().isAfter(r.endDate()))
            throw new ApiException("Guest cannot stay beyond the reservation end date");
        Bill bill = bill(r);
        String card = repo.cardForReservation(reservationId)
                .orElseThrow(() -> new ApiException("Guest payment information is missing"));
        repo.saveCheckout(reservationId, card, bill.total());
        repo.setReservationStatus(reservationId, "CHECKED_OUT");
        return bill;
    }

    public Bill billForEmployee(User employee, long reservationId) {
        requireRole(employee, Role.EMPLOYEE);
        return bill(repo.reservation(reservationId).orElseThrow(() -> new ApiException("Reservation not found")));
    }

    private Bill bill(Reservation r) {
        List<BillLine> lines = new ArrayList<>();
        for (LocalDate d = r.startDate(); d.isBefore(r.endDate()); d = d.plusDays(1))
            lines.add(new BillLine("Room " + r.roomNumber() + " — " + d, repo.priceForNight(r.roomNumber(), d)));
        lines.addAll(repo.extraCharges(r.id()));
        BigDecimal total = lines.stream().map(BillLine::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new Bill(r.id(), r.roomNumber(), lines, total);
    }

    private Reservation owned(User customer, long reservationId) {
        requireRole(customer, Role.CUSTOMER);
        Reservation r = repo.reservation(reservationId).orElseThrow(() -> new ApiException("Reservation not found"));
        if (!repo.customerOwns(reservationId, customer.id()))
            throw new ApiException("Reservation belongs to another customer");
        return r;
    }

    private void requireRole(User user, Role role) {
        if (user.role() != role)
            throw new ApiException("You are not authorized for this action");
        if (mustChangePassword(user))
            throw new ApiException("Change your password before continuing");
    }
}
