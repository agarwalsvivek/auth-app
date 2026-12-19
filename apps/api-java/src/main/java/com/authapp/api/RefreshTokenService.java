package com.authapp.api;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Service;

@Service
public class RefreshTokenService {

	static final Duration TTL = Duration.ofDays(7);

	private record Entry(long userId, Instant expiresAt) {
	}

	// Keyed by the token's SHA-256 hash, so the tokens themselves are never stored.
	private final Map<String, Entry> entries = new ConcurrentHashMap<>();
	private final SecureRandom random = new SecureRandom();

	String create(long userId) {
		byte[] bytes = new byte[32];
		random.nextBytes(bytes);
		String token = HexFormat.of().formatHex(bytes);
		entries.put(hash(token), new Entry(userId, Instant.now().plus(TTL)));
		return token;
	}

	// Returns the token's user id, or empty if it is unknown or expired. Each token
	// works once: remove() finds and deletes it in one step.
	Optional<Long> consume(String token) {
		return Optional.ofNullable(entries.remove(hash(token)))
			.filter(entry -> entry.expiresAt().isAfter(Instant.now()))
			.map(Entry::userId);
	}

	// On logout, and when a new login replaces the browser's cookie.
	void revoke(String token) {
		entries.remove(hash(token));
	}

	private static String hash(String token) {
		try {
			MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
			return HexFormat.of().formatHex(sha256.digest(token.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e); // every JVM has SHA-256
		}
	}

}