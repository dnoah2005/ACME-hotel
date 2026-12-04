package hotel;

import java.math.BigDecimal;
import java.sql.*;
import java.time.LocalDate;
import java.util.*;
import javax.sql.DataSource;
import org.springframework.jdbc.datasource.DataSourceUtils;
import static hotel.Domain.*;

@org.springframework.stereotype.Repository
public class Repository {
    private final DataSource dataSource;

    public Repository(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    private Connection c() {
        return DataSourceUtils.getConnection(dataSource);
    }

    private static void bind(PreparedStatement ps, Object... args) throws SQLException {
        for (int i = 0; i < args.length; i++)
            ps.setObject(i + 1, args[i]);
    }

    private static User user(ResultSet rs) throws SQLException {
        return new User(rs.getLong("uid"), rs.getString("login"), Role.valueOf(rs.getString("role")),
                rs.getString("first_name"), rs.getString("last_name"), rs.getString("email"),
                rs.getString("postal_address"), rs.getString("cc_number"));
    }

    private static Reservation reservation(ResultSet rs) throws SQLException {
        return new Reservation(rs.getLong("rid"), rs.getString("room_number"),
                rs.getObject("start_date", LocalDate.class), rs.getObject("end_date", LocalDate.class),
                rs.getString("status"), rs.getString("guest_name"));
    }

    public Optional<User> findUserByLogin(String login) {
        return one("SELECT * FROM users WHERE login=?", Repository::user, login);
    }

    public Optional<User> findUser(long id) {
        return one("SELECT * FROM users WHERE uid=?", Repository::user, id);
    }

    public String passwordHash(String login) {
        return one("SELECT password_hash FROM users WHERE login=?", rs -> rs.getString(1), login).orElse(null);
    }

    public long createCustomer(CustomerRegistration x, String hash) {
        return insert(
                "INSERT INTO users(login,password_hash,role,first_name,last_name,email,postal_address,cc_number,card_expiration,card_crc) VALUES(?,?, 'CUSTOMER',?,?,?,?,?,?,?)",
                x.login(), hash, x.firstName(), x.lastName(), x.email(), x.postalAddress(), x.creditCardNumber(),
                x.cardExpiration(), x.cardCrc());
    }

    public long createEmployee(EmployeeInput x, String hash) {
        return insert("INSERT INTO users(login,password_hash,role,first_name,last_name) VALUES(?,?, 'EMPLOYEE',?,?)",
                x.login(), hash, x.firstName(), x.lastName());
    }

    public void changePassword(long userId, String hash) {
        update("UPDATE users SET password_hash=? WHERE uid=?", hash, userId);
    }

    public List<Reservation> reservationsForCustomer(long customerId) {
        return many("SELECT r.*, '' AS guest_name FROM reservations r WHERE uid=? ORDER BY start_date",
                Repository::reservation, customerId);
    }

    public Optional<String> availableRoom(LocalDate from, LocalDate to, ViewType view, BedType bed) {
        return one(
                "SELECT room_number FROM rooms rm WHERE view_type=? AND bed_type=? AND NOT EXISTS (SELECT 1 FROM reservations r WHERE r.room_number=rm.room_number AND r.status IN ('BOOKED','CHECKED_IN') AND r.start_date < ? AND r.end_date > ?) ORDER BY room_number LIMIT 1",
                rs -> rs.getString(1), view.name(), bed.name(), to, from);
    }

    public long createReservation(long customerId, String room, LocalDate from, LocalDate to) {
        return insert("INSERT INTO reservations(uid,room_number,start_date,end_date) VALUES(?,?,?,?)",
                customerId, room, from, to);
    }

    public Optional<Reservation> reservation(long id) {
        return one(
                "SELECT r.*, u.first_name || ' ' || u.last_name AS guest_name FROM reservations r JOIN users u ON u.uid=r.uid WHERE r.rid=?",
                Repository::reservation, id);
    }

    public Optional<Reservation> reservationForCheckIn(String guestName) {
        return one(
                "SELECT r.*, u.first_name || ' ' || u.last_name AS guest_name FROM reservations r JOIN users u ON u.uid=r.uid WHERE LOWER(u.first_name || ' ' || u.last_name)=LOWER(?) AND r.status='BOOKED' AND r.start_date<=CURRENT_DATE AND r.end_date>CURRENT_DATE ORDER BY r.start_date LIMIT 1",
                Repository::reservation, guestName);
    }

    public boolean customerOwns(long reservationId, long customerId) {
        return one("SELECT * FROM reservations WHERE rid=? AND uid=?", rs -> 1, reservationId, customerId)
                .isPresent();
    }

    public Optional<String> cardForReservation(long reservationId) {
        return one("SELECT u.cc_number FROM reservations r JOIN users u ON u.uid=r.uid WHERE r.rid=?",
                rs -> rs.getString(1), reservationId);
    }

    public void setReservationStatus(long id, String status) {
        update("UPDATE reservations SET status=? WHERE rid=?", status, id);
    }

    public void cancel(long id, long customerId) {
        update("UPDATE reservations SET status='CANCELLED' WHERE rid=? AND uid=?", id, customerId);
    }

    public void addPrice(String room, LocalDate from, LocalDate to, BigDecimal price) {
        insert("INSERT INTO room_prices(room_number,start_date,end_date,nightly_price) VALUES(?,?,?,?)", room, from, to,
                price);
    }

    public List<String> allRoomNumbers() {
        return many("SELECT room_number FROM rooms ORDER BY room_number", rs -> rs.getString(1));
    }

    public void addCharge(long reservationId, ChargeInput charge) {
        insert("INSERT INTO charges(rid,description,amount) VALUES(?,?,?)", reservationId,
                charge.description(), charge.amount());
    }

    public List<BillLine> extraCharges(long reservationId) {
        return many("SELECT description,amount FROM charges WHERE rid=? ORDER BY charged_at",
                rs -> new BillLine(rs.getString(1), rs.getBigDecimal(2)), reservationId);
    }

    public BigDecimal priceForNight(String room, LocalDate night) {
        return one(
                "SELECT nightly_price FROM room_prices WHERE (room_number=? OR room_number IS NULL) AND start_date<=? AND end_date>=? ORDER BY room_number NULLS LAST, rpid DESC LIMIT 1",
                rs -> rs.getBigDecimal(1), room, night, night).orElse(new BigDecimal("100.00"));
    }

    public void saveCheckout(long reservationId, String card, BigDecimal total) {
        insert("INSERT INTO checkout_records(rid,cc_number,checkout_date,total_charge) VALUES(?,?,CURRENT_DATE,?)",
                reservationId, card, total);
    }

    private void update(String sql, Object... args) {
        try (PreparedStatement ps = c().prepareStatement(sql)) {
            bind(ps, args);
            ps.executeUpdate();
        } catch (SQLException e) {
            throw new ApiException("Database operation failed: " + e.getMessage());
        }
    }

    private long insert(String sql, Object... args) {
        try (PreparedStatement ps = c().prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            bind(ps, args);
            ps.executeUpdate();
            try (ResultSet keys = ps.getGeneratedKeys()) {
                if (keys.next())
                    return keys.getLong(1);
            }
        } catch (SQLException e) {
            throw new ApiException("Database operation failed: " + e.getMessage());
        }
        throw new ApiException("Database did not return an id");
    }

    private <T> Optional<T> one(String sql, Mapper<T> mapper, Object... args) {
        List<T> all = many(sql, mapper, args);
        return all.isEmpty() ? Optional.empty() : Optional.of(all.getFirst());
    }

    private <T> List<T> many(String sql, Mapper<T> mapper, Object... args) {
        try (PreparedStatement ps = c().prepareStatement(sql)) {
            bind(ps, args);
            try (ResultSet rs = ps.executeQuery()) {
                List<T> out = new ArrayList<>();
                while (rs.next())
                    out.add(mapper.map(rs));
                return out;
            }
        } catch (SQLException e) {
            throw new ApiException("Database operation failed: " + e.getMessage());
        }
    }

    @FunctionalInterface
    private interface Mapper<T> {
        T map(ResultSet rs) throws SQLException;
    }
}
