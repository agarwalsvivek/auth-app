package com.authapp.api;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;

// Tokens refer to the user by id, so if someone signs up with a deleted user's name,
// the old tokens don't work for them.
@Service
public class TokenService {

	private static final Duration ACCESS_TOKEN_TTL = Duration.ofMinutes(15);
	private static final int MIN_KEY_BYTES = 32; // HS256 needs at least 256 bits

	private final JwtEncoder encoder;
	private final JwtDecoder decoder;

	TokenService(@Value("${JWT_SECRET:}") String secret) {
		byte[] key = secret.isEmpty() ? randomKey() : secret.getBytes(StandardCharsets.UTF_8);
		if (key.length < MIN_KEY_BYTES) {
			throw new IllegalStateException("JWT_SECRET must be at least " + MIN_KEY_BYTES + " characters");
		}
		SecretKeySpec secretKey = new SecretKeySpec(key, "HmacSHA256");
		this.encoder = NimbusJwtEncoder.withSecretKey(secretKey).build();
		// Accepts HS256 only, so a token can't choose a weaker algorithm or "none".
		this.decoder = NimbusJwtDecoder.withSecretKey(secretKey).macAlgorithm(MacAlgorithm.HS256).build();
	}

	String createAccessToken(long userId) {
		Instant now = Instant.now();
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.subject(String.valueOf(userId))
			.issuedAt(now)
			.expiresAt(now.plus(ACCESS_TOKEN_TTL))
			.build();
		JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
		return encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
	}

	// Returns the token's user id, or empty if the token is invalid or expired.
	Optional<Long> verifyAccessToken(String token) {
		try {
			return Optional.of(Long.valueOf(decoder.decode(token).getSubject()));
		}
		catch (JwtException | NumberFormatException e) {
			return Optional.empty();
		}
	}

	// Without JWT_SECRET, access tokens stop working on restart. Refresh tokens do
	// anyway, because they are in memory.
	private static byte[] randomKey() {
		byte[] key = new byte[MIN_KEY_BYTES];
		new SecureRandom().nextBytes(key);
		return key;
	}

}