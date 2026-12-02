package hotel;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class AppConfig {
    @Bean
    PasswordHasher passwordHasher() {
        return new PasswordHasher();
    }

    static final class PasswordHasher {
        String hash(String value) {
            try {
                byte[] bytes = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
                StringBuilder result = new StringBuilder();
                for (byte b : bytes)
                    result.append(String.format("%02x", b));
                return result.toString();
            } catch (NoSuchAlgorithmException e) {
                throw new IllegalStateException(e);
            }
        }
    }
}
