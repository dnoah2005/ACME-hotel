package hotel;

import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import static hotel.Domain.*;

@RestController
@RequestMapping("/api")
public class ApiController {
    private final HotelService service;

    public ApiController(HotelService service) {
        this.service = service;
    }

    private User user(String token, Role... roles) {
        return service.require(token, roles);
    }

    @PostMapping("/auth/login")
    public LoginResponse login(@Valid @RequestBody LoginRequest x) {
        return service.login(x);
    }

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    public void register(@Valid @RequestBody CustomerRegistration x) {
        service.register(x);
    }

    @PutMapping("/auth/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void password(@RequestHeader("X-Session-Token") String t, @Valid @RequestBody PasswordChange x) {
        service.changePassword(user(t, Role.ADMIN, Role.EMPLOYEE, Role.CUSTOMER), x);
    }

    @GetMapping("/state")
    public java.util.Map<String, Object> state(@RequestHeader("X-Session-Token") String t) {
        return service.state(user(t, Role.ADMIN, Role.EMPLOYEE, Role.CUSTOMER));
    }

    @GetMapping("/customer/reservations")
    public List<Reservation> reservations(@RequestHeader("X-Session-Token") String t) {
        return service.myReservations(user(t, Role.CUSTOMER));
    }

    @PostMapping("/customer/reservations")
    @ResponseStatus(HttpStatus.CREATED)
    public Reservation reserve(@RequestHeader("X-Session-Token") String t, @Valid @RequestBody ReservationInput x) {
        return service.createReservation(user(t, Role.CUSTOMER), x);
    }

    @DeleteMapping("/customer/reservations/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancel(@RequestHeader("X-Session-Token") String t, @PathVariable long id) {
        service.cancel(user(t, Role.CUSTOMER), id);
    }

    @PostMapping("/admin/employees")
    @ResponseStatus(HttpStatus.CREATED)
    public void employee(@RequestHeader("X-Session-Token") String t, @Valid @RequestBody EmployeeInput x) {
        service.createEmployee(user(t, Role.ADMIN), x);
    }

    @PutMapping("/admin/employees/{id}/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void employeePassword(@RequestHeader("X-Session-Token") String t, @PathVariable long id,
            @Valid @RequestBody EmployeePasswordReset x) {
        service.resetEmployeePassword(user(t, Role.ADMIN), id, x);
    }

    @PostMapping("/admin/prices")
    @ResponseStatus(HttpStatus.CREATED)
    public void price(@RequestHeader("X-Session-Token") String t, @Valid @RequestBody PriceInput x) {
        service.setPrice(user(t, Role.ADMIN), x);
    }

    @PostMapping("/employee/check-in")
    public Reservation checkIn(@RequestHeader("X-Session-Token") String t, @RequestParam String guestName) {
        return service.checkIn(user(t, Role.EMPLOYEE), guestName);
    }

    @PostMapping("/employee/reservations/{id}/charges")
    @ResponseStatus(HttpStatus.CREATED)
    public void charge(@RequestHeader("X-Session-Token") String t, @PathVariable long id,
            @Valid @RequestBody ChargeInput x) {
        service.addCharge(user(t, Role.EMPLOYEE), id, x);
    }

    @GetMapping("/employee/reservations/{id}/bill")
    public Bill bill(@RequestHeader("X-Session-Token") String t, @PathVariable long id) {
        return service.billForEmployee(user(t, Role.EMPLOYEE), id);
    }

    @PostMapping("/employee/reservations/{id}/check-out")
    public Bill checkout(@RequestHeader("X-Session-Token") String t, @PathVariable long id) {
        return service.checkOut(user(t, Role.EMPLOYEE), id);
    }
}
